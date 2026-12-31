import type {
  ActiveEffectVisual,
  ActiveZoneEffect,
  ArmoryTierMap,
  ArmoryTrack,
  BattleResult,
  BuildingType,
  DialogueSession,
  FactionId,
  FloatingTextVisual,
  GameScreenState,
  LevelDef,
  MapTemplateDef,
  Owner,
  ParticleVisual,
  PlayableFactionId,
  SaveData,
  TargetingState,
  ToastMessage,
  TreasureChestState,
  UnitDef,
  VisualFaction,
} from '../types';
import { FACTIONS } from '../data/factions';
import {
  DECREE_MAP,
  canUpgradeDecree,
  computeDecreeBonuses,
  type DecreeBonuses,
} from '../data/decrees';
import { LEVELS, LEVEL_MAP } from '../data/levels';
import { LANDMARK_INFO, MAP_TEMPLATE_MAP } from '../data/maps';
import { computeNeighborSupplyBonus } from '../data/worldMap';
import {
  ARMORY_TRACKS,
  FACTION_UNITS,
  UNIT_MAP,
  getArmoryTrackForUnit,
} from '../data/units';
import { BOSS_ZHANG_JIAO, HEROES, HERO_MAP, HERO_RESPAWN_COST } from '../data/heroes';
import { FORBIDDEN_OBELISK_SPELL, SPELL_MAP, getFactionSpells } from '../data/spells';
import { LEVEL_STORIES } from '../data/story';
import { TOWER_STATS } from '../data/buildings';
import {
  isLevelUnlocked,
  loadSave,
  recordLevelVictory,
  writeSave,
} from '../save';
import { findShortestPath } from './Pathfinding';
import {
  buildCurvedRoadWaypoints,
  buildRoadPathToPoint,
  clampPointToRoadNetwork,
  getBiomeAt,
  isPointOnRoadNetwork,
} from './RoadGeometry';
import { calculateDamage, getCounterMultiplier } from './Combat';
import { EconomyState } from './Economy';
import {
  CAPTURE_RADIUS,
  CityNode,
  GARRISON_MAX_COUNT,
  GARRISON_RESPAWN_INTERVAL,
} from './City';
import { UnitEntity } from './Unit';
import { ProjectileEntity } from './Projectile';
import {
  BossZhangJiaoController,
  HeroSlot,
  canRespawnHero,
  castHeroActiveSkill,
  createHeroUnit,
  tickHeroSlots,
} from './Hero';
import { EventManager } from './Events';
import { AIController } from './AI';

export type SfxEvent =
  | 'click'
  | 'spawn'
  | 'melee'
  | 'bow'
  | 'explosion'
  | 'victory'
  | 'event';

export interface GameOptions {
  storage?: Storage;
  onSound?: (sfx: SfxEvent) => void;
  onStateChange?: () => void;
  onLevelStart?: () => void;
}

export interface LandmarkBuffSummary {
  atkMult: number;
  moveMult: number;
  granaryCount: number;
  armoryCount: number;
  postCount: number;
  beaconCount: number;
}

export interface CommandMarkerVisual {
  id: number;
  fromX?: number;
  fromY?: number;
  x: number;
  y: number;
  kind: 'move' | 'attack' | 'city';
  elapsed: number;
  duration: number;
}

export const MAX_UNITS = 200;

export class Game {
  public readonly maxUnits = MAX_UNITS;
  private storage?: Storage;
  private onSound?: (sfx: SfxEvent) => void;
  private onStateChange?: () => void;
  private onLevelStart?: () => void;

  public save: SaveData;
  public screen: GameScreenState = 'menu';
  public selectedCampaign: 'shu' | 'wei' | 'wu' | 'true' = 'shu';
  public endingCampaign: 'shu' | 'wei' | 'wu' | 'true' = 'shu';

  public level: LevelDef = LEVEL_MAP.shu_1;
  public template: MapTemplateDef = MAP_TEMPLATE_MAP.A;
  public playerFaction: PlayableFactionId = 'shu';
  public selectedHeroIds: string[] = [];

  public cities: CityNode[] = [];
  private cityMap = new Map<string, CityNode>();
  public units: UnitEntity[] = [];
  public projectiles: ProjectileEntity[] = [];
  public heroes: HeroSlot[] = [];
  /** 敌对势力（敌国一 + 敌国二）城防与领军将领槽位 */
  public enemyHeroes: HeroSlot[] = [];
  public bossUnit: UnitEntity | null = null;
  public bossController = new BossZhangJiaoController();
  /** 路旁由守军看守的高价值军饷宝箱 */
  public treasures: TreasureChestState[] = [];
  /** 当前战局生效的军政条令全局加成快照 */
  public decreeBonuses: DecreeBonuses = computeDecreeBonuses({}, 'shu');
  /** 局内三系军械锻造阶数（步兵甲刃 / 弓谋奇械 / 铁骑鞍铠：Ⅰ → Ⅱ → Ⅲ） */
  public armoryTiers: Record<'player' | 'enemy' | 'enemy2', ArmoryTierMap> = {
    player: { infantry: 1, ranged: 1, cavalry: 1 },
    enemy: { infantry: 1, ranged: 1, cavalry: 1 },
    enemy2: { infantry: 1, ranged: 1, cavalry: 1 },
  };
  /** 九州大舆图相邻已收复疆域提供的「驰道贯通」开局补给 */
  public connectedSupplyNeighbors: ReturnType<
    typeof computeNeighborSupplyBonus
  >['neighbors'] = [];
  public neighborSupplyGold = 0;
  public neighborSupplyFood = 0;
  private neighborSupplyAnnounced = false;

  public playerEco = new EconomyState(200, 120, 20);
  public enemyEco = new EconomyState(450, 300, 20);
  public enemyEco2 = new EconomyState(450, 300, 20);
  public events = new EventManager();
  public ai = new AIController();
  public ai2 = new AIController();
  private capBFellAnnounced = false;
  private capCFellAnnounced = false;

  public spellCooldowns = new Map<string, number>();
  public activeZones: ActiveZoneEffect[] = [];
  public vfx: ActiveEffectVisual[] = [];
  public floatingTexts: FloatingTextVisual[] = [];
  public particles: ParticleVisual[] = [];
  public shakeIntensity = 0;
  public toasts: ToastMessage[] = [];

  public selectedCityId: string | null = null;
  /** 战场上直接点选的城周「⚒ 木牌建造桩」（切换底部弧形控制台至木牌建造模式） */
  public selectedBuildPlot: { cityId: string; slotIndex: number } | null = null;
  /** 底部弧形城邦控制台开关（选中城池或木牌桩时展开，点空地/Esc 收起） */
  public cityPanelOpen = false;
  private obeliskUnlockedAnnounced = false;
  private repairSparkTimer = 0;
  public tutorialDismissed = false;
  public playerTotalQueuedUnits = 0;
  public playerHasMovedUnits = false;
  public selectedUnitIds = new Set<number>();
  public commandMarkers: CommandMarkerVisual[] = [];
  public activeUnitTab: PlayableFactionId = 'shu';
  public targeting: TargetingState | null = null;
  public dialogue: DialogueSession | null = null;
  public lastResult: BattleResult | null = null;

  public elapsed = 0;
  public midDialogueShown = false;
  public speed: 1 | 2 | 3 = 1;

  private nextUnitId = 1;
  private nextProjId = 1;
  private nextVfxId = 1;
  private nextZoneId = 1;
  private nextToastId = 1;
  private nextFloatId = 1;
  private nextMarkerId = 1;
  private pathCache = new Map<string, string[]>();

  constructor(options: GameOptions = {}) {
    this.storage = options.storage;
    this.onSound = options.onSound;
    this.onStateChange = options.onStateChange;
    this.onLevelStart = options.onLevelStart;
    this.save = loadSave(this.storage);
    this.speed = this.save.settings.speed;
  }

  public emitSound(sfx: SfxEvent): void {
    if (!this.save.settings.muted) {
      this.onSound?.(sfx);
    }
  }

  public notifyUI(): void {
    this.onStateChange?.();
  }

  public persistSave(): void {
    writeSave(this.save, this.storage);
  }

  public setSpeed(speed: 1 | 2 | 3): void {
    this.speed = speed;
    this.save.settings.speed = speed;
    this.persistSave();
    this.emitSound('click');
    this.notifyUI();
  }

  public cycleSpeed(): void {
    const next: 1 | 2 | 3 = this.speed === 1 ? 2 : this.speed === 2 ? 3 : 1;
    this.setSpeed(next);
  }

  public toggleMute(): void {
    this.save.settings.muted = !this.save.settings.muted;
    this.persistSave();
    this.notifyUI();
  }

  public get isDevMode(): boolean {
    return Boolean(this.save.settings.devMode);
  }

  /** 开启/关闭开发者自由选关模式（无损覆盖：关闭后立即恢复真实存档解锁进度） */
  public toggleDevMode(force?: boolean): boolean {
    const next = force ?? !this.isDevMode;
    if (next) {
      this.save.settings.devMode = true;
    } else {
      delete this.save.settings.devMode;
    }
    this.persistSave();
    this.emitSound('click');
    this.notifyUI();
    return next;
  }

  public setScreen(screen: GameScreenState): void {
    this.screen = screen;
    this.targeting = null;
    this.notifyUI();
  }

  public openCampaign(campaign: 'shu' | 'wei' | 'wu' | 'true'): void {
    if (campaign === 'true' && !this.save.trueEndingUnlocked && !this.isDevMode) {
      return;
    }
    this.selectedCampaign = campaign;
    this.screen = 'level_select';
    this.emitSound('click');
    this.notifyUI();
  }

  public togglePause(): void {
    if (this.screen === 'playing') {
      this.screen = 'paused';
      this.targeting = null;
      this.emitSound('click');
      this.notifyUI();
    } else if (this.screen === 'paused') {
      this.screen = 'playing';
      this.emitSound('click');
      this.notifyUI();
    }
  }

  public getCity(id: string): CityNode | undefined {
    return this.cityMap.get(id);
  }

  public getShortestPath(fromId: string, toId: string): string[] {
    const key = `${this.template.id}:${fromId}->${toId}`;
    const cached = this.pathCache.get(key);
    if (cached) return [...cached];
    const path = findShortestPath(this.template, fromId, toId);
    this.pathCache.set(key, path);
    return [...path];
  }

  public getEnemyVisualFaction(): VisualFaction {
    return this.level.visualEnemyFaction ?? this.level.enemyFaction;
  }

  public getEnemy2Faction(): FactionId | null {
    if (!this.level.enemyFaction2) return null;
    // 终章或任意模式若第二敌国恰与玩家主势力撞车，自动切至另一非玩家三国势力
    if (this.level.enemyFaction2 === this.playerFaction) {
      const candidates: PlayableFactionId[] = ['wei', 'wu', 'shu'];
      return (
        candidates.find(
          (f) => f !== this.playerFaction && f !== this.level.enemyFaction,
        ) ?? 'wu'
      );
    }
    return this.level.enemyFaction2;
  }

  public getEnemy2VisualFaction(): VisualFaction {
    return this.getEnemy2Faction() ?? 'wu';
  }

  public getEnemy2Roster(): string[] {
    const f2 = this.getEnemy2Faction();
    if (!f2) return [];
    if (f2 === this.level.enemyFaction2 && this.level.enemyRoster2?.length) {
      return this.level.enemyRoster2;
    }
    if (f2 === 'shu' || f2 === 'wei' || f2 === 'wu') {
      return FACTION_UNITS[f2].slice(0, 5).map((u) => u.id);
    }
    return this.level.enemyRoster2 ?? [];
  }

  public getEnemy2HeroIds(): string[] {
    const f2 = this.getEnemy2Faction();
    if (!f2) return [];
    if (f2 === this.level.enemyFaction2 && this.level.enemyHeroes2?.length) {
      return this.level.enemyHeroes2;
    }
    return HEROES.filter((h) => h.faction === f2)
      .slice(0, 2)
      .map((h) => h.id);
  }

  public getVisualFactionForOwner(owner: Owner): VisualFaction {
    if (owner === 'player') return this.playerFaction;
    if (owner === 'enemy') return this.getEnemyVisualFaction();
    if (owner === 'enemy2') return this.getEnemy2VisualFaction();
    return 'neutral';
  }

  /** 判断两个阵营之间是否敌对（支持孙刘同盟友军 AI & 诸侯合击机制） */
  public isHostile(ownerA: Owner, ownerB: Owner): boolean {
    if (ownerA === ownerB) return false;
    if (ownerA === 'neutral' || ownerB === 'neutral') return true;
    if (
      this.level.allySide2 &&
      ((ownerA === 'player' && ownerB === 'enemy2') ||
        (ownerA === 'enemy2' && ownerB === 'player'))
    ) {
      return false;
    }
    if (
      this.level.coalitionVsPlayer &&
      ((ownerA === 'enemy' && ownerB === 'enemy2') ||
        (ownerA === 'enemy2' && ownerB === 'enemy'))
    ) {
      return false;
    }
    return true;
  }

  /** 是否已占领奇门法坛(烽火台)或建成 >= 2 座祈禳石碑，从而解锁终极禁咒「天火陨星」 */
  public isObeliskSpellUnlocked(): boolean {
    let altarCount = 0;
    for (const c of this.cities) {
      if (c.owner !== 'player' || c.type !== 'town' || c.isRuins || !c.isOperational) {
        continue;
      }
      if (c.landmark === 'beacon') return true;
      for (const s of c.slots) {
        if (s && s.type === 'altar' && s.buildRemaining <= 0) {
          altarCount++;
        }
      }
    }
    return altarCount >= 2;
  }

  public getStandingHostileCapitalId(owner: Owner): string {
    const allCaps: Array<{ id: 'cap_a' | 'cap_b' | 'cap_c'; owner: Owner }> = [
      { id: 'cap_a', owner: 'player' },
      { id: 'cap_b', owner: 'enemy' },
      { id: 'cap_c', owner: 'enemy2' },
    ];
    for (const item of allCaps) {
      if (!this.isHostile(owner, item.owner)) continue;
      const c = this.getCity(item.id);
      if (c && c.hp > 0) return item.id;
    }
    return owner === 'player' ? 'cap_b' : 'cap_a';
  }

  public getAvailableUnitsForTab(tab: PlayableFactionId): UnitDef[] {
    const all = Object.values(UNIT_MAP).filter((u) => u.faction === tab);
    if (this.level.campaign === 'true' || this.isDevMode) {
      return all;
    }
    const unlocked = new Set(this.save.unlockedUnits[tab] ?? []);
    return all.filter((u) => unlocked.has(u.id));
  }

  public startLevel(
    levelId: string,
    playerFaction: PlayableFactionId,
    heroIds: string[],
  ): void {
    const lv = LEVEL_MAP[levelId];
    if (!lv) return;
    this.level = lv;
    this.template = MAP_TEMPLATE_MAP[lv.template];
    this.playerFaction = playerFaction;
    this.activeUnitTab = playerFaction;
    this.selectedHeroIds = heroIds.slice(0, 2);

    this.cities = [];
    this.cityMap.clear();
    this.units = [];
    this.projectiles = [];
    this.heroes = [];
    this.enemyHeroes = [];
    this.bossUnit = null;
    this.treasures = [];
    this.decreeBonuses = computeDecreeBonuses(this.save.decrees, playerFaction);
    const neighborSupply = computeNeighborSupplyBonus(lv.id, this.save);
    this.connectedSupplyNeighbors = neighborSupply.neighbors;
    this.neighborSupplyGold = neighborSupply.goldBonus;
    this.neighborSupplyFood = neighborSupply.foodBonus;
    this.neighborSupplyAnnounced = false;
    this.capBFellAnnounced = false;
    this.capCFellAnnounced = false;
    this.activeZones = [];
    this.vfx = [];
    this.floatingTexts = [];
    this.particles = [];
    this.shakeIntensity = 0;
    this.toasts = [];
    this.spellCooldowns.clear();
    this.pathCache.clear();
    this.selectedUnitIds.clear();
    this.commandMarkers = [];
    this.selectedBuildPlot = null;
    this.cityPanelOpen = false;
    this.obeliskUnlockedAnnounced = false;
    this.armoryTiers = {
      player: { infantry: 1, ranged: 1, cavalry: 1 },
      enemy: { infantry: 1, ranged: 1, cavalry: 1 },
      enemy2: { infantry: 1, ranged: 1, cavalry: 1 },
    };
    this.repairSparkTimer = 0;
    this.tutorialDismissed = false;
    this.playerTotalQueuedUnits = 0;
    this.playerHasMovedUnits = false;
    this.targeting = null;
    this.lastResult = null;
    this.elapsed = 0;
    this.midDialogueShown = false;
    this.nextUnitId = 1;
    this.nextProjId = 1;
    this.nextVfxId = 1;
    this.nextZoneId = 1;
    this.nextToastId = 1;
    this.nextFloatId = 1;
    this.nextMarkerId = 1;

    this.playerEco = new EconomyState(
      lv.startGold + this.decreeBonuses.startGoldBonus + this.neighborSupplyGold,
      lv.startFood + this.decreeBonuses.startFoodBonus + this.neighborSupplyFood,
      Math.min(100, lv.startStrategy + this.decreeBonuses.startStrategyBonus),
    );
    const isIntroStage = lv.index === 1 && lv.campaign !== 'true';
    const enemyInitGold = isIntroStage ? 180 : lv.index === 2 ? 320 : 420;
    const enemyInitFood = isIntroStage ? 120 : lv.index === 2 ? 220 : 290;
    this.enemyEco = new EconomyState(enemyInitGold, enemyInitFood, isIntroStage ? 10 : 25);
    this.enemyEco2 = new EconomyState(enemyInitGold, enemyInitFood, 25);
    this.events.reset();
    this.ai.reset(lv.firstWave);
    this.ai2.reset(Math.max(16, lv.firstWave - 4));
    this.bossController = new BossZhangJiaoController();

    const enemyVisual = this.getEnemyVisualFaction();
    const enemy2Faction = this.getEnemy2Faction();
    const enemy2Visual = this.getEnemy2VisualFaction();
    const capLv = Math.max(1, Math.min(3, lv.enemyCapitalLevel)) as 1 | 2 | 3;

    for (const nodeDef of this.template.nodes) {
      let effectiveNode = nodeDef;
      let vf: VisualFaction = 'neutral';
      let initLv: 1 | 2 | 3 = 1;
      if (nodeDef.owner === 'player') {
        vf = playerFaction;
      } else if (nodeDef.owner === 'enemy') {
        vf = enemyVisual;
        if (nodeDef.type === 'capital') initLv = capLv;
      } else if (nodeDef.owner === 'enemy2') {
        if (enemy2Faction) {
          vf = enemy2Visual;
          if (nodeDef.type === 'capital') initLv = capLv;
        } else {
          effectiveNode = { ...nodeDef, type: 'town', owner: 'neutral' };
        }
      }
      const city = new CityNode(effectiveNode, vf, initLv);
      this.cities.push(city);
      this.cityMap.set(city.id, city);
    }

    this.selectedCityId = 'cap_a';

    // 随关卡递增中立城与敌主城初始守军数（第 1 关新手关 2 名，第 2 关 3 名，第 3 关起满编 4 名）
    const townGarrisonInit =
      lv.campaign !== 'true' && lv.index === 1
        ? 2
        : lv.campaign !== 'true' && lv.index === 2
          ? 3
          : GARRISON_MAX_COUNT;
    const capGuardInit =
      lv.campaign !== 'true' && lv.index === 1
        ? 2
        : lv.campaign !== 'true' && lv.index === 2
          ? 3
          : 4;

    // 1. 初始化所有中立城守军（站位收紧在城池广场内，绝不跑到草坪上）
    for (const city of this.cities) {
      if (city.type === 'town' && city.owner === 'neutral') {
        for (let i = 0; i < townGarrisonInit; i++) {
          this.spawnGarrisonForCity(city, i);
        }
      }
    }

    // 2. 为敌方主城（cap_b 及三国混战的 cap_c）部署对应势力的守城士兵与镇守将领！
    const capB = this.getCity('cap_b');
    if (capB && capB.owner === 'enemy') {
      this.spawnCapitalDefenders(capB, 'enemy', enemyVisual, lv.enemyRoster, capGuardInit);
      this.spawnEnemyGeneralsForSide(
        capB,
        'enemy',
        enemyVisual,
        lv.enemyHeroes ?? [],
      );
    }
    const capC = this.getCity('cap_c');
    if (capC && capC.owner === 'enemy2' && enemy2Faction) {
      this.spawnCapitalDefenders(
        capC,
        'enemy2',
        enemy2Visual,
        this.getEnemy2Roster(),
        capGuardInit,
      );
      this.spawnEnemyGeneralsForSide(
        capC,
        'enemy2',
        enemy2Visual,
        this.getEnemy2HeroIds(),
      );
    }

    // 3. 登记玩家已选武将（0–2 名）为待命未出阵状态，由玩家在战局中自主选择时机与城池派遣！
    for (let i = 0; i < this.selectedHeroIds.length; i++) {
      const hDef = HERO_MAP[this.selectedHeroIds[i]];
      if (!hDef) continue;
      this.heroes.push({
        def: hDef,
        owner: 'player',
        homeCapitalId: 'cap_a',
        unit: null,
        activeCooldown: 0,
        respawnRemaining: 0,
        alive: false,
        deployed: false,
      });
    }

    // 4. 终章生成 BOSS 张角驻守黄天主城
    if (lv.enemyBoss === 'zhang_jiao' && capB) {
      const boss = createHeroUnit(
        this.nextUnitId++,
        BOSS_ZHANG_JIAO,
        'enemy',
        'huang',
        capB.x - 18,
        capB.y + 8,
        ['cap_b'],
        true,
      );
      this.bossUnit = boss;
      this.units.push(boss);
    }

    // 4.5 初始化路旁守卫军饷宝箱（致敬原版食人魔财宝机制：高血温和伤害守卫，清卫拾取可逆转兵力/经济差距）
    if (this.template.treasures) {
      for (const tr of this.template.treasures) {
        this.treasures.push({ def: tr, opened: false, openedBy: null });
        const isFirstIntro = lv.campaign !== 'true' && lv.index === 1;
        const guardCount = isFirstIntro ? Math.min(1, tr.guards) : tr.guards;
        const guardScale = isFirstIntro ? 0.78 : 1.0;
        for (let g = 0; g < guardCount; g++) {
          const ang = (g / Math.max(1, guardCount)) * Math.PI * 2 + 0.6;
          const gx = tr.x + Math.cos(ang) * 20;
          const gy = tr.y + Math.sin(ang) * 14;
          const guard = new UnitEntity(
            this.nextUnitId++,
            UNIT_MAP.militia,
            'neutral',
            'neutral',
            gx,
            gy,
            ['cap_a'],
            guardScale,
          );
          if (!isFirstIntro) {
            // 对齐原版 OGRE 食人魔（高血量肉桩、10–15 温和低攻击）
            const ogreHp = Math.round(280 * Math.min(1.35, Math.max(0.85, lv.difficulty)));
            guard.maxHp = ogreHp;
            guard.hp = ogreHp;
            guard.armor = 14;
            guard.atkMin = 10;
            guard.atkMax = 15;
            guard.atk = 13;
          }
          guard.isGarrison = true;
          guard.homeCityId = tr.id;
          guard.isTreasureGuard = true;
          guard.isSleeping = true;
          this.units.push(guard);
        }
      }
    }

    // 初始化法术冷却表（含奇门法坛终极禁咒）
    for (const sp of [...getFactionSpells(playerFaction), FORBIDDEN_OBELISK_SPELL]) {
      this.spellCooldowns.set(sp.id, 0);
    }

    // 进入开场对话
    const story = LEVEL_STORIES[lv.id];
    if (story && (story.intro.length > 0 || story.opening.length > 0)) {
      this.dialogue = {
        mode: 'opening',
        intro: story.intro[0],
        lines: [...story.opening],
        index: 0,
      };
      this.screen = 'dialogue';
    } else {
      this.dialogue = null;
      this.screen = 'playing';
    }

    this.onLevelStart?.();
    this.notifyUI();
  }

  public getLandmarkBuffs(owner: Owner): LandmarkBuffSummary {
    let granaryCount = 0;
    let armoryCount = 0;
    let postCount = 0;
    let beaconCount = 0;
    for (const c of this.cities) {
      if (c.owner !== owner || c.type !== 'town' || c.isRuins || !c.landmark) {
        continue;
      }
      if (c.landmark === 'granary') granaryCount++;
      else if (c.landmark === 'armory') armoryCount++;
      else if (c.landmark === 'post_station') postCount++;
      else if (c.landmark === 'beacon') beaconCount++;
    }
    return {
      atkMult: 1 + armoryCount * 0.12,
      moveMult: 1 + postCount * 0.12,
      granaryCount,
      armoryCount,
      postCount,
      beaconCount,
    };
  }

  public restartLevel(): void {
    this.startLevel(this.level.id, this.playerFaction, this.selectedHeroIds);
  }

  public advanceDialogue(): void {
    if (this.screen !== 'dialogue' || !this.dialogue) return;
    this.emitSound('click');
    if (this.dialogue.intro) {
      this.dialogue.intro = undefined;
      if (this.dialogue.lines.length === 0) {
        this.dialogue = null;
        this.screen = 'playing';
      }
      this.notifyUI();
      return;
    }
    this.dialogue.index++;
    if (this.dialogue.index >= this.dialogue.lines.length) {
      this.dialogue = null;
      this.screen = 'playing';
    }
    this.notifyUI();
  }

  public getPlayerUsedPop(): number {
    let pop = 0;
    for (const u of this.units) {
      if (u.owner === 'player' && u.isAlive && !u.isHero && u.lifetime === null) {
        pop += u.def.pop;
      }
    }
    for (const c of this.cities) {
      if (c.owner === 'player') {
        pop += c.queuedPop;
      }
    }
    return pop;
  }

  public getPlayerPopCap(): number {
    const base = this.playerEco.getPopCap(
      this.cities,
      'player',
      this.events.bonusPopCap + this.decreeBonuses.popCapBonus,
    );
    return Math.max(10, base + (this.level.popCapDelta ?? 0));
  }

  public upgradeDecree(decreeId: string): boolean {
    if (!canUpgradeDecree(this.save, decreeId)) return false;
    const def = DECREE_MAP[decreeId];
    if (!def) return false;
    this.save.decrees = {
      ...(this.save.decrees ?? {}),
      [decreeId]: (this.save.decrees?.[decreeId] ?? 0) + 1,
    };
    this.decreeBonuses = computeDecreeBonuses(this.save.decrees, this.playerFaction);
    this.persistSave();
    this.emitSound('event');
    this.notifyUI();
    return true;
  }

  public resetDecrees(): void {
    this.save.decrees = {};
    this.decreeBonuses = computeDecreeBonuses(this.save.decrees, this.playerFaction);
    this.persistSave();
    this.emitSound('click');
    this.notifyUI();
  }

  public hasAliveHero(heroId: string): boolean {
    return this.heroes.some((h) => h.def.id === heroId && h.alive);
  }

  public selectCity(cityId: string | null): void {
    this.selectedCityId = cityId;
    this.selectedBuildPlot = null;
    if (cityId) {
      const c = this.getCity(cityId);
      if (c && c.owner === 'player' && c.type !== 'tower_slot' && !c.isRuins) {
        this.cityPanelOpen = true;
      }
    } else {
      this.cityPanelOpen = false;
    }
    this.emitSound('click');
    this.notifyUI();
  }

  public selectTownBuildPlot(cityId: string, slotIndex: number): boolean {
    const c = this.getCity(cityId);
    if (!c || c.owner !== 'player' || c.type !== 'town' || c.isRuins) return false;
    if (slotIndex < 0 || slotIndex >= c.slots.length) return false;
    this.selectedCityId = cityId;
    this.selectedBuildPlot = { cityId, slotIndex };
    this.cityPanelOpen = true;
    this.emitSound('click');
    this.notifyUI();
    return true;
  }

  public clearSelectedBuildPlot(): void {
    if (this.selectedBuildPlot) {
      this.selectedBuildPlot = null;
      this.notifyUI();
    }
  }

  public toggleCityPanel(force?: boolean): void {
    const next = force !== undefined ? force : !this.cityPanelOpen;
    if (next) {
      const cur = this.selectedCityId ? this.getCity(this.selectedCityId) : undefined;
      if (!cur || cur.owner !== 'player' || cur.type === 'tower_slot' || cur.isRuins) {
        this.selectedCityId = 'cap_a';
      }
    }
    this.cityPanelOpen = next;
    this.emitSound('click');
    this.notifyUI();
  }

  public dismissTutorial(): void {
    this.tutorialDismissed = true;
    this.notifyUI();
  }

  /** 第一关新手分步引导进度（1..5，非首关或已跳过返回 null） */
  public getTutorialStep(): 1 | 2 | 3 | 4 | 5 | null {
    if (
      this.level.campaign === 'true' ||
      this.level.index !== 1 ||
      this.tutorialDismissed ||
      this.screen !== 'playing'
    ) {
      return null;
    }
    const playerUnitsCount = this.units.filter((u) => u.isAlive && u.owner === 'player').length;
    if (this.playerTotalQueuedUnits < 2 && playerUnitsCount < 2) {
      return 1;
    }
    if (!this.playerHasMovedUnits && this.selectedUnitIds.size === 0) {
      return 2;
    }
    if (!this.playerHasMovedUnits) {
      return 3;
    }
    const playerOwnedCities = this.cities.filter(
      (c) => c.owner === 'player' && c.type !== 'tower_slot' && !c.isRuins,
    ).length;
    if (playerOwnedCities < 2) {
      return 4;
    }
    return 5;
  }

  public setCityRally(cityId: string, targetNodeId: string): boolean {
    const city = this.getCity(cityId);
    const target = this.getCity(targetNodeId);
    if (!city || !target || city.owner !== 'player' || city.type === 'tower_slot') {
      return false;
    }
    if (target.type === 'tower_slot') return false;
    if (target.id === 'cap_a') {
      city.rallyTargetId = null;
    } else if (target.id !== city.id) {
      city.rallyTargetId = target.id;
    }
    this.emitSound('click');
    this.notifyUI();
    return true;
  }

  public enqueuePlayerUnit(cityId: string, unitId: string): boolean {
    const city = this.getCity(cityId);
    const def = UNIT_MAP[unitId];
    if (!city || !def || city.owner !== 'player') return false;
    const ok = city.enqueueUnit(
      def,
      this.playerEco,
      this.getPlayerUsedPop(),
      this.getPlayerPopCap(),
    );
    if (ok) {
      this.playerTotalQueuedUnits++;
      this.emitSound('spawn');
      this.notifyUI();
    }
    return ok;
  }

  public buildInCitySlot(
    cityId: string,
    slotIndex: number,
    bType: Exclude<BuildingType, 'tower'>,
  ): boolean {
    const city = this.getCity(cityId);
    if (!city || city.owner !== 'player') return false;
    const ok = city.startBuildSlot(slotIndex, bType, this.playerEco, this.playerFaction);
    if (ok) {
      if (
        this.selectedBuildPlot &&
        this.selectedBuildPlot.cityId === cityId &&
        this.selectedBuildPlot.slotIndex === slotIndex
      ) {
        this.selectedBuildPlot = null;
      }
      this.emitSound('click');
      this.notifyUI();
    }
    return ok;
  }

  public upgradeCity(cityId: string): boolean {
    const city = this.getCity(cityId);
    if (!city || city.owner !== 'player') return false;
    const ok = city.startUpgrade(this.playerEco, this.playerFaction);
    if (ok) {
      this.emitSound('click');
      this.notifyUI();
    }
    return ok;
  }

  public getArmoryTier(owner: Owner, track: ArmoryTrack): 1 | 2 | 3 {
    if (owner === 'neutral') return 1;
    return this.armoryTiers[owner][track];
  }

  public canUpgradeArmory(
    track: ArmoryTrack,
    owner: 'player' | 'enemy' | 'enemy2' = 'player',
  ): { ok: boolean; nextTier: 2 | 3 | null; reason?: string } {
    const cur = this.armoryTiers[owner][track];
    if (cur >= 3) {
      return { ok: false, nextTier: null, reason: '已达 Ⅲ 阶巅峰' };
    }
    const nextTier = (cur + 1) as 2 | 3;
    let maxCityLv = 1;
    let hasArmoryLandmark = false;
    for (const c of this.cities) {
      if (c.owner !== owner || c.type === 'tower_slot' || !c.isOperational) {
        continue;
      }
      if (c.level > maxCityLv) maxCityLv = c.level;
      if (c.landmark === 'armory') hasArmoryLandmark = true;
    }

    if (nextTier === 2 && maxCityLv < 2 && !hasArmoryLandmark) {
      return {
        ok: false,
        nextTier,
        reason: '需先将任一城池升至 Lv.2 或占领【⚒铁匠坊】',
      };
    }
    if (nextTier === 3 && maxCityLv < 3 && !hasArmoryLandmark) {
      return {
        ok: false,
        nextTier,
        reason: '需将城池升至 Lv.3 或占领【⚒铁匠坊】方可锻造 Ⅲ 阶神兵',
      };
    }

    const spec = ARMORY_TRACKS[track].tiers[nextTier];
    const eco =
      owner === 'player'
        ? this.playerEco
        : owner === 'enemy'
          ? this.enemyEco
          : this.enemyEco2;
    if (!eco.canAfford(spec.gold, spec.food)) {
      return {
        ok: false,
        nextTier,
        reason: `资源不足（需 ${spec.gold}金 ${spec.food}粮）`,
      };
    }
    return { ok: true, nextTier };
  }

  public upgradeArmory(
    track: ArmoryTrack,
    owner: 'player' | 'enemy' | 'enemy2' = 'player',
  ): boolean {
    const check = this.canUpgradeArmory(track, owner);
    if (!check.ok || !check.nextTier) return false;
    const spec = ARMORY_TRACKS[track].tiers[check.nextTier];
    const eco =
      owner === 'player'
        ? this.playerEco
        : owner === 'enemy'
          ? this.enemyEco
          : this.enemyEco2;
    if (!eco.spend(spec.gold, spec.food)) return false;

    this.armoryTiers[owner][track] = check.nextTier;
    for (const u of this.units) {
      if (
        u.isAlive &&
        u.owner === owner &&
        !u.isHero &&
        !u.isBoss &&
        getArmoryTrackForUnit(u.def) === track
      ) {
        u.syncUpgrades(check.nextTier);
        if (owner === 'player') {
          this.spawnParticles(u.x, u.y - 12, 4, 'spark', '#ffe26a');
        }
      }
    }

    if (owner === 'player') {
      const def = ARMORY_TRACKS[track];
      const roman = check.nextTier === 2 ? 'Ⅱ' : 'Ⅲ';
      this.pushToast(
        `${def.icon} ${def.name}晋升 ${roman} 阶！`,
        spec.summary,
        '人和',
      );
      this.emitSound('event');
      this.notifyUI();
    }
    return true;
  }

  private announceVeteranIfPromoted(u: UnitEntity | null | undefined): void {
    if (!u || !u.veteranJustPromoted) return;
    u.veteranJustPromoted = false;
    this.addVfx({
      kind: 'impact',
      x: u.x,
      y: u.y - 6,
      radius: 30,
      color: '#ffe055',
      duration: 0.38,
    });
    if (u.owner === 'player') {
      this.addFloatingText(u.x, u.y - 36, '★ 晋升精锐', '#ffe45e', 1.16);
      this.spawnParticles(u.x, u.y - 14, 5, 'spark', '#ffe45e');
    }
  }

  public buildTowerAt(slotId: string): boolean {
    const slot = this.getCity(slotId);
    if (!slot || slot.type !== 'tower_slot' || !slot.near) return false;
    const nearCity = this.getCity(slot.near);
    const ok = slot.startBuildTower(
      this.playerEco,
      nearCity,
      this.playerFaction,
      'player',
    );
    if (ok) {
      this.emitSound('click');
      this.notifyUI();
    }
    return ok;
  }

  public beginTargeting(kind: 'spell' | 'hero', id: string): boolean {
    if (this.screen !== 'playing') return false;
    if (kind === 'spell') {
      const sp = SPELL_MAP[id];
      if (!sp) return false;
      if (id === 'meteor' && !this.isObeliskSpellUnlocked()) {
        this.pushToast(
          '奇门禁咒未破封',
          '需先占领场上「🔥 奇门法坛/烽火台」或建成 2 座「🗿 祈禳石碑」方可解锁天火陨星！',
          '提示',
        );
        return false;
      }
      const cd = this.spellCooldowns.get(id) ?? 0;
      if (cd > 0 || !this.playerEco.canAffordStrategy(sp.cost)) return false;
      if (sp.target === 'none') {
        return this.castSpell(id);
      }
      this.targeting = {
        kind: 'spell',
        id,
        name: sp.name,
        target: sp.target,
        radius: sp.radius ?? 80,
      };
      this.emitSound('click');
      this.notifyUI();
      return true;
    }

    const slot = this.heroes.find((h) => h.def.id === id);
    if (!slot) return false;
    if (!slot.deployed) {
      return this.deployHero(id);
    }
    if (!slot.alive) {
      return this.respawnHero(id);
    }
    if (
      slot.activeCooldown > 0 ||
      !this.playerEco.canAffordStrategy(slot.def.active.cost)
    ) {
      return false;
    }
    if (slot.def.active.target === 'self' || slot.def.active.target === 'none') {
      return this.castHeroSkill(id);
    }
    this.targeting = {
      kind: 'hero',
      id,
      name: `${slot.def.name}·${slot.def.active.name}`,
      target: 'point',
      radius: slot.def.active.radius ?? 150,
    };
    this.emitSound('click');
    this.notifyUI();
    return true;
  }

  public cancelTargeting(): void {
    if (this.targeting) {
      this.targeting = null;
      this.notifyUI();
    }
  }

  public castSpell(
    spellId: string,
    targetX?: number,
    targetY?: number,
    targetCityId?: string,
  ): boolean {
    const sp = SPELL_MAP[spellId];
    if (!sp) return false;
    if (spellId === 'meteor' && !this.isObeliskSpellUnlocked()) return false;
    const cd = this.spellCooldowns.get(spellId) ?? 0;
    if (cd > 0) return false;
    if (!this.playerEco.canAffordStrategy(sp.cost)) return false;

    if (sp.target === 'point') {
      if (targetX === undefined || targetY === undefined) return false;
      if (
        targetX < 0 ||
        targetX > this.template.worldWidth ||
        targetY < 0 ||
        targetY > this.template.worldHeight
      ) {
        return false;
      }
    }
    if (sp.target === 'friendly_city') {
      const city = targetCityId ? this.getCity(targetCityId) : undefined;
      if (!city || city.owner !== 'player' || city.type === 'tower_slot' || city.isRuins) {
        return false;
      }
      if (spellId === 'reinforce' && this.units.length >= this.maxUnits) {
        this.pushToast('单位上限', '当前同屏单位已达 200 上限，暂无法召唤援军。', '提示');
        return false;
      }
    }

    this.playerEco.spendStrategy(sp.cost);
    const cdMult =
      (this.hasAliveHero('guo_jia') ? 0.8 : 1.0) * this.decreeBonuses.cooldownMult;
    this.spellCooldowns.set(spellId, sp.cooldown * cdMult);
    this.targeting = null;

    const fireMult = this.hasAliveHero('zhou_yu') ? 1.25 : 1.0;

    switch (spellId) {
      case 'reinforce': {
        const city = this.getCity(targetCityId!)!;
        for (let i = 0; i < 4; i++) {
          const ang = (i / 4) * Math.PI * 2 + 0.4;
          const sx = city.x + Math.cos(ang) * 24;
          const sy = city.y + Math.sin(ang) * 18;
          const u = this.spawnUnitDirect(
            UNIT_MAP.militia,
            'player',
            this.playerFaction,
            sx,
            sy,
            [city.id],
            1.0,
          );
          if (u) {
            u.lifetime = 30;
            u.setStandbyAt(sx, sy);
          }
        }
        this.addVfx({
          kind: 'inspire',
          x: city.x,
          y: city.y,
          radius: 90,
          color: '#ffd65c',
          duration: 0.6,
        });
        this.emitSound('spawn');
        break;
      }
      case 'inspire':
        this.events.inspireRemaining = Math.max(this.events.inspireRemaining, 10);
        this.emitSound('event');
        break;
      case 'thunder': {
        const radius = sp.radius ?? 120;
        for (const u of this.units) {
          if (!u.isAlive || !this.isHostile('player', u.owner)) continue;
          if (Math.hypot(u.x - targetX!, u.y - targetY!) <= radius) {
            u.applyDamage(80);
          }
        }
        for (const c of this.cities) {
          if (!c.isOperational || c.owner === 'neutral' || !this.isHostile('player', c.owner)) {
            continue;
          }
          if (Math.hypot(c.x - targetX!, c.y - targetY!) <= radius + 35) {
            c.takeDamage(Math.floor(80 * 0.5));
          }
        }
        this.addVfx({
          kind: 'lightning',
          x: targetX!,
          y: targetY!,
          radius,
          color: '#79d2ff',
          duration: 0.55,
        });
        this.emitSound('explosion');
        break;
      }
      case 'meteor': {
        // 原版《城邦争霸》魔法塔解锁终极禁咒：天火陨星群轰炸！
        const radius = sp.radius ?? 175;
        for (const u of this.units) {
          if (!u.isAlive || !this.isHostile('player', u.owner)) continue;
          if (Math.hypot(u.x - targetX!, u.y - targetY!) <= radius) {
            u.applyDamage(Math.round(145 * fireMult));
            u.applyStun(1.2);
          }
        }
        for (const c of this.cities) {
          if (!c.isOperational || c.owner === 'neutral' || !this.isHostile('player', c.owner)) {
            continue;
          }
          if (Math.hypot(c.x - targetX!, c.y - targetY!) <= radius + 42) {
            c.takeDamage(Math.round(105 * fireMult));
          }
        }
        this.triggerShake(7.2);
        const offsets = [
          [0, 0],
          [-56, -34],
          [62, -28],
          [-44, 42],
          [52, 38],
        ];
        for (const [ox, oy] of offsets) {
          this.addVfx({
            kind: 'fire',
            x: targetX! + ox,
            y: targetY! + oy,
            radius: radius * 0.55,
            color: '#ff6d1f',
            duration: 0.9,
          });
          this.spawnParticles(targetX! + ox, targetY! + oy, 6, 'ember', '#ffb13b');
        }
        this.addFloatingText(targetX!, targetY! - 36, '☄ 天火陨星！', '#ffae38', 1.35);
        this.emitSound('explosion');
        break;
      }
      case 'heal': {
        const radius = sp.radius ?? 150;
        for (const u of this.units) {
          if (!u.isAlive || this.isHostile('player', u.owner) || u.owner === 'neutral') continue;
          if (Math.hypot(u.x - targetX!, u.y - targetY!) <= radius) {
            u.heal(u.maxHp * 0.3);
          }
        }
        this.addVfx({
          kind: 'heal',
          x: targetX!,
          y: targetY!,
          radius,
          color: '#5be28c',
          duration: 0.7,
        });
        this.emitSound('event');
        break;
      }
      case 'grace':
        for (const u of this.units) {
          if (u.owner !== 'player' || !u.isAlive) continue;
          u.heal(u.maxHp * 0.2);
          u.applyShield(30, 8.0);
        }
        this.addVfx({
          kind: 'grace',
          x: this.getCity('cap_a')?.x ?? 120,
          y: 300,
          radius: 260,
          color: '#8ff0b0',
          duration: 0.8,
        });
        this.emitSound('event');
        break;
      case 'farm_order':
        this.playerEco.addGold(80);
        this.events.farmOrderRemaining = Math.max(
          this.events.farmOrderRemaining,
          20,
        );
        this.emitSound('event');
        break;
      case 'fire_ships':
        this.addZone({
          kind: 'fire_ships',
          owner: 'player',
          x: targetX!,
          y: targetY!,
          radius: sp.radius ?? 180,
          remaining: 5.0,
          tickInterval: 1.0,
          tickTimer: 0.05,
          damagePerTick: 35 * fireMult,
          buildingDamagePerTick: 20 * fireMult,
          isFire: true,
        });
        this.addVfx({
          kind: 'fire',
          x: targetX!,
          y: targetY!,
          radius: sp.radius ?? 180,
          color: '#ff5d1f',
          duration: 0.85,
        });
        this.emitSound('explosion');
        break;
      default:
        break;
    }

    this.notifyUI();
    return true;
  }

  public castHeroSkill(heroId: string, targetX?: number, targetY?: number): boolean {
    const slot = this.heroes.find((h) => h.def.id === heroId);
    if (!slot) return false;
    const ok = castHeroActiveSkill(slot, this, targetX, targetY);
    if (ok) {
      this.targeting = null;
      this.notifyUI();
    }
    return ok;
  }

  public getDeployCityForPlayer(preferredCityId?: string): CityNode | undefined {
    const pick = (cid?: string | null) => {
      if (!cid) return undefined;
      const c = this.getCity(cid);
      if (c && c.owner === 'player' && c.type !== 'tower_slot' && !c.isRuins) {
        return c;
      }
      return undefined;
    };
    return pick(preferredCityId) ?? pick(this.selectedCityId) ?? pick('cap_a');
  }

  /** 玩家自主派遣未出阵武将登城待命（免费，默认部署于当前选中己方城池或主城） */
  public deployHero(heroId: string, cityId?: string): boolean {
    const slot = this.heroes.find((h) => h.def.id === heroId);
    if (!slot || slot.deployed) return false;
    if (this.units.length >= this.maxUnits) {
      this.pushToast('单位上限', '当前战场已达 200 单位上限，暂无法派遣武将。', '提示');
      return false;
    }
    const home = this.getDeployCityForPlayer(cityId);
    if (!home) return false;

    const idx = this.heroes.indexOf(slot);
    const rawX = home.x + (idx % 2 === 0 ? -16 : 16);
    const rawY = home.y + (idx % 2 === 0 ? 12 : -12);
    const pos = clampPointToRoadNetwork(this.template, this.level.theme, rawX, rawY, 3);
    const unit = createHeroUnit(
      this.nextUnitId++,
      slot.def,
      'player',
      slot.def.faction,
      pos.x,
      pos.y,
      [home.id],
      false,
    );
    if (this.decreeBonuses.unitHpMult > 1) {
      unit.maxHp = Math.round(unit.maxHp * this.decreeBonuses.unitHpMult);
      unit.hp = unit.maxHp;
    }
    unit.setStandbyAt(pos.x, pos.y);
    this.units.push(unit);
    slot.unit = unit;
    slot.deployed = true;
    slot.alive = true;
    slot.respawnRemaining = 0;

    this.selectedUnitIds.clear();
    this.selectedUnitIds.add(unit.id);
    this.addVfx({
      kind: 'inspire',
      x: pos.x,
      y: pos.y,
      radius: 68,
      color: '#ffd966',
      duration: 0.55,
    });
    const cityLabel =
      home.type === 'capital'
        ? FACTIONS[this.playerFaction].capitalName
        : home.name ?? home.id.toUpperCase();
    this.pushToast(
      `${slot.def.name}披甲出阵`,
      `已于${cityLabel}待命！点击或右键道路/空地/城池即可调遣。`,
      '提示',
    );
    this.emitSound('spawn');
    this.notifyUI();
    return true;
  }

  public respawnHero(heroId: string, cityId?: string): boolean {
    const slot = this.heroes.find((h) => h.def.id === heroId);
    if (!slot || !canRespawnHero(slot, this.playerEco.strategy)) return false;
    if (this.units.length >= this.maxUnits) return false;

    const home = this.getDeployCityForPlayer(cityId);
    if (!home) return false;
    this.playerEco.spendStrategy(HERO_RESPAWN_COST);
    const pos = clampPointToRoadNetwork(
      this.template,
      this.level.theme,
      home.x + 20,
      home.y + 8,
      3,
    );
    const unit = createHeroUnit(
      this.nextUnitId++,
      slot.def,
      'player',
      slot.def.faction,
      pos.x,
      pos.y,
      [home.id],
      false,
    );
    if (this.decreeBonuses.unitHpMult > 1) {
      unit.maxHp = Math.round(unit.maxHp * this.decreeBonuses.unitHpMult);
      unit.hp = unit.maxHp;
    }
    unit.setStandbyAt(pos.x, pos.y);
    this.units.push(unit);
    slot.unit = unit;
    slot.alive = true;
    slot.respawnRemaining = 0;
    this.selectedUnitIds.clear();
    this.selectedUnitIds.add(unit.id);
    this.emitSound('spawn');
    this.notifyUI();
    return true;
  }

  public getSelectedPlayerUnits(): UnitEntity[] {
    const list: UnitEntity[] = [];
    for (const id of [...this.selectedUnitIds]) {
      const u = this.findUnitById(id);
      if (!u || !u.isAlive || u.owner !== 'player') {
        this.selectedUnitIds.delete(id);
      } else {
        list.push(u);
      }
    }
    return list;
  }

  public selectUnits(ids: number[], additive = false): void {
    if (!additive) this.selectedUnitIds.clear();
    for (const id of ids) {
      const u = this.findUnitById(id);
      if (u && u.isAlive && u.owner === 'player') {
        this.selectedUnitIds.add(id);
      }
    }
    this.notifyUI();
  }

  public clearUnitSelection(): void {
    if (this.selectedUnitIds.size > 0) {
      this.selectedUnitIds.clear();
      this.notifyUI();
    }
  }

  public selectAllPlayerUnits(heroesOnly = false): number {
    this.selectedUnitIds.clear();
    for (const u of this.units) {
      if (!u.isAlive || u.owner !== 'player') continue;
      if (heroesOnly && !u.isHero) continue;
      this.selectedUnitIds.add(u.id);
    }
    if (this.selectedUnitIds.size > 0) this.emitSound('click');
    this.notifyUI();
    return this.selectedUnitIds.size;
  }

  public selectPlayerUnitsNearCity(cityId: string, radius = 145): number {
    const city = this.getCity(cityId);
    if (!city) return 0;
    this.selectedUnitIds.clear();
    for (const u of this.units) {
      if (!u.isAlive || u.owner !== 'player') continue;
      if (Math.hypot(u.x - city.x, u.y - city.y) <= radius) {
        this.selectedUnitIds.add(u.id);
      }
    }
    if (this.selectedUnitIds.size > 0) this.emitSound('click');
    this.notifyUI();
    return this.selectedUnitIds.size;
  }

  public selectUnitsInWorldRect(
    x1: number,
    y1: number,
    x2: number,
    y2: number,
    additive = false,
  ): number {
    const minX = Math.min(x1, x2);
    const maxX = Math.max(x1, x2);
    const minY = Math.min(y1, y2);
    const maxY = Math.max(y1, y2);
    const matched: number[] = [];
    for (const u of this.units) {
      if (!u.isAlive || u.owner !== 'player') continue;
      if (u.x >= minX && u.x <= maxX && u.y >= minY && u.y <= maxY) {
        matched.push(u.id);
      }
    }
    if (!additive) {
      this.selectedUnitIds.clear();
    }
    for (const id of matched) {
      this.selectedUnitIds.add(id);
    }
    if (matched.length > 0) this.emitSound('click');
    this.notifyUI();
    return this.selectedUnitIds.size;
  }

  public holdSelectedUnitsPosition(): number {
    const selected = this.getSelectedPlayerUnits();
    for (const u of selected) {
      u.setStandbyAt(u.x, u.y);
    }
    if (selected.length > 0) {
      this.emitSound('click');
      this.pushToast('原地驻守', `${selected.length} 名将士已就地戒备，敌至则迎击。`, '提示');
    }
    return selected.length;
  }

  public commandSelectedUnitsToPoint(worldX: number, worldY: number): boolean {
    const selected = this.getSelectedPlayerUnits();
    if (selected.length === 0) return false;
    return this.commandUnitsToPoint(
      selected.map((u) => u.id),
      worldX,
      worldY,
    );
  }

  /**
   * 调动指定我方单位沿道路网行进至任意路间点、空旷战区或城池（多单位自动队形散开且全部约束于路网/空地内）
   */
  public commandUnitsToPoint(
    unitIds: number[],
    worldX: number,
    worldY: number,
  ): boolean {
    const units: UnitEntity[] = [];
    for (const id of unitIds) {
      const u = this.findUnitById(id);
      if (u && u.isAlive && u.owner === 'player') units.push(u);
    }
    if (units.length === 0) return false;

    let targetCity: CityNode | null = null;
    for (const c of this.cities) {
      if (c.type === 'tower_slot') continue;
      if (Math.hypot(c.x - worldX, c.y - worldY) <= 56) {
        targetCity = c;
        break;
      }
    }
    let clickedEnemyUnit = false;
    if (!targetCity) {
      for (const u of this.units) {
        if (!u.isAlive || u.owner === 'player') continue;
        if (Math.hypot(u.x - worldX, u.y - worldY) <= 28) {
          clickedEnemyUnit = true;
          break;
        }
      }
    }

    const baseX = targetCity ? targetCity.x : worldX;
    const baseY = targetCity ? targetCity.y : worldY;
    const snappedCenter = clampPointToRoadNetwork(
      this.template,
      this.level.theme,
      baseX,
      baseY,
      3,
    );

    const count = units.length;
    for (let i = 0; i < count; i++) {
      const u = units[i];
      let offsetX = 0;
      let offsetY = 0;
      if (count > 1) {
        const ring = Math.floor(i / 6);
        const slot = i % 6;
        const rad = 14 + ring * 13;
        const ang = (slot / Math.min(6, count)) * Math.PI * 2 + ring * 0.55;
        offsetX = Math.cos(ang) * rad;
        offsetY = Math.sin(ang) * rad * 0.78;
      }
      const goal = clampPointToRoadNetwork(
        this.template,
        this.level.theme,
        snappedCenter.x + offsetX,
        snappedCenter.y + offsetY,
        3,
      );
      const wps = buildRoadPathToPoint(
        this.template,
        this.level.theme,
        u.x,
        u.y,
        goal.x,
        goal.y,
        u.laneOffsetY * 0.55,
      );
      u.manualControl = true;
      u.orderMode = 'move';
      u.guardX = goal.x;
      u.guardY = goal.y;
      u.commandTargetCityId = targetCity?.id ?? null;
      u.waypoints = wps;
      u.waypointIndex = 0;
      u.targetUnitId = null;
      u.targetCityId = null;
      const lookWp =
        wps.find((p) => Math.hypot(p.x - u.x, p.y - u.y) > 10) ?? goal;
      if (Math.abs(lookWp.x - u.x) > 1) {
        u.facing = lookWp.x >= u.x ? 1 : -1;
      }
    }

    let sumX = 0;
    let sumY = 0;
    for (const u of units) {
      sumX += u.x;
      sumY += u.y;
    }
    const fromX = sumX / count;
    const fromY = sumY / count;

    const markerKind: CommandMarkerVisual['kind'] =
      clickedEnemyUnit ||
      (targetCity && (targetCity.owner === 'enemy' || targetCity.owner === 'enemy2'))
        ? 'attack'
        : targetCity
          ? 'city'
          : 'move';
    this.commandMarkers.push({
      id: this.nextMarkerId++,
      fromX,
      fromY,
      x: snappedCenter.x,
      y: snappedCenter.y,
      kind: markerKind,
      elapsed: 0,
      duration: 0.95,
    });
    if (this.commandMarkers.length > 16) this.commandMarkers.shift();

    this.playerHasMovedUnits = true;
    this.emitSound('click');
    this.notifyUI();
    return true;
  }

  private assignCurvedPath(unit: UnitEntity, nodeIds: string[]): void {
    unit.path = nodeIds.length > 0 ? [...nodeIds] : ['cap_a'];
    unit.pathIndex = unit.path.length > 1 ? 1 : 0;
    unit.targetNodeId = unit.path[unit.path.length - 1];
    unit.waypoints = buildCurvedRoadWaypoints(
      this.template,
      unit.path,
      this.level.theme,
      unit.laneOffsetY,
    );
    unit.waypointIndex = unit.waypoints.length > 1 ? 1 : 0;
    const firstWp = unit.waypoints[unit.waypointIndex];
    if (firstWp && Math.abs(firstWp.x - unit.x) > 1) {
      unit.facing = firstWp.x >= unit.x ? 1 : -1;
    }
  }

  public spawnUnitDirect(
    def: UnitDef,
    owner: Owner,
    visualFaction: VisualFaction,
    x: number,
    y: number,
    path: string[],
    statScale = 1.0,
  ): UnitEntity | null {
    if (this.units.length >= this.maxUnits) {
      return null;
    }
    const unit = new UnitEntity(
      this.nextUnitId++,
      def,
      owner,
      visualFaction,
      x,
      y,
      path,
      statScale,
    );
    if (owner === 'player' && this.decreeBonuses.unitHpMult > 1) {
      unit.externalHpMult = this.decreeBonuses.unitHpMult;
    }
    const track = getArmoryTrackForUnit(def);
    const tier = track ? this.getArmoryTier(owner, track) : 1;
    unit.syncUpgrades(tier);
    unit.hp = unit.maxHp;
    this.assignCurvedPath(unit, path);
    this.units.push(unit);
    return unit;
  }

  private spawnGarrisonForCity(city: CityNode, index = 0): void {
    if (this.units.length >= this.maxUnits) return;
    // 守军严格驻守在城池广场范围内（半径 ≤ 24px），绝不跑到草坪上
    const offsets: Array<[number, number]> = [
      [-18, 10],
      [18, 10],
      [-14, -10],
      [14, -10],
    ];
    const [ox, oy] = offsets[index % offsets.length];
    const u = new UnitEntity(
      this.nextUnitId++,
      UNIT_MAP.militia,
      'neutral',
      'neutral',
      city.x + ox,
      city.y + oy,
      [city.id],
      this.level.difficulty,
    );
    u.isGarrison = true;
    u.homeCityId = city.id;
    this.units.push(u);
  }

  private spawnCapitalDefenders(
    capital: CityNode,
    owner: 'enemy' | 'enemy2',
    visualFaction: VisualFaction,
    rosterIds: string[],
    count: number,
  ): void {
    const pool = rosterIds
      .map((id) => UNIT_MAP[id])
      .filter((u): u is UnitDef => Boolean(u));
    if (pool.length === 0) return;
    const offsets: Array<[number, number]> = [
      [-22, 12],
      [22, 12],
      [-16, -12],
      [16, -12],
    ];
    for (let i = 0; i < count; i++) {
      if (this.units.length >= this.maxUnits) return;
      const def = pool[i % pool.length];
      const [ox, oy] = offsets[i % offsets.length];
      const u = new UnitEntity(
        this.nextUnitId++,
        def,
        owner,
        visualFaction,
        capital.x + ox,
        capital.y + oy,
        [capital.id],
        this.level.difficulty,
      );
      u.isGarrison = true;
      u.homeCityId = capital.id;
      this.units.push(u);
    }
  }

  private spawnEnemyGeneralsForSide(
    capital: CityNode,
    owner: 'enemy' | 'enemy2',
    visualFaction: VisualFaction,
    heroIds: string[],
  ): void {
    const scale = Math.max(0.75, Math.min(1.15, this.level.difficulty * 0.85));
    for (let i = 0; i < heroIds.length; i++) {
      const hDef = HERO_MAP[heroIds[i]];
      if (!hDef) continue;
      const targetCap = this.getStandingHostileCapitalId(owner);
      const path = this.getShortestPath(capital.id, targetCap);
      const unit = createHeroUnit(
        this.nextUnitId++,
        hDef,
        owner,
        visualFaction,
        capital.x + (i === 0 ? -14 : 14),
        capital.y + (i === 0 ? 12 : -12),
        path,
        false,
      );
      unit.maxHp = Math.round(unit.maxHp * scale);
      unit.hp = unit.maxHp;
      unit.atk = Math.round(unit.atk * scale);
      // 首个敌方将领留守本方主城广场护城，第二将领随军沿道路巡防突击
      if (i === 0) {
        unit.isGarrison = true;
        unit.homeCityId = capital.id;
      } else {
        this.assignCurvedPath(unit, path);
      }
      this.units.push(unit);
      this.enemyHeroes.push({
        def: hDef,
        owner,
        homeCapitalId: capital.id as 'cap_b' | 'cap_c',
        unit,
        activeCooldown: 0,
        respawnRemaining: 0,
        alive: true,
        deployed: true,
      });
    }
  }

  private tickEnemyHeroes(dt: number): void {
    tickHeroSlots(this.enemyHeroes, dt);
    for (const slot of this.enemyHeroes) {
      if (slot.alive) continue;
      if (slot.respawnRemaining > 0) continue;
      const home = this.getCity(slot.homeCapitalId);
      if (!home || home.hp <= 0 || home.owner !== slot.owner) continue;
      if (this.units.length >= this.maxUnits) continue;

      const scale = Math.max(0.75, Math.min(1.15, this.level.difficulty * 0.85));
      const visual = this.getVisualFactionForOwner(slot.owner);
      const targetCap = this.getStandingHostileCapitalId(slot.owner);
      const path = this.getShortestPath(home.id, targetCap);
      const unit = createHeroUnit(
        this.nextUnitId++,
        slot.def,
        slot.owner,
        visual,
        home.x,
        home.y + 10,
        path,
        false,
      );
      unit.maxHp = Math.round(unit.maxHp * scale);
      unit.hp = unit.maxHp;
      unit.atk = Math.round(unit.atk * scale);
      this.assignCurvedPath(unit, path);
      this.units.push(unit);
      slot.unit = unit;
      slot.alive = true;
      slot.respawnRemaining = 0;
    }
  }

  public addVfx(spec: Omit<ActiveEffectVisual, 'id' | 'elapsed'>): void {
    if (this.vfx.length >= 90) this.vfx.shift();
    this.vfx.push({ ...spec, id: this.nextVfxId++, elapsed: 0 });
    if (
      spec.kind === 'lightning' ||
      spec.kind === 'fire' ||
      spec.kind === 'slash' ||
      spec.kind === 'roar' ||
      spec.kind === 'charge' ||
      spec.kind === 'drop' ||
      spec.kind === 'boss_bolt'
    ) {
      this.triggerShake(5.2);
    }
  }

  public triggerShake(amount: number): void {
    this.shakeIntensity = Math.min(10, Math.max(this.shakeIntensity, amount));
  }

  public addFloatingText(
    x: number,
    y: number,
    text: string,
    color: string,
    scale = 1.0,
  ): void {
    if (this.floatingTexts.length >= 44) this.floatingTexts.shift();
    this.floatingTexts.push({
      id: this.nextFloatId++,
      x: x + (Math.random() * 14 - 7),
      y,
      text,
      color,
      scale,
      vy: -36 - Math.random() * 14,
      elapsed: 0,
      duration: 0.78,
    });
  }

  public spawnParticles(
    x: number,
    y: number,
    count: number,
    kind: ParticleVisual['kind'],
    color: string,
  ): void {
    for (let i = 0; i < count; i++) {
      if (this.particles.length >= 160) this.particles.shift();
      const ang = Math.random() * Math.PI * 2;
      const spd =
        kind === 'spark'
          ? 70 + Math.random() * 110
          : kind === 'smoke'
            ? 14 + Math.random() * 28
            : 40 + Math.random() * 85;
      this.particles.push({
        x: x + (Math.random() * 8 - 4),
        y: y + (Math.random() * 8 - 4),
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd - (kind === 'smoke' ? 22 : 35),
        size:
          kind === 'smoke'
            ? 6 + Math.random() * 6
            : kind === 'debris'
              ? 3 + Math.random() * 3
              : 2 + Math.random() * 2.5,
        color,
        gravity: kind === 'smoke' ? -18 : kind === 'spark' ? 180 : 260,
        elapsed: 0,
        duration: kind === 'smoke' ? 0.55 : 0.32 + Math.random() * 0.22,
        kind,
      });
    }
  }

  public addZone(spec: Omit<ActiveZoneEffect, 'id'>): void {
    this.activeZones.push({ ...spec, id: this.nextZoneId++ });
  }

  public pushToast(
    title: string,
    text: string,
    category: ToastMessage['category'] = '提示',
  ): void {
    this.toasts.push({
      id: this.nextToastId++,
      title,
      text,
      category,
      remaining: 3.0,
    });
  }

  public fixedStep(dt: number): void {
    if (this.screen !== 'playing') return;

    this.elapsed += dt;

    // 0.5 九州邻域驰道贯通开局补给播报（对话结束后第一时间呈现，伴随边境运粮光流！）
    if (
      !this.neighborSupplyAnnounced &&
      this.connectedSupplyNeighbors.length > 0 &&
      this.elapsed >= 0.15
    ) {
      this.neighborSupplyAnnounced = true;
      const names = this.connectedSupplyNeighbors
        .slice(0, 3)
        .map((n) => `「${n.levelName}」`)
        .join('、');
      const isLuoyangConvergence =
        this.level.id === 'true_1' && this.connectedSupplyNeighbors.length >= 3;
      this.pushToast(
        isLuoyangConvergence ? '🐎 三路驰道合围洛阳' : '🐎 邻域驰道贯通',
        `后方已克疆域 ${names} 官道畅通，运粮驰援 +${this.neighborSupplyGold}金 +${this.neighborSupplyFood}粮！`,
        '人和',
      );
      const capA = this.getCity('cap_a');
      if (capA) {
        this.addFloatingText(
          capA.x,
          capA.y - 44,
          `驰道运粮 +${this.neighborSupplyGold}金 +${this.neighborSupplyFood}粮`,
          '#ffe46b',
          1.12,
        );
      }
    }

    // 1. 中场对话（t = parTime * 0.5）
    if (!this.midDialogueShown && this.elapsed >= this.level.parTime * 0.5) {
      this.midDialogueShown = true;
      const story = LEVEL_STORIES[this.level.id];
      if (story && story.mid.length > 0) {
        this.dialogue = {
          mode: 'mid',
          lines: [...story.mid],
          index: 0,
        };
        this.screen = 'dialogue';
        this.targeting = null;
        this.notifyUI();
        return;
      }
    }

    // 2. 冷却与 Toast/VFX 衰减
    for (const [sid, cd] of this.spellCooldowns.entries()) {
      if (cd > 0) this.spellCooldowns.set(sid, Math.max(0, cd - dt));
    }
    tickHeroSlots(this.heroes, dt);

    for (let i = this.vfx.length - 1; i >= 0; i--) {
      this.vfx[i].elapsed += dt;
      if (this.vfx[i].elapsed >= this.vfx[i].duration) {
        this.vfx.splice(i, 1);
      }
    }
    for (let i = this.floatingTexts.length - 1; i >= 0; i--) {
      const ft = this.floatingTexts[i];
      ft.elapsed += dt;
      ft.y += ft.vy * dt;
      ft.vy *= 0.96;
      if (ft.elapsed >= ft.duration) {
        this.floatingTexts.splice(i, 1);
      }
    }
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const pt = this.particles[i];
      pt.elapsed += dt;
      pt.x += pt.vx * dt;
      pt.y += pt.vy * dt;
      pt.vy += pt.gravity * dt;
      if (pt.elapsed >= pt.duration) {
        this.particles.splice(i, 1);
      }
    }
    if (this.shakeIntensity > 0.05) {
      this.shakeIntensity *= Math.max(0, 1 - dt * 11);
    } else {
      this.shakeIntensity = 0;
    }
    for (let i = this.toasts.length - 1; i >= 0; i--) {
      this.toasts[i].remaining -= dt;
      if (this.toasts[i].remaining <= 0) {
        this.toasts.splice(i, 1);
      }
    }
    for (let i = this.commandMarkers.length - 1; i >= 0; i--) {
      this.commandMarkers[i].elapsed += dt;
      if (this.commandMarkers[i].elapsed >= this.commandMarkers[i].duration) {
        this.commandMarkers.splice(i, 1);
      }
    }

    // 3. 经济结算（每秒：玩家 + 敌国一 + 三国混战敌国二）
    const hasCaoCao = this.hasAliveHero('cao_cao');
    this.playerEco.tick(dt, this.cities, 'player', {
      faction: this.playerFaction,
      hasCaoCao,
      goldIncomeMult:
        (this.events.farmOrderRemaining > 0 ? 1.3 : 1.0) *
        this.decreeBonuses.goldRateMult,
      foodIncomeMult:
        (this.events.locustRemaining > 0 ? 0.5 : 1.0) *
        this.decreeBonuses.foodRateMult,
      incomeScale: 1.0,
    });
    if (this.decreeBonuses.strategyRateMult > 1) {
      const stratRates = this.playerEco.computeRates(this.cities, 'player', {
        faction: this.playerFaction,
        hasCaoCao,
        goldIncomeMult: 1,
        foodIncomeMult: 1,
        incomeScale: 1,
      });
      this.playerEco.addStrategy(
        stratRates.strategyPerSec * (this.decreeBonuses.strategyRateMult - 1) * dt,
      );
    }
    const aiIncomeScale =
      this.level.campaign !== 'true' && this.level.index === 1
        ? 0.72
        : this.level.campaign !== 'true' && this.level.index === 2
          ? 1.05
          : Math.max(1.25, this.level.difficulty * 1.4);
    this.enemyEco.tick(dt, this.cities, 'enemy', {
      faction: this.level.enemyFaction,
      hasCaoCao: false,
      goldIncomeMult: 1.0,
      foodIncomeMult: 1.0,
      incomeScale: aiIncomeScale,
    });
    const enemy2Fac = this.getEnemy2Faction();
    if (enemy2Fac) {
      this.enemyEco2.tick(dt, this.cities, 'enemy2', {
        faction: enemy2Fac,
        hasCaoCao: false,
        goldIncomeMult: 1.0,
        foodIncomeMult: 1.0,
        incomeScale: aiIncomeScale,
      });
    }

    // 4. 随机事件 & 双敌国独立 AI & 敌方守城将领复活 & BOSS
    this.events.tick(dt, this.elapsed, this);
    this.ai.update(dt, this, {
      owner: 'enemy',
      capitalId: 'cap_b',
      faction: this.level.enemyFaction,
      visualFaction: this.getEnemyVisualFaction(),
      rosterIds: this.level.enemyRoster,
      eco: this.enemyEco,
    });
    if (enemy2Fac) {
      this.ai2.update(dt, this, {
        owner: 'enemy2',
        capitalId: 'cap_c',
        faction: enemy2Fac,
        visualFaction: this.getEnemy2VisualFaction(),
        rosterIds: this.getEnemy2Roster(),
        eco: this.enemyEco2,
      });
    }
    this.tickEnemyHeroes(dt);
    if (this.bossUnit && this.bossUnit.isAlive) {
      this.bossController.tick(dt, this.bossUnit, this);
    }

    // 5. 城池建造、队列产出、驻城修整补员、占领与箭塔攻击 + 路旁军饷宝箱拾取
    this.updateCities(dt);
    this.updateTreasures();

    // 5.5 奇门法坛禁咒破封实时播报
    if (!this.obeliskUnlockedAnnounced && this.isObeliskSpellUnlocked()) {
      this.obeliskUnlockedAnnounced = true;
      this.pushToast(
        '☄ 奇门禁咒破封！',
        '已掌控奇门法脉，左下角终极禁咒「天火陨星 (G)」现已解锁！',
        '天时',
      );
      this.emitSound('event');
    }

    // 6. 持续区域技能（借东风、冰封、火烧连营、火船夜袭）
    this.updateZones(dt);

    // 7. 单位状态、行军、索敌与攻击
    this.updateUnits(dt);

    // 8. 弹道更新与命中结算
    this.updateProjectiles(dt);

    // 9. 清理死亡单位（阵亡爆出 Q 版卡通烟团，不血腥但有清晰击杀反馈）
    for (let i = this.units.length - 1; i >= 0; i--) {
      if (!this.units[i].isAlive) {
        const dead = this.units[i];
        this.spawnParticles(
          dead.x,
          dead.y - 12,
          dead.isHero || dead.isBoss ? 12 : 5,
          'smoke',
          dead.visualFaction === 'huang' ? '#b078e8' : '#f4ebda',
        );
        if (dead.isHero || dead.isBoss) {
          this.triggerShake(6.0);
        }
        // 条令「以战养战」：我军正规士兵阵亡返还部分军饷粮草
        if (
          dead.owner === 'player' &&
          !dead.isHero &&
          dead.lifetime === null &&
          this.decreeBonuses.deathRefundRatio > 0
        ) {
          const r = this.decreeBonuses.deathRefundRatio;
          if (dead.def.costGold > 0) {
            this.playerEco.addGold(Math.round(dead.def.costGold * r));
          }
          if (dead.def.costFood > 0) {
            this.playerEco.addFood(
              Math.round(dead.def.costFood * r),
              this.playerEco.getFoodCap(this.cities, 'player'),
            );
          }
        }
        this.selectedUnitIds.delete(dead.id);
        this.units.splice(i, 1);
      }
    }
    tickHeroSlots(this.heroes, 0);

    // 10. 胜负检测
    this.checkBattleOutcome();
  }

  private updateCities(dt: number): void {
    const enemyVisual = this.getEnemyVisualFaction();
    const enemy2Visual = this.getEnemy2VisualFaction();
    this.repairSparkTimer += dt;
    const emitRepairSpark = this.repairSparkTimer >= 1.1;
    if (emitRepairSpark) this.repairSparkTimer = 0;

    for (const city of this.cities) {
      const completedVisual =
        city.towerBuilderOwner === 'player'
          ? this.playerFaction
          : city.towerBuilderOwner === 'enemy'
            ? enemyVisual
            : enemy2Visual;
      city.tickConstruction(dt, completedVisual);

      // 原版《城邦争霸》驻城修整机制：战火平息（城周 210px 内无敌军围攻）且友军驻留脱战时，自动修复城墙并补充士兵伤势！
      if (
        city.owner !== 'neutral' &&
        city.type !== 'tower_slot' &&
        !city.isRuins &&
        city.hp > 0 &&
        city.hitFlashTimer <= 0
      ) {
        let underSiege = false;
        for (const u of this.units) {
          if (
            u.isAlive &&
            this.isHostile(city.owner, u.owner) &&
            u.owner !== 'neutral' &&
            Math.hypot(u.x - city.x, u.y - city.y) <= 210
          ) {
            underSiege = true;
            break;
          }
        }
        if (!underSiege) {
          let stationedCount = 0;
          let healedAny = false;
          for (const u of this.units) {
            if (!u.isAlive || u.owner !== city.owner || u.inCombat) continue;
            if (Math.hypot(u.x - city.x, u.y - city.y) <= 76) {
              stationedCount++;
              if (u.hp < u.maxHp) {
                u.heal(u.maxHp * 0.08 * dt);
                healedAny = true;
              }
            }
          }
          if (stationedCount > 0 && city.hp < city.maxHp) {
            city.hp = Math.min(city.maxHp, city.hp + (10 + stationedCount * 4) * dt);
            healedAny = true;
          }
          if (emitRepairSpark && healedAny && city.owner === 'player') {
            this.spawnParticles(city.x, city.y - 14, 2, 'spark', '#7dffb2');
          }
        }
      }

      // 队列出兵：玩家士兵生成于城池广场后默认待命驻守，等待鼠标调动（不主动出击）
      if (city.owner === 'player' && !city.isRuins && city.type !== 'tower_slot') {
        const produced = city.tickQueue(dt, this.units.length < this.maxUnits);
        if (produced) {
          const ang = ((this.nextUnitId * 2.399) % (Math.PI * 2));
          const rad = 18 + (this.nextUnitId % 3) * 8;
          const rawX = city.x + Math.cos(ang) * rad;
          const rawY = city.y + Math.sin(ang) * rad * 0.78;
          const pos = clampPointToRoadNetwork(
            this.template,
            this.level.theme,
            rawX,
            rawY,
            3,
          );
          const spawned = this.spawnUnitDirect(
            produced,
            'player',
            produced.faction === 'militia' ? this.playerFaction : produced.faction,
            pos.x,
            pos.y,
            [city.id],
            1.0,
          );
          if (spawned) {
            spawned.setStandbyAt(pos.x, pos.y);
          }
          this.emitSound('spawn');
        }
      }

      // 敌方主城定时补充守城护卫（保证敌方主城始终有重兵守御）
      if (
        city.type === 'capital' &&
        (city.owner === 'enemy' || city.owner === 'enemy2') &&
        city.hp > 0
      ) {
        let capGuards = 0;
        let hostileClose = false;
        for (const u of this.units) {
          if (!u.isAlive) continue;
          if (u.isGarrison && u.homeCityId === city.id && u.owner === city.owner) {
            capGuards++;
          } else if (
            this.isHostile(city.owner, u.owner) &&
            u.owner !== 'neutral' &&
            Math.hypot(u.x - city.x, u.y - city.y) <= 130
          ) {
            hostileClose = true;
          }
        }
        const capGuardMax =
          this.level.campaign !== 'true' && this.level.index === 1
            ? 2
            : this.level.campaign !== 'true' && this.level.index === 2
              ? 3
              : 4;
        if (capGuards < capGuardMax && !hostileClose) {
          city.garrisonRespawnTimer -= dt;
          if (city.garrisonRespawnTimer <= 0) {
            city.garrisonRespawnTimer = 42;
            const roster =
              city.owner === 'enemy'
                ? this.level.enemyRoster
                : this.getEnemy2Roster();
            this.spawnCapitalDefenders(
              city,
              city.owner,
              this.getVisualFactionForOwner(city.owner),
              roster,
              1,
            );
          }
        } else {
          city.garrisonRespawnTimer = 42;
        }
      }

      // 中立城守军补员 & 三方占领/废墟重建
      if (city.type === 'town' && city.owner === 'neutral') {
        let garrisonAlive = 0;
        let playerNear = false;
        let enemyNear = false;
        let enemy2Near = false;
        let hostileIn120 = false;

        for (const u of this.units) {
          if (!u.isAlive) continue;
          if (u.isGarrison && u.homeCityId === city.id) {
            garrisonAlive++;
          } else {
            const d = Math.hypot(u.x - city.x, u.y - city.y);
            if (d <= 120 && u.owner !== 'neutral') hostileIn120 = true;
            if (d <= CAPTURE_RADIUS) {
              if (u.owner === 'player') playerNear = true;
              else if (u.owner === 'enemy') enemyNear = true;
              else if (u.owner === 'enemy2') enemy2Near = true;
            }
          }
        }

        const townGarrisonMax =
          this.level.campaign !== 'true' && this.level.index === 1
            ? 2
            : this.level.campaign !== 'true' && this.level.index === 2
              ? 3
              : GARRISON_MAX_COUNT;
        if (!city.isRuins && garrisonAlive < townGarrisonMax && !hostileIn120) {
          city.garrisonRespawnTimer -= dt;
          if (city.garrisonRespawnTimer <= 0) {
            city.garrisonRespawnTimer = GARRISON_RESPAWN_INTERVAL;
            this.spawnGarrisonForCity(city, garrisonAlive);
          }
        } else {
          city.garrisonRespawnTimer = GARRISON_RESPAWN_INTERVAL;
        }

        const capturedBy = city.updateCapture(
          dt,
          playerNear,
          enemyNear,
          garrisonAlive,
          this.playerFaction,
          enemyVisual,
          enemy2Near,
          enemy2Visual,
        );
        if (capturedBy === 'player') {
          if (city.landmark) {
            const lm = LANDMARK_INFO[city.landmark];
            this.pushToast(
              `夺取奇观 · ${lm.name}`,
              `${lm.icon} ${lm.desc}！`,
              '战事',
            );
          } else {
            this.pushToast(
              '占领成功',
              `已夺取${city.name ?? '城池'}，可在城镇面板建造设施。`,
              '提示',
            );
          }
          this.emitSound('event');
        } else if (capturedBy === 'enemy' || capturedBy === 'enemy2') {
          const vf = this.getVisualFactionForOwner(capturedBy);
          const fName =
            vf === 'shu'
              ? '蜀军'
              : vf === 'wei'
                ? '魏军'
                : vf === 'wu'
                  ? '吴军'
                  : '黄天军';
          this.pushToast(
            '战报速递',
            `${fName}攻占了${city.name ?? '战略重镇'}！`,
            '战事',
          );
        }
      }

      // 箭塔自动索敌攻击（高地箭塔获得居高临下 +15% 射程与 +12% 伤害）
      if (
        city.type === 'tower_slot' &&
        city.hasTower &&
        city.hp > 0 &&
        city.towerAttackCooldown <= 0
      ) {
        const onHighland = getBiomeAt(this.template, city.x, city.y) === 'highland';
        let nearest: UnitEntity | null = null;
        let bestDist: number = TOWER_STATS.range * (onHighland ? 1.15 : 1.0);
        for (const u of this.units) {
          if (!u.isAlive || !this.isHostile(city.owner, u.owner)) continue;
          const d = Math.hypot(u.x - city.x, u.y - city.y);
          if (d <= bestDist) {
            bestDist = d;
            nearest = u;
          }
        }
        if (nearest) {
          city.towerAttackCooldown = 1 / TOWER_STATS.attackSpeed;
          this.projectiles.push(
            new ProjectileEntity({
              id: this.nextProjId++,
              owner: city.owner,
              x: city.x,
              y: city.y - 24,
              targetX: nearest.x,
              targetY: nearest.y,
              targetUnitId: nearest.id,
              damage: Math.round(TOWER_STATS.atk * (onHighland ? 1.12 : 1.0)),
              attackerCls: 'bow',
              buildingMult: 1.0,
              color: '#f5d061',
              kind: 'arrow',
            }),
          );
          this.emitSound('bow');
        }
      }
    }
  }

  private updateTreasures(): void {
    for (const chest of this.treasures) {
      if (chest.opened) continue;
      if (this.hasLiveGarrison(chest.def.id)) continue;

      let finder: UnitEntity | null = null;
      for (const u of this.units) {
        if (!u.isAlive || u.owner === 'neutral') continue;
        if (Math.hypot(u.x - chest.def.x, u.y - chest.def.y) <= 48) {
          finder = u;
          break;
        }
      }
      if (!finder) continue;

      chest.opened = true;
      chest.openedBy = finder.owner;

      const mult = finder.owner === 'player' ? this.decreeBonuses.treasureRewardMult : 1.0;
      const amt = Math.round(chest.def.amount * mult);
      const rewardName =
        chest.def.rewardType === 'gold'
          ? '金'
          : chest.def.rewardType === 'food'
            ? '粮'
            : '策';

      if (finder.owner === 'player') {
        if (chest.def.rewardType === 'gold') this.playerEco.addGold(amt);
        else if (chest.def.rewardType === 'food') {
          this.playerEco.addFood(amt, this.playerEco.getFoodCap(this.cities, 'player'));
        } else {
          this.playerEco.addStrategy(amt);
        }
        this.pushToast(
          `夺得军饷 · ${chest.def.label}`,
          `我军击溃守卫并缴获 +${amt}${rewardName}！`,
          '战事',
        );
      } else {
        const eco = finder.owner === 'enemy' ? this.enemyEco : this.enemyEco2;
        if (chest.def.rewardType === 'gold') eco.addGold(amt);
        else if (chest.def.rewardType === 'food') {
          eco.addFood(amt, eco.getFoodCap(this.cities, finder.owner));
        } else {
          eco.addStrategy(amt);
        }
      }

      this.addFloatingText(
        chest.def.x,
        chest.def.y - 24,
        `+${amt}${rewardName}`,
        chest.def.rewardType === 'gold'
          ? '#ffe45e'
          : chest.def.rewardType === 'food'
            ? '#8eff9c'
            : '#c69bff',
        1.25,
      );
      this.addVfx({
        kind: 'inspire',
        x: chest.def.x,
        y: chest.def.y,
        radius: 62,
        color: '#ffd966',
        duration: 0.65,
      });
      this.spawnParticles(chest.def.x, chest.def.y - 8, 12, 'spark', '#ffe26a');
      this.emitSound('event');
      this.notifyUI();
    }
  }

  private updateZones(dt: number): void {
    for (let i = this.activeZones.length - 1; i >= 0; i--) {
      const z = this.activeZones[i];
      z.remaining -= dt;
      z.tickTimer -= dt;
      if (z.tickTimer <= 0) {
        z.tickTimer += z.tickInterval;
        for (const u of this.units) {
          if (!u.isAlive || !this.isHostile(z.owner, u.owner)) continue;
          if (Math.hypot(u.x - z.x, u.y - z.y) <= z.radius) {
            u.applyDamage(z.damagePerTick);
            if (z.freezeDuration) {
              u.applyStun(z.freezeDuration);
            }
          }
        }
        if (z.buildingDamagePerTick) {
          for (const c of this.cities) {
            if (c.owner === 'neutral' || !c.isOperational || !this.isHostile(z.owner, c.owner)) {
              continue;
            }
            if (Math.hypot(c.x - z.x, c.y - z.y) <= z.radius + 35) {
              c.takeDamage(z.buildingDamagePerTick);
            }
          }
        }
        if (z.kind === 'zhuge_lightning') {
          this.addVfx({
            kind: 'lightning',
            x: z.x + (Math.random() * 60 - 30),
            y: z.y + (Math.random() * 40 - 20),
            radius: z.radius * 0.5,
            color: '#7cd4ff',
            duration: 0.35,
          });
        }
      }
      if (z.remaining <= 0) {
        this.activeZones.splice(i, 1);
      }
    }
  }

  private updateUnits(dt: number): void {
    const fogActive = this.events.fogRemaining > 0;
    const plagueActive = this.events.plagueRemaining > 0;
    const hasZhuge = this.hasAliveHero('zhuge_liang');
    const playerLm = this.getLandmarkBuffs('player');
    const enemyLm = this.getLandmarkBuffs('enemy');
    const enemy2Lm = this.getLandmarkBuffs('enemy2');
    const playerMoveMult =
      (this.events.weiWhipRemaining > 0 ? 1.3 : 1.0) *
      playerLm.moveMult *
      this.decreeBonuses.unitMoveMult;
    const playerAtkSpeedMult =
      (this.events.inspireRemaining > 0 ? 1.2 : 1.0) *
      (this.events.drumsRemaining > 0 ? 1.2 : 1.0) *
      (this.events.weiWhipRemaining > 0 ? 1.2 : 1.0);
    const playerAtkMult =
      (this.events.inspireRemaining > 0 ? 1.2 : 1.0) *
      playerLm.atkMult *
      this.decreeBonuses.unitAtkMult;
    const shuRegen = this.playerFaction === 'shu';

    // 三方互相敌对分桶（player / enemy / enemy2 / neutral 彼此皆敌）
    const playerUnits: UnitEntity[] = [];
    const enemyUnits: UnitEntity[] = [];
    const enemy2Units: UnitEntity[] = [];
    const neutralUnits: UnitEntity[] = [];
    const playerCities: CityNode[] = [];
    const enemyCities: CityNode[] = [];
    const enemy2Cities: CityNode[] = [];

    for (const u of this.units) {
      if (!u.isAlive) continue;
      if (u.owner === 'player') playerUnits.push(u);
      else if (u.owner === 'enemy') enemyUnits.push(u);
      else if (u.owner === 'enemy2') enemy2Units.push(u);
      else neutralUnits.push(u);
    }
    for (const c of this.cities) {
      if (!c.isOperational) continue;
      if (c.owner === 'player') playerCities.push(c);
      else if (c.owner === 'enemy') enemyCities.push(c);
      else if (c.owner === 'enemy2') enemy2Cities.push(c);
    }

    const hostilesForPlayer = [
      ...(this.isHostile('player', 'enemy') ? enemyUnits : []),
      ...(this.isHostile('player', 'enemy2') ? enemy2Units : []),
      ...neutralUnits,
    ];
    const hostilesForEnemy = [
      ...(this.isHostile('enemy', 'player') ? playerUnits : []),
      ...(this.isHostile('enemy', 'enemy2') ? enemy2Units : []),
      ...neutralUnits,
    ];
    const hostilesForEnemy2 = [
      ...(this.isHostile('enemy2', 'player') ? playerUnits : []),
      ...(this.isHostile('enemy2', 'enemy') ? enemyUnits : []),
      ...neutralUnits,
    ];
    const hostilesForNeutral = [...playerUnits, ...enemyUnits, ...enemy2Units];
    const hostileCitiesForPlayer = [
      ...(this.isHostile('player', 'enemy') ? enemyCities : []),
      ...(this.isHostile('player', 'enemy2') ? enemy2Cities : []),
    ];
    const hostileCitiesForEnemy = [
      ...(this.isHostile('enemy', 'player') ? playerCities : []),
      ...(this.isHostile('enemy', 'enemy2') ? enemy2Cities : []),
    ];
    const hostileCitiesForEnemy2 = [
      ...(this.isHostile('enemy2', 'player') ? playerCities : []),
      ...(this.isHostile('enemy2', 'enemy') ? enemyCities : []),
    ];

    for (const u of this.units) {
      if (!u.isAlive) continue;
      u.isMovingNow = false;
      if (u.wakeAlertTimer > 0) {
        u.wakeAlertTimer = Math.max(0, u.wakeAlertTimer - dt);
      }

      // 路旁军饷宝箱「ZZZ 酣睡山贼巨汉」：未受击且 96px 内无敌军时保持酣睡，一旦靠近立即惊醒！
      if (u.isSleeping) {
        let disturbed = u.hp < u.maxHp;
        if (!disturbed) {
          for (const other of hostilesForNeutral) {
            if (Math.hypot(other.x - u.x, other.y - u.y) <= 96) {
              disturbed = true;
              break;
            }
          }
        }
        if (!disturbed) {
          continue;
        }
        u.isSleeping = false;
        u.wakeAlertTimer = 1.15;
      }

      const isPlayer = u.owner === 'player';
      const hasShuRegen =
        (isPlayer && shuRegen) ||
        (u.owner !== 'neutral' && u.visualFaction === 'shu');
      u.tickStatus(dt, hasShuRegen, plagueActive);
      if (!u.isAlive) continue;

      const unitBiome = getBiomeAt(this.template, u.x, u.y);
      const isWuWaterMaster =
        unitBiome === 'lake' && (u.visualFaction === 'wu' || u.def.faction === 'wu');
      const ownerLm =
        isPlayer ? playerLm : u.owner === 'enemy' ? enemyLm : u.owner === 'enemy2' ? enemy2Lm : null;
      const unitMoveMult =
        (isPlayer ? playerMoveMult : ownerLm ? ownerLm.moveMult : 1.0) *
        (isWuWaterMaster ? 1.15 : 1.0);
      const unitAtkSpeedMult =
        (isPlayer ? playerAtkSpeedMult : 1.0) * (isWuWaterMaster ? 1.15 : 1.0);
      const unitAtkMult =
        (isPlayer ? playerAtkMult : ownerLm ? ownerLm.atkMult : 1.0) *
        (unitBiome === 'highland' && u.isRanged ? 1.12 : 1.0);

      const effRange =
        u.getEffectiveRange(fogActive) *
        (unitBiome === 'highland' && u.isRanged ? 1.1 : 1.0);
      // 手动控制单位拥有大警戒圈；AI/守军近战拥有 78px 城镇广场感知圈，避免跨城池两侧互看不见导致卡死
      const searchRange = u.manualControl
        ? u.isRanged
          ? effRange
          : Math.max(effRange + 46, 112)
        : u.isRanged
          ? effRange
          : Math.max(effRange + 42, 78);
      const citySearchRange = u.manualControl
        ? u.isRanged
          ? effRange + 48
          : Math.max(effRange + 68, 128)
        : effRange + 46;

      const opposingUnits =
        u.owner === 'player'
          ? hostilesForPlayer
          : u.owner === 'enemy'
            ? hostilesForEnemy
            : u.owner === 'enemy2'
              ? hostilesForEnemy2
              : hostilesForNeutral;
      const opposingCities =
        u.owner === 'player'
          ? hostileCitiesForPlayer
          : u.owner === 'enemy'
            ? hostileCitiesForEnemy
            : u.owner === 'enemy2'
              ? hostileCitiesForEnemy2
              : [];

      // 每 0.2s 重新索敌
      if (u.retargetTimer <= 0) {
        u.retargetTimer = 0.2;
        u.targetUnitId = null;
        u.targetCityId = null;

        let bestUnit: UnitEntity | null = null;
        let bestDist = searchRange;
        for (const other of opposingUnits) {
          if (!other.isAlive) continue;
          const d = Math.hypot(other.x - u.x, other.y - u.y);
          if (d <= bestDist) {
            // 待命驻守的玩家近战单位仅在警戒拴绳内（≤145px）迎击，绝不追击越半张图
            if (
              u.manualControl &&
              u.orderMode === 'idle' &&
              !u.isRanged &&
              Math.hypot(other.x - u.guardX, other.y - u.guardY) > 145
            ) {
              continue;
            }
            bestDist = d;
            bestUnit = other;
          }
        }

        if (bestUnit) {
          u.targetUnitId = bestUnit.id;
        } else if (!u.isGarrison && !u.isBoss) {
          let bestCity: CityNode | null = null;
          let bestCityDist = citySearchRange;
          for (const c of opposingCities) {
            const d = Math.hypot(c.x - u.x, c.y - u.y);
            if (d <= bestCityDist) {
              bestCityDist = d;
              bestCity = c;
            }
          }
          if (bestCity) {
            u.targetCityId = bestCity.id;
          }
        }
      }

      if (u.stunRemaining > 0) continue;

      const targetUnit =
        u.targetUnitId !== null ? this.findUnitById(u.targetUnitId) : null;
      const targetCity =
        u.targetCityId !== null ? this.getCity(u.targetCityId) ?? null : null;

      // 守城士兵/守城将领/宝箱守卫严格驻守在锚点附近（≤ 44px），绝不离路窜入草坪
      if (u.isGarrison && u.homeCityId) {
        const homeCity = this.getCity(u.homeCityId);
        const homeChest = !homeCity
          ? this.treasures.find((t) => t.def.id === u.homeCityId)?.def
          : undefined;
        const home = homeCity ?? homeChest;
        if (home) {
          const distHome = Math.hypot(u.x - home.x, u.y - home.y);
          if (distHome > 44 && !targetUnit) {
            this.moveTowards(u, home.x, home.y, u.getEffectiveSpeed(unitMoveMult), dt);
            continue;
          }
          if (
            targetUnit &&
            Math.hypot(targetUnit.x - home.x, targetUnit.y - home.y) > (u.isRanged ? effRange + 40 : 76)
          ) {
            u.targetUnitId = null;
            if (distHome > 30) {
              this.moveTowards(u, home.x, home.y, u.getEffectiveSpeed(unitMoveMult), dt);
            }
            continue;
          }
        }
      }

      // ===== 玩家手动指挥单位独立控制循环（待命不主动出击 / 鼠标调动至路间点或城池 / 警戒内自动开火迎敌） =====
      if (u.manualControl) {
        const speed = u.getEffectiveSpeed(unitMoveMult);

        if (targetUnit && targetUnit.isAlive && u.fearRemaining <= 0) {
          const d = Math.hypot(targetUnit.x - u.x, targetUnit.y - u.y);
          if (d <= effRange) {
            u.facing = targetUnit.x >= u.x ? 1 : -1;
            u.inCombat = true;
            if (u.attackCooldown <= 0) {
              this.performUnitAttack(
                u,
                targetUnit,
                null,
                unitAtkMult,
                unitAtkSpeedMult,
                hasZhuge,
                playerCities,
              );
            }
            continue;
          }
          // 近战在警戒范围内沿路网/空旷区主动贴近交战（远程只在射程内射击，绝不离路追人）
          if (
            !u.isRanged &&
            d <= searchRange + 20 &&
            (u.orderMode === 'move' ||
              Math.hypot(targetUnit.x - u.guardX, targetUnit.y - u.guardY) <= 145) &&
            isPointOnRoadNetwork(this.template, this.level.theme, targetUnit.x, targetUnit.y, 12)
          ) {
            this.moveTowards(u, targetUnit.x, targetUnit.y, speed, dt);
            continue;
          }
        }

        if (targetCity && targetCity.isOperational && u.fearRemaining <= 0) {
          const d = Math.hypot(targetCity.x - u.x, targetCity.y - u.y);
          if (d <= effRange + 46) {
            u.facing = targetCity.x >= u.x ? 1 : -1;
            u.inCombat = true;
            if (u.attackCooldown <= 0) {
              this.performUnitAttack(
                u,
                null,
                targetCity,
                unitAtkMult,
                unitAtkSpeedMult,
                hasZhuge,
                playerCities,
              );
            }
            continue;
          }
          if (!u.isRanged && d <= citySearchRange) {
            this.moveTowards(u, targetCity.x, targetCity.y, speed, dt);
            continue;
          }
        }

        u.inCombat = false;
        u.firstHitUsed = false;

        if (u.orderMode === 'move') {
          this.advanceManualOrder(u, dt, unitMoveMult);
        } else {
          // 待命驻守：若先前迎敌走出驻守位，战毕平稳返回原驻守点站定
          const distGuard = Math.hypot(u.guardX - u.x, u.guardY - u.y);
          if (distGuard > 22 && speed > 0) {
            this.moveTowards(u, u.guardX, u.guardY, speed, dt);
          }
        }
        continue;
      }

      if (targetUnit && targetUnit.isAlive && u.fearRemaining <= 0) {
        const d = Math.hypot(targetUnit.x - u.x, targetUnit.y - u.y);
        if (d <= effRange) {
          u.facing = targetUnit.x >= u.x ? 1 : -1;
          u.inCombat = true;
          if (u.attackCooldown <= 0) {
            this.performUnitAttack(
              u,
              targetUnit,
              null,
              unitAtkMult,
              unitAtkSpeedMult,
              hasZhuge,
              playerCities,
            );
          }
          continue;
        }
        // 严格路网约束：远程单位不离路追击，近战仅当目标同在路面/空旷区/广场内且在广场感知距离内主动迎击
        if (
          !u.isRanged &&
          d <= Math.max(effRange + 42, 78) &&
          isPointOnRoadNetwork(
            this.template,
            this.level.theme,
            targetUnit.x,
            targetUnit.y,
            10,
          )
        ) {
          this.moveTowards(
            u,
            targetUnit.x,
            targetUnit.y,
            u.getEffectiveSpeed(unitMoveMult),
            dt,
          );
          continue;
        }
        u.inCombat = false;
        if (!u.isGarrison && !u.isBoss) {
          this.advanceAlongPath(u, dt, unitMoveMult);
        }
        continue;
      }

      if (targetCity && targetCity.isOperational && u.fearRemaining <= 0) {
        const d = Math.hypot(targetCity.x - u.x, targetCity.y - u.y);
        if (d <= effRange + 46) {
          u.facing = targetCity.x >= u.x ? 1 : -1;
          u.inCombat = true;
          if (u.attackCooldown <= 0) {
            this.performUnitAttack(
              u,
              null,
              targetCity,
              unitAtkMult,
              unitAtkSpeedMult,
              hasZhuge,
              playerCities,
            );
          }
          continue;
        }
        u.inCombat = false;
        if (!u.isGarrison && !u.isBoss) {
          this.advanceAlongPath(u, dt, unitMoveMult);
        }
        continue;
      }

      u.inCombat = false;
      u.firstHitUsed = false;

      if (u.isGarrison || u.isBoss) continue;

      this.advanceAlongPath(u, dt, unitMoveMult);
    }
  }

  private hasLiveGarrison(cityId: string): boolean {
    for (const g of this.units) {
      if (g.isAlive && g.isGarrison && g.homeCityId === cityId) {
        return true;
      }
    }
    return false;
  }

  private advanceManualOrder(
    u: UnitEntity,
    dt: number,
    moveMult: number,
  ): void {
    const speed = u.getEffectiveSpeed(moveMult);
    if (speed <= 0) return;

    // 仅当中立城守军已清零（或为废墟）时在 44px 内停步占领；若仍有守军则继续深入城池清剿！
    if (u.commandTargetCityId) {
      const destCity = this.getCity(u.commandTargetCityId);
      if (
        destCity &&
        destCity.type === 'town' &&
        destCity.owner === 'neutral' &&
        (destCity.isRuins || !this.hasLiveGarrison(destCity.id)) &&
        Math.hypot(destCity.x - u.x, destCity.y - u.y) <= 44
      ) {
        u.orderMode = 'idle';
        u.guardX = u.x;
        u.guardY = u.y;
        u.waypoints = [];
        u.waypointIndex = 0;
        return;
      }
    }

    while (u.waypointIndex < u.waypoints.length) {
      const wp = u.waypoints[u.waypointIndex];
      const dist = Math.hypot(wp.x - u.x, wp.y - u.y);
      if (dist <= 11) {
        u.waypointIndex++;
      } else {
        this.moveTowards(u, wp.x, wp.y, speed, dt);
        if (!u.isMovingNow && u.waypointIndex < u.waypoints.length - 1) {
          u.waypointIndex++;
          continue;
        }
        return;
      }
    }

    // 全部路点抵达后切回原地警戒待命状态
    u.orderMode = 'idle';
    u.guardX = u.x;
    u.guardY = u.y;
    u.waypoints = [];
    u.waypointIndex = 0;
  }

  private advanceAlongPath(
    u: UnitEntity,
    dt: number,
    moveMult: number,
  ): void {
    const speed = u.getEffectiveSpeed(moveMult);
    if (speed <= 0) return;

    // 仅当中立城/废墟已无守军时停步占领（44px 内）；若仍有中立守军，继续冲入城心清剿绝不原地卡死！
    for (const nid of u.path) {
      const node = this.getCity(nid);
      if (
        node &&
        node.type === 'town' &&
        node.owner === 'neutral' &&
        (node.isRuins || !this.hasLiveGarrison(node.id)) &&
        Math.hypot(node.x - u.x, node.y - u.y) <= 44
      ) {
        return;
      }
    }

    // 优先沿迂回曲道采样路点平滑行进
    while (u.waypoints.length > 0 && u.waypointIndex < u.waypoints.length) {
      const wp = u.waypoints[u.waypointIndex];
      const dist = Math.hypot(wp.x - u.x, wp.y - u.y);
      if (dist <= 14) {
        u.waypointIndex++;
      } else {
        this.moveTowards(u, wp.x, wp.y, speed, dt);
        if (!u.isMovingNow && u.waypointIndex < u.waypoints.length - 1) {
          u.waypointIndex++;
          continue;
        }
        return;
      }
    }

    // 到达整条曲线终点后，若目标城已归本方所有或已陷落，则自动续推尚存的敌对主城
    const endNode = this.getCity(u.targetNodeId);
    if (endNode) {
      if (endNode.type === 'town' && endNode.owner === 'neutral') {
        if (Math.hypot(endNode.x - u.x, endNode.y - u.y) > 26) {
          this.moveTowards(u, endNode.x, endNode.y, speed, dt);
        }
        return;
      }
      const nextEnemyCap = this.getStandingHostileCapitalId(u.owner);
      if (
        (endNode.owner === u.owner || endNode.hp <= 0) &&
        endNode.id !== nextEnemyCap
      ) {
        const nextPath = this.getShortestPath(endNode.id, nextEnemyCap);
        this.assignCurvedPath(u, nextPath);
      }
    }
  }

  private moveTowards(
    u: UnitEntity,
    tx: number,
    ty: number,
    speed: number,
    dt: number,
  ): void {
    const dx = tx - u.x;
    const dy = ty - u.y;
    const dist = Math.hypot(dx, dy);
    if (dist < 1e-3) return;
    const step = Math.min(dist, speed * dt);
    const nx = u.x + (dx / dist) * step;
    const ny = u.y + (dy / dist) * step;
    // 强制全兵种严格贴合非等宽道路路面、局部空旷战区与城池广场（绝不踏上路外草坪）
    const prevX = u.x;
    const prevY = u.y;
    const clamped = clampPointToRoadNetwork(
      this.template,
      this.level.theme,
      nx,
      ny,
    );
    const moved = Math.hypot(clamped.x - prevX, clamped.y - prevY);
    u.x = clamped.x;
    u.y = clamped.y;
    u.isMovingNow = moved > 0.04;
    if (u.isMovingNow) {
      u.travelDist += moved;
    }
    const actualDx = clamped.x - prevX;
    if (Math.abs(actualDx) > 0.12) {
      u.facing = actualDx > 0 ? 1 : -1;
    } else if (Math.abs(dx) > 0.5) {
      u.facing = dx > 0 ? 1 : -1;
    }

    // 骑兵奔驰扬起轻量马蹄尘土（受粒子上限保护，不影响 200 单位帧耗时）
    if (
      (u.def.cls === 'cav' || u.def.id === 'wei_unique') &&
      this.particles.length < 150 &&
      Math.random() < dt * 7.5
    ) {
      this.particles.push({
        x: u.x - u.facing * 12 + (Math.random() - 0.5) * 6,
        y: u.y + 2 + (Math.random() - 0.5) * 4,
        vx: -u.facing * (12 + Math.random() * 14),
        vy: -8 - Math.random() * 10,
        size: 3 + Math.random() * 2.5,
        color: this.level.theme === 'ruins' ? '#7b6885' : '#dfd0ad',
        elapsed: 0,
        duration: 0.34,
        gravity: -4,
        kind: 'smoke',
      });
    }
  }

  private getExtraArmorForUnit(
    u: UnitEntity,
    hasZhuge: boolean,
    playerCities: CityNode[],
  ): number {
    if (u.owner !== 'player') return 0;
    let extra = this.decreeBonuses.extraArmor;
    if (hasZhuge) {
      for (const c of playerCities) {
        if (Math.hypot(u.x - c.x, u.y - c.y) <= 200) {
          extra += 10;
          break;
        }
      }
    }
    return extra;
  }

  /** 判断远程单位是否已被敌方近战兵种贴脸（≤ 44px），触发原版精髓「近身压制」惩罚 */
  private isRangedThreatenedInMelee(u: UnitEntity): boolean {
    if (!u.isRanged) return false;
    for (const other of this.units) {
      if (!other.isAlive || other.owner === u.owner || other.isRanged) continue;
      if (Math.hypot(other.x - u.x, other.y - u.y) <= 44) {
        return true;
      }
    }
    return false;
  }

  private performUnitAttack(
    attacker: UnitEntity,
    targetUnit: UnitEntity | null,
    targetCity: CityNode | null,
    globalAtkMult: number,
    globalAtkSpeedMult: number,
    hasZhuge: boolean,
    playerCities: CityNode[],
  ): void {
    const effAtkSpeed = attacker.getEffectiveAttackSpeed(globalAtkSpeedMult);
    attacker.attackCooldown = 1 / effAtkSpeed;

    const strike = attacker.consumeStrikeInfo();
    let dmgMult = globalAtkMult * strike.mult;
    if (attacker.owner === 'player') {
      if (attacker.def.cls === 'siege') dmgMult *= this.events.siegeAtkMult;
      if (attacker.isHero) dmgMult *= this.events.heroAtkMult;
      if (attacker.def.cls === 'cav' || attacker.def.id === 'wei_unique') {
        dmgMult *= this.decreeBonuses.cavalryAtkMult;
      }
      if (attacker.isRanged) {
        dmgMult *= this.decreeBonuses.rangedFireAtkMult;
      }
    }

    // 远程被敌方近战贴脸惩罚（输出 -35%）：逼迫玩家用盾枪保护弓谋！
    if (attacker.isRanged && this.isRangedThreatenedInMelee(attacker)) {
      dmgMult *= 0.65;
    }

    // 近战切入敌方远程脆皮增伤（+25%）：还原骑兵/步兵切后割草体验！
    const meleePressBonus = Boolean(
      !attacker.isRanged && targetUnit && targetUnit.isRanged,
    );
    if (meleePressBonus) {
      dmgMult *= 1.25;
    }

    // 武将专属被动增伤
    if (targetUnit) {
      if (
        attacker.heroId === 'guan_yu' &&
        (targetUnit.isHero || targetUnit.def.cls === 'unique')
      ) {
        dmgMult *= 1.3;
      }
      if (
        attacker.heroId === 'zhang_liao' &&
        (targetUnit.def.cls === 'bow' || targetUnit.def.cls === 'mage')
      ) {
        dmgMult *= 1.2;
      }
    }

    const triggerFifthAoe = attacker.onAttackPerformed();
    const rolledAtk =
      attacker.isHero || attacker.isBoss ? attacker.atk : attacker.rollDamage();

    if (attacker.isRanged) {
      const tx = targetUnit ? targetUnit.x : targetCity!.x;
      const ty = targetUnit ? targetUnit.y : targetCity!.y;
      const isPoisonArrow = attacker.def.special === 'poison_arrow_6_2s';
      const isFire =
        attacker.def.id === 'wu_mage' ||
        attacker.def.id === 'wu_siege' ||
        attacker.heroId === 'zhou_yu';
      const fireBoost =
        attacker.owner === 'player' &&
        (isFire || isPoisonArrow) &&
        this.hasAliveHero('zhou_yu')
          ? 1.25
          : 1.0;

      const slowPct =
        attacker.def.special === 'slow_20pct_2s'
          ? 0.2
          : attacker.def.special === 'slow_25pct_2s'
            ? 0.25
            : 0;
      const burnDps =
        attacker.def.special === 'burn_4_per_sec_3s'
          ? 6 * fireBoost
          : isPoisonArrow
            ? 6 * fireBoost
            : 0;
      const burnDuration =
        attacker.def.special === 'burn_4_per_sec_3s'
          ? 3.0
          : isPoisonArrow
            ? 2.0
            : 0;

      this.projectiles.push(
        new ProjectileEntity({
          id: this.nextProjId++,
          owner: attacker.owner,
          x: attacker.x,
          y: attacker.y - 12,
          targetX: tx,
          targetY: ty,
          targetUnitId: targetUnit?.id ?? null,
          targetCityId: targetCity?.id ?? null,
          damage: rolledAtk,
          attackerCls: attacker.def.cls,
          buildingMult: attacker.buildingMult,
          damageMult: dmgMult * fireBoost,
          sourceUnitId: attacker.id,
          sourceHeroId: attacker.heroId,
          aoeRadius: attacker.def.aoeRadius ?? 0,
          slowPct,
          slowDuration: slowPct > 0 ? 2.0 : 0,
          burnDps,
          burnDuration,
          isFire,
          color:
            attacker.def.cls === 'siege'
              ? isFire
                ? '#ff7830'
                : '#7c6f64'
              : isFire
                ? '#ff6b22'
                : isPoisonArrow
                  ? '#9cf558'
                  : attacker.def.cls === 'mage'
                    ? '#7cb8ff'
                    : '#f2d98c',
          kind:
            attacker.def.cls === 'siege'
              ? 'boulder'
              : isFire
                ? 'fireball'
                : attacker.def.cls === 'mage'
                  ? 'orb'
                  : 'arrow',
        }),
      );
      this.emitSound('bow');
      return;
    }

    // 近战立即结算（带铁骑冲锋、长枪迎击、刀光/枪芒、受击击退微颤与老兵金星晋升）
    if (targetUnit) {
      const counter = getCounterMultiplier(attacker.def.cls, targetUnit.def.cls);
      const targetArmor = targetUnit.getEffectiveArmor(
        this.getExtraArmorForUnit(targetUnit, hasZhuge, playerCities),
      );
      const dmg = calculateDamage(rolledAtk, counter, 1.0, targetArmor, dmgMult);
      const dx = targetUnit.x - attacker.x;
      const dy = targetUnit.y - attacker.y;
      const dLen = Math.max(1, Math.hypot(dx, dy));
      targetUnit.applyDamage(dmg, dx / dLen, dy / dLen);
      attacker.recordCombatDamage(dmg);

      const isSpear =
        attacker.def.cls === 'spear' ||
        attacker.def.cls === 'cav' ||
        attacker.def.id === 'wei_unique' ||
        attacker.heroId === 'zhang_fei' ||
        attacker.heroId === 'sun_ce';
      this.addVfx({
        kind: isSpear ? 'spear_thrust' : 'melee_arc',
        x: (attacker.x + targetUnit.x) * 0.5,
        y: (attacker.y + targetUnit.y) * 0.5 - 12,
        radius:
          strike.kind === 'charge'
            ? 30
            : strike.kind === 'brace'
              ? 25
              : attacker.isHero
                ? 30
                : 20,
        angle: Math.atan2(dy, dx),
        color:
          strike.kind === 'charge'
            ? '#ffd644'
            : strike.kind === 'brace'
              ? '#9ef5ff'
              : counter > 1.05 || attacker.isHero
                ? '#ffe37a'
                : '#ffffff',
        duration: strike.kind !== 'normal' ? 0.24 : 0.18,
      });
      this.spawnParticles(
        targetUnit.x,
        targetUnit.y - 12,
        strike.kind === 'charge' ? 8 : counter > 1.05 || attacker.isHero ? 6 : 3,
        'spark',
        strike.kind === 'charge'
          ? '#ffd13b'
          : counter > 1.05
            ? '#ffd652'
            : '#fff3cc',
      );
      if (
        strike.kind !== 'normal' ||
        meleePressBonus ||
        counter > 1.05 ||
        dmg >= 28 ||
        attacker.isHero
      ) {
        const tag =
          strike.kind === 'charge'
            ? `冲锋 -${dmg}`
            : strike.kind === 'brace'
              ? `迎击 -${dmg}`
              : meleePressBonus
                ? `近身压制 -${dmg}`
                : counter > 1.05
                  ? `克制 -${dmg}`
                  : `-${dmg}`;
        this.addFloatingText(
          targetUnit.x,
          targetUnit.y - 28,
          tag,
          strike.kind === 'charge'
            ? '#ffcf3d'
            : strike.kind === 'brace'
              ? '#9ef5ff'
              : meleePressBonus
                ? '#ff9d47'
                : counter > 1.05
                  ? '#ffdf4d'
                  : attacker.owner === 'player'
                    ? '#ffffff'
                    : '#ff8c8c',
          strike.kind === 'charge'
            ? 1.24
            : strike.kind === 'brace' || meleePressBonus || counter > 1.05 || attacker.isHero
              ? 1.16
              : 0.92,
        );
      }

      if (!targetUnit.isAlive) {
        attacker.onKill();
      }
      if (triggerFifthAoe) {
        const shockDmg = Math.round(
          32 * (attacker.armoryTier === 3 ? 1.35 : attacker.armoryTier === 2 ? 1.18 : 1.0),
        );
        for (const other of this.units) {
          if (!other.isAlive || !this.isHostile(attacker.owner, other.owner)) continue;
          if (Math.hypot(other.x - targetUnit.x, other.y - targetUnit.y) <= 60) {
            other.applyDamage(shockDmg);
            attacker.recordCombatDamage(shockDmg);
            if (!other.isAlive) attacker.onKill();
          }
        }
        this.addVfx({
          kind: 'impact',
          x: targetUnit.x,
          y: targetUnit.y,
          radius: 60,
          color: '#73e89c',
          duration: 0.3,
        });
      }
      this.announceVeteranIfPromoted(attacker);
      this.emitSound('melee');
    } else if (targetCity) {
      const dmg = calculateDamage(
        rolledAtk,
        1.0,
        attacker.buildingMult,
        targetCity.armor,
        dmgMult,
      );
      const destroyed = targetCity.takeDamage(dmg);
      this.spawnParticles(targetCity.x, targetCity.y - 8, 4, 'debris', '#d4b888');
      this.addFloatingText(targetCity.x, targetCity.y - 34, `-${dmg}`, '#ffd280', 0.95);
      if (destroyed) {
        this.triggerShake(7.0);
        this.spawnParticles(targetCity.x, targetCity.y, 16, 'smoke', '#e6dac4');
      }
      this.emitSound('melee');
    }
  }

  private updateProjectiles(dt: number): void {
    const hasZhuge = this.hasAliveHero('zhuge_liang');
    const playerCities = this.cities.filter(
      (c) => c.owner === 'player' && c.isOperational,
    );

    for (let i = this.projectiles.length - 1; i >= 0; i--) {
      const p = this.projectiles[i];
      const tracked =
        p.targetUnitId !== null ? this.findUnitById(p.targetUnitId) : null;
      const impacted = p.update(
        dt,
        tracked && tracked.isAlive ? tracked.x : undefined,
        tracked && tracked.isAlive ? tracked.y : undefined,
      );
      if (!impacted) continue;

      if (p.aoeRadius > 0) {
        for (const u of this.units) {
          if (!u.isAlive || !this.isHostile(p.owner, u.owner)) continue;
          if (Math.hypot(u.x - p.x, u.y - p.y) <= p.aoeRadius) {
            const counter = getCounterMultiplier(p.attackerCls, u.def.cls);
            const armor = u.getEffectiveArmor(
              this.getExtraArmorForUnit(u, hasZhuge, playerCities),
            );
            // 山林密林掩护：林内单位受到远程伤害 -15%
            const forestCover =
              getBiomeAt(this.template, u.x, u.y) === 'forest' ? 0.85 : 1.0;
            const dmg = calculateDamage(
              p.damage,
              counter,
              1.0,
              armor,
              p.damageMult * forestCover,
            );
            u.applyDamage(dmg);
            const srcUnit = p.sourceUnitId ? this.findUnitById(p.sourceUnitId) : null;
            srcUnit?.recordCombatDamage(dmg);
            if (p.slowPct > 0) u.applySlow(p.slowPct, p.slowDuration);
            if (p.burnDps > 0) u.applyBurn(p.burnDps, p.burnDuration);
            if (!u.isAlive && srcUnit) {
              srcUnit.onKill();
            }
            this.announceVeteranIfPromoted(srcUnit);
          }
        }
        if (p.targetCityId) {
          const city = this.getCity(p.targetCityId);
          if (city && city.isOperational && this.isHostile(p.owner, city.owner)) {
            const dmg = calculateDamage(
              p.damage,
              1.0,
              p.buildingMult,
              city.armor,
              p.damageMult,
            );
            city.takeDamage(dmg);
          }
        }
        this.addVfx({
          kind: p.isFire ? 'fire' : 'impact',
          x: p.x,
          y: p.y,
          radius: p.aoeRadius,
          color: p.color,
          duration: 0.3,
        });
      } else if (tracked && tracked.isAlive) {
        const counter = getCounterMultiplier(p.attackerCls, tracked.def.cls);
        const armor = tracked.getEffectiveArmor(
          this.getExtraArmorForUnit(tracked, hasZhuge, playerCities),
        );
        const forestCover =
          getBiomeAt(this.template, tracked.x, tracked.y) === 'forest' ? 0.85 : 1.0;
        const dmg = calculateDamage(
          p.damage,
          counter,
          1.0,
          armor,
          p.damageMult * forestCover,
        );
        tracked.applyDamage(dmg, Math.cos(p.angle), Math.sin(p.angle));
        const srcUnit = p.sourceUnitId ? this.findUnitById(p.sourceUnitId) : null;
        srcUnit?.recordCombatDamage(dmg);
        this.spawnParticles(tracked.x, tracked.y - 10, 3, 'spark', p.color);
        if (counter > 1.05 || dmg >= 22) {
          this.addFloatingText(
            tracked.x,
            tracked.y - 26,
            counter > 1.05 ? `克制 -${dmg}` : `-${dmg}`,
            counter > 1.05 ? '#ffdf4d' : '#fff4d4',
            counter > 1.05 ? 1.12 : 0.9,
          );
        }
        if (p.slowPct > 0) tracked.applySlow(p.slowPct, p.slowDuration);
        if (p.burnDps > 0) tracked.applyBurn(p.burnDps, p.burnDuration);
        if (!tracked.isAlive && srcUnit) {
          srcUnit.onKill();
        }
        this.announceVeteranIfPromoted(srcUnit);
      } else if (p.targetCityId) {
        const city = this.getCity(p.targetCityId);
        if (city && city.isOperational) {
          const dmg = calculateDamage(
            p.damage,
            1.0,
            p.buildingMult,
            city.armor,
            p.damageMult,
          );
          const destroyed = city.takeDamage(dmg);
          this.spawnParticles(p.x, p.y, p.kind === 'boulder' ? 8 : 3, 'debris', '#d9be92');
          if (p.kind === 'boulder') {
            this.triggerShake(3.2);
            this.addFloatingText(city.x, city.y - 40, `重击 -${dmg}`, '#ffb84d', 1.18);
            this.addVfx({
              kind: 'impact',
              x: p.x,
              y: p.y,
              radius: 36,
              color: '#e5c694',
              duration: 0.28,
            });
            this.emitSound('explosion');
          }
          if (destroyed) {
            this.triggerShake(7.5);
            this.spawnParticles(city.x, city.y, 16, 'smoke', '#e6dac4');
          }
        }
      }

      this.projectiles.splice(i, 1);
    }
  }

  private findUnitById(id: number): UnitEntity | null {
    for (const u of this.units) {
      if (u.id === id) return u;
    }
    return null;
  }

  private checkBattleOutcome(): void {
    const capA = this.getCity('cap_a');
    const capB = this.getCity('cap_b');
    const capC = this.getCity('cap_c');
    if (!capA || !capB) return;

    const hasHostileCapC = Boolean(
      capC && capC.type === 'capital' && this.isHostile('player', 'enemy2'),
    );
    const capBDown = capB.hp <= 0;
    const capCDown = !hasHostileCapC || (capC ? capC.hp <= 0 : true);

    if (capBDown && !capCDown && !this.capBFellAnnounced) {
      this.capBFellAnnounced = true;
      const fac = FACTIONS[this.level.enemyFaction];
      this.pushToast(`${fac.name}国主城陷落！`, `尚余另一敌国主城，乘胜一统天下！`, '战事');
      this.emitSound('victory');
    }
    if (hasHostileCapC && capCDown && !capBDown && !this.capCFellAnnounced) {
      this.capCFellAnnounced = true;
      const f2 = this.getEnemy2Faction();
      const facName = f2 ? FACTIONS[f2].name : '敌';
      this.pushToast(`${facName}国主城陷落！`, `尚余另一敌国主城，一鼓作气全歼敌酋！`, '战事');
      this.emitSound('victory');
    }

    if (capBDown && capCDown) {
      const hpRatio = capA.hp / capA.maxHp;
      let stars = 1;
      if (this.elapsed <= this.level.parTime) stars++;
      if (hpRatio >= 0.8) stars++;

      const prevTrue = this.save.trueEndingUnlocked;
      const prevHeroes = new Set(
        this.level.campaign === 'true'
          ? []
          : (this.save.unlockedHeroes[this.level.campaign] ?? []),
      );
      const prevUnits = new Set(
        this.level.campaign === 'true'
          ? []
          : (this.save.unlockedUnits[this.level.campaign] ?? []),
      );

      this.save = recordLevelVictory(this.save, this.level, stars, LEVELS);
      this.persistSave();

      const newlyUnlockedHero =
        this.level.unlockHero && !prevHeroes.has(this.level.unlockHero)
          ? this.level.unlockHero
          : undefined;
      const newlyUnlockedUnits = (this.level.unlockUnits ?? []).filter(
        (u) => !prevUnits.has(u),
      );
      const campaignCompleted =
        this.level.campaign === 'true' || this.level.index === 5
          ? this.level.campaign
          : undefined;

      this.lastResult = {
        victory: true,
        levelId: this.level.id,
        elapsed: this.elapsed,
        parTime: this.level.parTime,
        capitalHpRatio: hpRatio,
        stars,
        newlyUnlockedHero,
        newlyUnlockedUnits,
        campaignCompleted,
        trueEndingJustUnlocked: !prevTrue && this.save.trueEndingUnlocked,
      };
      this.screen = 'result';
      this.targeting = null;
      this.emitSound('victory');
      this.notifyUI();
    } else if (capA.hp <= 0) {
      this.lastResult = {
        victory: false,
        levelId: this.level.id,
        elapsed: this.elapsed,
        parTime: this.level.parTime,
        capitalHpRatio: 0,
        stars: 0,
        newlyUnlockedUnits: [],
        trueEndingJustUnlocked: false,
      };
      this.screen = 'result';
      this.targeting = null;
      this.notifyUI();
    }
  }

  public isLevelAvailable(levelId: string): boolean {
    const lv = LEVEL_MAP[levelId];
    if (!lv) return false;
    return isLevelUnlocked(this.save, lv, LEVELS);
  }
}
