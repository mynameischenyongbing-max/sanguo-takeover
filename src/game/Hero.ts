import type { HeroDef, Owner, UnitDef, VisualFaction } from '../types';
import { HERO_RESPAWN_COOLDOWN, HERO_RESPAWN_COST } from '../data/heroes';
import { UNIT_MAP } from '../data/units';
import { UnitEntity } from './Unit';
import { clampPointToRoadNetwork } from './RoadGeometry';
import type { Game } from './Game';

export interface HeroSlot {
  def: HeroDef;
  owner: Owner;
  homeCapitalId: 'cap_a' | 'cap_b' | 'cap_c';
  unit: UnitEntity | null;
  activeCooldown: number;
  respawnRemaining: number;
  alive: boolean;
  /** 是否已由玩家派遣出阵（开局默认 false，待玩家主动派遣） */
  deployed: boolean;
}

export function heroDefToUnitDef(def: HeroDef): UnitDef {
  return {
    id: `hero_${def.id}`,
    name: def.name,
    faction: def.faction,
    cls: 'hero',
    costGold: 0,
    costFood: 0,
    pop: 0,
    hp: def.hp,
    atk: def.atk,
    attackSpeed: def.attackSpeed,
    range: def.range,
    speed: def.id === 'gan_ning' ? Math.round(def.speed * 1.2) : def.speed,
    armor: def.armor,
    buildingMult: def.buildingMult,
    buildSeconds: 0,
  };
}

export function createHeroUnit(
  id: number,
  def: HeroDef,
  owner: Owner,
  visualFaction: VisualFaction,
  x: number,
  y: number,
  path: string[],
  isBoss = false,
): UnitEntity {
  const unit = new UnitEntity(
    id,
    heroDefToUnitDef(def),
    owner,
    visualFaction,
    x,
    y,
    path,
    1.0,
  );
  unit.isHero = true;
  unit.heroId = def.id;
  unit.isBoss = isBoss;
  if (def.id === 'gan_ning') {
    unit.isImmuneSlow = true;
  }
  return unit;
}

export function tickHeroSlots(slots: HeroSlot[], dt: number): void {
  for (const slot of slots) {
    if (slot.activeCooldown > 0) {
      slot.activeCooldown = Math.max(0, slot.activeCooldown - dt);
    }
    if (slot.deployed && !slot.alive && slot.respawnRemaining > 0) {
      slot.respawnRemaining = Math.max(0, slot.respawnRemaining - dt);
    }
    if (slot.deployed && slot.alive && (!slot.unit || !slot.unit.isAlive)) {
      slot.alive = false;
      slot.unit = null;
      slot.respawnRemaining = HERO_RESPAWN_COOLDOWN;
    }
  }
}

export function castHeroActiveSkill(
  slot: HeroSlot,
  game: Game,
  targetX?: number,
  targetY?: number,
): boolean {
  if (!slot.alive || !slot.unit || !slot.unit.isAlive) return false;
  if (slot.activeCooldown > 0) return false;
  if (!game.playerEco.canAffordStrategy(slot.def.active.cost)) return false;

  const active = slot.def.active;
  const hero = slot.unit;

  const wW = game.template.worldWidth;
  const wH = game.template.worldHeight;
  if (active.target === 'point') {
    if (targetX === undefined || targetY === undefined) return false;
    if (targetX < 0 || targetX > wW || targetY < 0 || targetY > wH) return false;
  }

  game.playerEco.spendStrategy(active.cost);
  slot.activeCooldown = active.cooldown * game.decreeBonuses.cooldownMult;

  const fireMult = game.hasAliveHero('zhou_yu') ? 1.25 : 1.0;

  switch (slot.def.id) {
    case 'guan_yu': {
      // 前方 180px、120° 扇形 120 伤害并击退 40px
      const dir = hero.facing;
      const baseAngle = dir >= 0 ? 0 : Math.PI;
      for (const u of game.units) {
        if (!u.isAlive || !game.isHostile('player', u.owner)) continue;
        const dx = u.x - hero.x;
        const dy = u.y - hero.y;
        const dist = Math.hypot(dx, dy);
        if (dist > 180) continue;
        let diff = Math.atan2(dy, dx) - baseAngle;
        while (diff > Math.PI) diff -= Math.PI * 2;
        while (diff < -Math.PI) diff += Math.PI * 2;
        if (Math.abs(diff) <= Math.PI / 3) {
          u.applyDamage(120);
          const pushed = clampPointToRoadNetwork(
            game.template,
            game.level.theme,
            Math.max(40, Math.min(wW - 40, u.x + dir * 40)),
            u.y,
          );
          u.x = pushed.x;
          u.y = pushed.y;
          if (!u.isAlive) hero.onKill();
        }
      }
      game.addVfx({
        kind: 'slash',
        x: hero.x + dir * 40,
        y: hero.y,
        radius: 180,
        angle: baseAngle,
        color: '#46e289',
        duration: 0.45,
      });
      break;
    }

    case 'zhang_fei': {
      // 200px 内 60 伤害并恐惧 1.5s
      for (const u of game.units) {
        if (!u.isAlive || !game.isHostile('player', u.owner)) continue;
        if (Math.hypot(u.x - hero.x, u.y - hero.y) <= 200) {
          u.applyDamage(60);
          u.applyFear(1.5);
          if (!u.isAlive) hero.onKill();
        }
      }
      game.addVfx({
        kind: 'roar',
        x: hero.x,
        y: hero.y,
        radius: 200,
        color: '#f5b041',
        duration: 0.6,
      });
      break;
    }

    case 'zhuge_liang': {
      // 目标区域 200px，3s 内落雷 3 次，每次 60 伤害
      game.addZone({
        kind: 'zhuge_lightning',
        owner: 'player',
        x: targetX!,
        y: targetY!,
        radius: 200,
        remaining: 3.0,
        tickInterval: 1.0,
        tickTimer: 0.01,
        damagePerTick: 60,
        sourceHeroId: 'zhuge_liang',
      });
      game.addVfx({
        kind: 'lightning',
        x: targetX!,
        y: targetY!,
        radius: 200,
        color: '#7cd4ff',
        duration: 0.5,
      });
      break;
    }

    case 'cao_cao': {
      // 全体友军 10s 移速 +30%、攻速 +20%
      game.events.weiWhipRemaining = Math.max(game.events.weiWhipRemaining, 10);
      game.addVfx({
        kind: 'inspire',
        x: hero.x,
        y: hero.y,
        radius: 220,
        color: '#5a9bff',
        duration: 0.7,
      });
      break;
    }

    case 'zhang_liao': {
      // 瞬移至目标点附近道路/空旷区，150px 内敌人眩晕 1.5s 并受 90 伤害
      const landed = clampPointToRoadNetwork(
        game.template,
        game.level.theme,
        Math.max(40, Math.min(wW - 40, targetX!)),
        Math.max(54, Math.min(wH - 54, targetY!)),
      );
      hero.x = landed.x;
      hero.y = landed.y;
      if (hero.manualControl) {
        hero.guardX = landed.x;
        hero.guardY = landed.y;
      }
      for (const u of game.units) {
        if (!u.isAlive || !game.isHostile('player', u.owner)) continue;
        if (Math.hypot(u.x - hero.x, u.y - hero.y) <= 150) {
          u.applyDamage(90);
          u.applyStun(1.5);
          if (!u.isAlive) hero.onKill();
        }
      }
      game.addVfx({
        kind: 'charge',
        x: hero.x,
        y: hero.y,
        radius: 150,
        color: '#6bb0ff',
        duration: 0.55,
      });
      break;
    }

    case 'guo_jia': {
      // 目标区域 180px，冻结 3s，每秒 20 伤害
      for (const u of game.units) {
        if (!u.isAlive || !game.isHostile('player', u.owner)) continue;
        if (Math.hypot(u.x - targetX!, u.y - targetY!) <= 180) {
          u.applyStun(3.0);
        }
      }
      game.addZone({
        kind: 'guo_jia_ice',
        owner: 'player',
        x: targetX!,
        y: targetY!,
        radius: 180,
        remaining: 3.0,
        tickInterval: 0.5,
        tickTimer: 0.05,
        damagePerTick: 10,
        freezeDuration: 0.6,
        sourceHeroId: 'guo_jia',
      });
      game.addVfx({
        kind: 'ice',
        x: targetX!,
        y: targetY!,
        radius: 180,
        color: '#8ce6ff',
        duration: 0.7,
      });
      break;
    }

    case 'sun_ce': {
      // 向前冲锋 250px，沿途敌人 100 伤害并眩晕 1s（落点贴合路网）
      const startX = hero.x;
      const startY = hero.y;
      const rawEndX = Math.max(40, Math.min(wW - 40, hero.x + hero.facing * 250));
      const minX = Math.min(startX, rawEndX) - 30;
      const maxX = Math.max(startX, rawEndX) + 30;
      for (const u of game.units) {
        if (!u.isAlive || !game.isHostile('player', u.owner)) continue;
        if (u.x >= minX && u.x <= maxX && Math.abs(u.y - startY) <= 58) {
          u.applyDamage(100);
          u.applyStun(1.0);
          if (!u.isAlive) hero.onKill();
        }
      }
      const landed = clampPointToRoadNetwork(
        game.template,
        game.level.theme,
        rawEndX,
        startY,
      );
      hero.x = landed.x;
      hero.y = landed.y;
      if (hero.manualControl) {
        hero.guardX = landed.x;
        hero.guardY = landed.y;
      }
      game.addVfx({
        kind: 'charge',
        x: (startX + hero.x) / 2,
        y: startY,
        radius: 135,
        color: '#ff6044',
        duration: 0.5,
      });
      break;
    }

    case 'zhou_yu': {
      // 目标区域 200px，5s 每秒 45 火焰伤害（受自身火计精通 +25% 加成）
      game.addZone({
        kind: 'zhou_yu_fire',
        owner: 'player',
        x: targetX!,
        y: targetY!,
        radius: 200,
        remaining: 5.0,
        tickInterval: 1.0,
        tickTimer: 0.05,
        damagePerTick: 45 * fireMult,
        sourceHeroId: 'zhou_yu',
        isFire: true,
      });
      game.addVfx({
        kind: 'fire',
        x: targetX!,
        y: targetY!,
        radius: 200,
        color: '#ff6e26',
        duration: 0.8,
      });
      break;
    }

    case 'gan_ning': {
      // 空降至目标点附近道路/空旷区，120px 内敌人受 90 伤害并护甲 -20 持续 6s
      const landed = clampPointToRoadNetwork(
        game.template,
        game.level.theme,
        Math.max(40, Math.min(wW - 40, targetX!)),
        Math.max(54, Math.min(wH - 54, targetY!)),
      );
      hero.x = landed.x;
      hero.y = landed.y;
      if (hero.manualControl) {
        hero.guardX = landed.x;
        hero.guardY = landed.y;
      }
      for (const u of game.units) {
        if (!u.isAlive || !game.isHostile('player', u.owner)) continue;
        if (Math.hypot(u.x - hero.x, u.y - hero.y) <= 120) {
          u.applyDamage(90);
          u.applyArmorDebuff(20, 6.0);
          if (!u.isAlive) hero.onKill();
        }
      }
      game.addVfx({
        kind: 'drop',
        x: hero.x,
        y: hero.y,
        radius: 120,
        color: '#ff4f4f',
        duration: 0.55,
      });
      break;
    }

    default:
      break;
  }

  game.emitSound('explosion');
  return true;
}

export function canRespawnHero(slot: HeroSlot, strategy: number): boolean {
  return (
    slot.deployed &&
    !slot.alive &&
    slot.respawnRemaining <= 0 &&
    strategy + 1e-6 >= HERO_RESPAWN_COST
  );
}

export class BossZhangJiaoController {
  public boltTimer = 15.0;
  public summonTimer = 25.0;

  public tick(dt: number, boss: UnitEntity, game: Game): void {
    if (!boss.isAlive) return;
    const capB = game.getCity('cap_b');
    if (!capB) return;

    // 限制在敌方主城 250px 内活动
    const distToCap = Math.hypot(boss.x - capB.x, boss.y - capB.y);
    if (distToCap > 240) {
      const dx = capB.x - boss.x;
      const dy = capB.y - boss.y;
      const step = boss.getEffectiveSpeed() * dt;
      boss.x += (dx / distToCap) * step;
      boss.y += (dy / distToCap) * step;
      boss.isMovingNow = step > 0.04;
      boss.travelDist += step;
      if (Math.abs(dx) > 0.25) {
        boss.facing = dx >= 0 ? 1 : -1;
      }
    }

    // 每 15s 对 250px 内最多 5 名非己方敌对单位各造成 80 伤害
    this.boltTimer -= dt;
    if (this.boltTimer <= 0) {
      this.boltTimer = 15.0;
      const candidates = game.units
        .filter(
          (u) =>
            u.owner !== boss.owner &&
            u.owner !== 'neutral' &&
            u.isAlive &&
            Math.hypot(u.x - boss.x, u.y - boss.y) <= 250,
        )
        .sort(
          (a, b) =>
            Math.hypot(a.x - boss.x, a.y - boss.y) -
            Math.hypot(b.x - boss.x, b.y - boss.y),
        )
        .slice(0, 5);
      for (const target of candidates) {
        target.applyDamage(80);
        game.addVfx({
          kind: 'boss_bolt',
          x: target.x,
          y: target.y,
          radius: 40,
          color: '#b56bff',
          duration: 0.45,
        });
      }
      if (candidates.length > 0) {
        game.emitSound('explosion');
      }
    }

    // 每 25s 在敌方主城召唤 2 名尸卫
    this.summonTimer -= dt;
    if (this.summonTimer <= 0) {
      this.summonTimer = 25.0;
      const guardDef = UNIT_MAP.ht_guard;
      const path = game.getShortestPath('cap_b', 'cap_a');
      for (let i = 0; i < 2; i++) {
        game.spawnUnitDirect(
          guardDef,
          'enemy',
          'huang',
          capB.x - 24,
          capB.y + (i === 0 ? -20 : 20),
          path,
          game.level.difficulty,
        );
      }
      game.addVfx({
        kind: 'boss_bolt',
        x: capB.x - 20,
        y: capB.y,
        radius: 90,
        color: '#9c4dff',
        duration: 0.6,
      });
    }
  }
}
