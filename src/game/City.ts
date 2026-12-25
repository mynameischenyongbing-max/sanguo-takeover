import type {
  BuildingType,
  FactionId,
  LandmarkType,
  MapNodeDef,
  NodeType,
  Owner,
  UnitDef,
  VisualFaction,
} from '../types';
import {
  BUILDING_MAP,
  CAPITAL_LEVELS,
  TOWER_STATS,
  TOWN_LEVELS,
} from '../data/buildings';
import type { EconomyState } from './Economy';

export const MAX_QUEUE_SIZE = 5;
export const CAPTURE_RADIUS = 70;
export const CAPTURE_TIME_NEUTRAL = 2.0;
export const REBUILD_TIME_RUINS = 3.0;
export const GARRISON_RESPAWN_INTERVAL = 35.0;
export const GARRISON_MAX_COUNT = 4;

/**
 * 计算城池四周实地「⚒ 木牌建造桩」的世界坐标（原版《城邦争霸》环城木牌基建交互）
 */
export function getCityBuildPlotPos(
  city: { x: number; y: number },
  slotIndex: number,
  worldW = 2200,
  worldH = 1000,
): { x: number; y: number } {
  const offsets = [
    { dx: -68, dy: 28 },
    { dx: 0, dy: 54 },
    { dx: 68, dy: 28 },
  ];
  const off = offsets[slotIndex % offsets.length];
  return {
    x: Math.max(54, Math.min(worldW - 54, city.x + off.dx)),
    y: Math.max(60, Math.min(worldH - 48, city.y + off.dy)),
  };
}

export interface BuildingSlotState {
  type: Exclude<BuildingType, 'tower'>;
  hp: number;
  maxHp: number;
  armor: number;
  buildRemaining: number;
  buildTotal?: number;
}

export interface SpawnQueueItem {
  unitDef: UnitDef;
  remaining: number;
  total: number;
}

export class CityNode {
  public readonly id: string;
  public readonly type: NodeType;
  public readonly x: number;
  public readonly y: number;
  public readonly near?: string;
  public readonly name?: string;
  public readonly landmark?: LandmarkType;

  public owner: Owner;
  public visualFaction: VisualFaction;
  public level: 1 | 2 | 3;
  public hp: number;
  public maxHp: number;
  public armor: number;
  public isRuins = false;

  public slots: Array<BuildingSlotState | null> = [null, null, null];
  public upgradeRemaining = 0;
  public upgradeTotal = 0;

  public queue: SpawnQueueItem[] = [];
  public rallyTargetId: string | null = null;

  public captureProgress = 0;
  public capturingOwner: Owner | null = null;
  public garrisonRespawnTimer = GARRISON_RESPAWN_INTERVAL;

  // 箭塔位专用字段
  public hasTower = false;
  public towerBuildRemaining = 0;
  public towerBuildTotal = 0;
  public towerBuilderOwner: Owner = 'neutral';
  public towerAttackCooldown = 0;
  public hitFlashTimer = 0;

  constructor(
    def: MapNodeDef,
    visualFaction: VisualFaction,
    initialLevel: 1 | 2 | 3 = 1,
  ) {
    this.id = def.id;
    this.type = def.type;
    this.x = def.x;
    this.y = def.y;
    this.near = def.near;
    this.name = def.name;
    this.landmark = def.landmark;
    this.owner = def.owner;
    this.visualFaction = visualFaction;
    this.level = initialLevel;

    if (def.type === 'capital') {
      const spec = CAPITAL_LEVELS[initialLevel];
      this.maxHp = spec.hp;
      this.hp = spec.hp;
      this.armor = spec.armor;
    } else if (def.type === 'town') {
      const spec = TOWN_LEVELS[initialLevel];
      this.maxHp = spec.hp;
      this.hp = spec.hp;
      this.armor = spec.armor;
    } else {
      this.maxHp = TOWER_STATS.hp;
      this.hp = 0;
      this.armor = TOWER_STATS.armor;
    }
  }

  public get isOperational(): boolean {
    if (this.type === 'tower_slot') return this.hasTower && this.hp > 0;
    if (this.type === 'town') return !this.isRuins && this.hp > 0;
    return this.hp > 0;
  }

  public get queuedPop(): number {
    let sum = 0;
    for (const item of this.queue) sum += item.unitDef.pop;
    return sum;
  }

  public enqueueUnit(
    unitDef: UnitDef,
    eco: EconomyState,
    currentPop: number,
    popCap: number,
    ignoreCost = false,
  ): boolean {
    if (this.type === 'tower_slot' || this.isRuins) return false;
    if (this.queue.length >= MAX_QUEUE_SIZE) return false;
    if (!ignoreCost && unitDef.pop > 0 && currentPop + unitDef.pop > popCap) {
      return false;
    }
    if (!ignoreCost && !eco.canAfford(unitDef.costGold, unitDef.costFood)) {
      return false;
    }
    if (!ignoreCost) {
      eco.spend(unitDef.costGold, unitDef.costFood);
    }
    this.queue.push({
      unitDef,
      remaining: unitDef.buildSeconds,
      total: unitDef.buildSeconds,
    });
    return true;
  }

  public tickQueue(dt: number, canSpawnMore: boolean): UnitDef | null {
    if (this.queue.length === 0 || this.isRuins) return null;
    const head = this.queue[0];
    head.remaining -= dt;
    if (head.remaining <= 0) {
      if (!canSpawnMore) {
        head.remaining = 0;
        return null;
      }
      this.queue.shift();
      return head.unitDef;
    }
    return null;
  }

  public getUpgradeSpec(): {
    gold: number;
    food: number;
    seconds: number;
  } | null {
    if (this.type === 'tower_slot' || this.isRuins || this.level >= 3) {
      return null;
    }
    const spec =
      this.type === 'capital'
        ? CAPITAL_LEVELS[this.level]
        : TOWN_LEVELS[this.level];
    return {
      gold: spec.upgradeGold,
      food: spec.upgradeFood,
      seconds: spec.upgradeSeconds,
    };
  }

  public startUpgrade(eco: EconomyState, faction: FactionId): boolean {
    if (this.upgradeRemaining > 0) return false;
    const spec = this.getUpgradeSpec();
    if (!spec) return false;
    if (!eco.spend(spec.gold, spec.food)) return false;
    const mult = faction === 'wei' ? 0.8 : 1.0;
    this.upgradeTotal = spec.seconds * mult;
    this.upgradeRemaining = this.upgradeTotal;
    return true;
  }

  public startBuildSlot(
    slotIndex: number,
    buildingType: Exclude<BuildingType, 'tower'>,
    eco: EconomyState,
    faction: FactionId,
  ): boolean {
    if (this.type !== 'town' || this.isRuins) return false;
    if (slotIndex < 0 || slotIndex >= 3) return false;
    if (this.slots[slotIndex] !== null) return false;

    const def = BUILDING_MAP[buildingType];
    if (!eco.spend(def.costGold, 0)) return false;
    const mult = faction === 'wei' ? 0.8 : 1.0;
    const duration = def.buildSeconds * mult;
    this.slots[slotIndex] = {
      type: buildingType,
      hp: def.hp,
      maxHp: def.hp,
      armor: def.armor,
      buildRemaining: duration,
      buildTotal: duration,
    };
    return true;
  }

  public startBuildTower(
    eco: EconomyState,
    nearCity: CityNode | undefined,
    faction: FactionId,
    builderOwner: Owner = 'player',
  ): boolean {
    if (this.type !== 'tower_slot') return false;
    if (this.hasTower || this.towerBuildRemaining > 0) return false;
    if (!nearCity || nearCity.owner !== builderOwner || nearCity.isRuins) {
      return false;
    }

    const def = BUILDING_MAP.tower;
    if (!eco.spend(def.costGold, 0)) return false;
    const mult = faction === 'wei' ? 0.8 : 1.0;
    this.towerBuildTotal = def.buildSeconds * mult;
    this.towerBuildRemaining = this.towerBuildTotal;
    this.towerBuilderOwner = builderOwner;
    return true;
  }

  public tickConstruction(dt: number, completedVisualFaction?: VisualFaction): void {
    if (this.hitFlashTimer > 0) {
      this.hitFlashTimer = Math.max(0, this.hitFlashTimer - dt);
    }

    if (this.upgradeRemaining > 0) {
      this.upgradeRemaining -= dt;
      if (this.upgradeRemaining <= 0) {
        this.upgradeRemaining = 0;
        if (this.level < 3) {
          const nextLv = (this.level + 1) as 1 | 2 | 3;
          const prevMax = this.maxHp;
          const nextSpec =
            this.type === 'capital'
              ? CAPITAL_LEVELS[nextLv]
              : TOWN_LEVELS[nextLv];
          this.level = nextLv;
          this.maxHp = nextSpec.hp;
          this.hp = Math.min(this.maxHp, this.hp + (this.maxHp - prevMax));
        }
      }
    }

    if (this.type === 'town') {
      for (const s of this.slots) {
        if (s && s.buildRemaining > 0) {
          s.buildRemaining = Math.max(0, s.buildRemaining - dt);
        }
      }
    }

    if (this.type === 'tower_slot') {
      if (this.towerAttackCooldown > 0) {
        this.towerAttackCooldown = Math.max(0, this.towerAttackCooldown - dt);
      }
      if (this.towerBuildRemaining > 0) {
        this.towerBuildRemaining -= dt;
        if (this.towerBuildRemaining <= 0) {
          this.towerBuildRemaining = 0;
          this.hasTower = true;
          this.owner = this.towerBuilderOwner;
          if (completedVisualFaction) {
            this.visualFaction = completedVisualFaction;
          }
          this.maxHp = TOWER_STATS.hp;
          this.hp = TOWER_STATS.hp;
          this.armor = TOWER_STATS.armor;
        }
      }
    }
  }

  public takeDamage(amount: number): boolean {
    if (amount <= 0) return false;
    this.hitFlashTimer = 0.14;

    if (this.type === 'tower_slot') {
      if (!this.hasTower) return false;
      this.hp -= amount;
      if (this.hp <= 0) {
        this.hp = 0;
        this.hasTower = false;
        this.owner = 'neutral';
        this.visualFaction = 'neutral';
        return true;
      }
      return false;
    }

    if (this.type === 'town') {
      if (this.isRuins) return false;
      this.hp -= amount;
      if (this.hp <= 0) {
        this.hp = 0;
        this.isRuins = true;
        this.owner = 'neutral';
        this.visualFaction = 'neutral';
        this.level = 1;
        this.maxHp = TOWN_LEVELS[1].hp;
        this.armor = TOWN_LEVELS[1].armor;
        this.slots = [null, null, null];
        this.queue = [];
        this.upgradeRemaining = 0;
        this.rallyTargetId = null;
        this.captureProgress = 0;
        this.capturingOwner = null;
        return true;
      }
      return false;
    }

    // 主城：只能被摧毁，陷落后化作废墟（三国混战中另一敌国主城仍存时可见其废墟残垣）
    if (this.isRuins) return false;
    this.hp = Math.max(0, this.hp - amount);
    if (this.hp <= 0) {
      this.isRuins = true;
      this.queue = [];
      this.upgradeRemaining = 0;
      return true;
    }
    return false;
  }

  public updateCapture(
    dt: number,
    playerNear: boolean,
    enemyNear: boolean,
    garrisonAlive: number,
    playerVisualFaction: VisualFaction = 'shu',
    enemyVisualFaction: VisualFaction = 'wei',
    enemy2Near = false,
    enemy2VisualFaction: VisualFaction = 'wu',
  ): Owner | null {
    if (this.type !== 'town') return null;
    if (this.owner !== 'neutral') return null;
    if (!this.isRuins && garrisonAlive > 0) {
      this.captureProgress = 0;
      this.capturingOwner = null;
      return null;
    }

    const activeContenders: Owner[] = [];
    if (playerNear) activeContenders.push('player');
    if (enemyNear) activeContenders.push('enemy');
    if (enemy2Near) activeContenders.push('enemy2');

    // 任意两支及以上不同势力同时在 70px 内争夺时暂停进度
    if (activeContenders.length > 1) {
      return null;
    }
    if (activeContenders.length === 0) {
      this.captureProgress = Math.max(0, this.captureProgress - dt * 0.5);
      if (this.captureProgress === 0) this.capturingOwner = null;
      return null;
    }

    const contender = activeContenders[0];
    if (this.capturingOwner !== contender) {
      this.capturingOwner = contender;
      this.captureProgress = 0;
    }

    const needed = this.isRuins ? REBUILD_TIME_RUINS : CAPTURE_TIME_NEUTRAL;
    this.captureProgress += dt;
    if (this.captureProgress >= needed) {
      this.owner = contender;
      this.visualFaction =
        contender === 'player'
          ? playerVisualFaction
          : contender === 'enemy'
            ? enemyVisualFaction
            : enemy2VisualFaction;
      this.isRuins = false;
      this.level = 1;
      this.maxHp = TOWN_LEVELS[1].hp;
      this.hp = Math.floor(this.maxHp * 0.5);
      this.armor = TOWN_LEVELS[1].armor;
      this.captureProgress = 0;
      this.capturingOwner = null;
      return contender;
    }

    return null;
  }
}
