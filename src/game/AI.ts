import type { FactionId, UnitDef, VisualFaction } from '../types';
import { UNIT_MAP } from '../data/units';
import type { Game } from './Game';
import type { CityNode } from './City';
import type { EconomyState } from './Economy';

export type AiOwner = 'enemy' | 'enemy2';

export interface AiSideConfig {
  owner: AiOwner;
  capitalId: 'cap_b' | 'cap_c';
  faction: FactionId;
  visualFaction: VisualFaction;
  rosterIds: string[];
  eco: EconomyState;
}

export class AIController {
  private tickAccum = 0;
  public waveTimer = 0;
  public defendCooldown = 0;
  public economyTimer = 12;
  public capitalUpgradeCooldown = 0;
  private buildingToggle = false;
  private frontCursor = 0;
  private rangedCursor = 0;
  private targetToggle = 0;

  public reset(firstWave: number): void {
    this.tickAccum = 0;
    this.waveTimer = firstWave;
    this.defendCooldown = 0;
    this.economyTimer = 12;
    this.capitalUpgradeCooldown = 0;
    this.buildingToggle = false;
    this.frontCursor = 0;
    this.rangedCursor = 0;
    this.targetToggle = 0;
  }

  public update(dt: number, game: Game, cfg?: AiSideConfig): void {
    this.tickAccum += dt;
    while (this.tickAccum >= 1.0 - 1e-9) {
      this.tickAccum -= 1.0;
      if (this.tickAccum < 0) this.tickAccum = 0;
      this.stepOneSecond(game, cfg ?? this.defaultPrimaryConfig(game));
    }
  }

  private defaultPrimaryConfig(game: Game): AiSideConfig {
    return {
      owner: 'enemy',
      capitalId: 'cap_b',
      faction: game.level.enemyFaction,
      visualFaction: game.getEnemyVisualFaction(),
      rosterIds: game.level.enemyRoster,
      eco: game.enemyEco,
    };
  }

  private stepOneSecond(game: Game, cfg: AiSideConfig): void {
    if (this.defendCooldown > 0) {
      this.defendCooldown = Math.max(0, this.defendCooldown - 1);
    }
    if (this.capitalUpgradeCooldown > 0) {
      this.capitalUpgradeCooldown = Math.max(0, this.capitalUpgradeCooldown - 1);
    }

    const roster = cfg.rosterIds
      .map((id) => UNIT_MAP[id])
      .filter((u): u is UnitDef => Boolean(u));
    if (roster.length === 0) return;

    const cap = game.getCity(cfg.capitalId);
    if (!cap || cap.hp <= 0) return;

    // 1. 迅速守城反击：任一己方城池 260px 内出现任何敌对势力单位（含玩家或另一敌国！）立即紧急驰援
    if (this.defendCooldown <= 0 && game.events.infightingRemaining <= 0) {
      const threatened = this.findThreatenedCity(game, cfg.owner);
      if (threatened) {
        const defenders = [...roster].sort(
          (a, b) => a.costGold + a.costFood - (b.costGold + b.costFood),
        );
        const spawnOrigin = threatened.hp > 0 && !threatened.isRuins ? threatened : cap;
        const targetId =
          spawnOrigin.id === threatened.id
            ? this.pickWaveTarget(game, spawnOrigin, cfg.owner)
            : threatened.id;
        let spawned = 0;
        for (let k = 0; k < 2; k++) {
          const def = defenders[k % defenders.length];
          if (this.trySpawnUnit(game, cfg, spawnOrigin, def, targetId, true)) {
            spawned++;
          }
        }
        if (spawned > 0) {
          this.defendCooldown =
            game.level.campaign !== 'true' && game.level.index === 1 ? 16 : 9;
        }
      }
    }

    // 2. 进攻波次：同时从主城与前线已占领城镇双向出兵，主动抢城并与其他两国交战！
    if (game.events.infightingRemaining <= 0) {
      this.waveTimer -= 1;
      if (this.waveTimer <= 0) {
        this.launchMultiFrontWave(game, cfg, cap, roster);
        this.waveTimer = Math.max(16, game.level.waveInterval);
      }
    }

    // 3. 积极扩建设施、筑箭塔与升级城池（每 12s）
    this.economyTimer -= 1;
    if (this.economyTimer <= 0) {
      this.economyTimer = 12;
      this.handleEconomy(game, cfg, cap);
    }
  }

  private findThreatenedCity(game: Game, owner: AiOwner): CityNode | null {
    for (const c of game.cities) {
      if (c.owner !== owner || c.type === 'tower_slot' || c.isRuins) continue;
      for (const u of game.units) {
        if (!u.isAlive || u.owner === 'neutral' || !game.isHostile(owner, u.owner)) {
          continue;
        }
        if (Math.hypot(u.x - c.x, u.y - c.y) <= 260) {
          return c;
        }
      }
    }
    return null;
  }

  private pickWaveTarget(game: Game, origin: CityNode, owner: AiOwner): string {
    const otherRivalOwner: AiOwner = owner === 'enemy' ? 'enemy2' : 'enemy';
    const otherRivalCapId = owner === 'enemy' ? 'cap_c' : 'cap_b';
    const canAttackRival = game.isHostile(owner, otherRivalOwner);
    const canAttackPlayer = game.isHostile(owner, 'player');

    // 1. 优先扩张附近中立城（尤其是奇观据点）
    const neutralTowns = game.cities
      .filter((c) => c.type === 'town' && c.owner === 'neutral')
      .sort(
        (a, b) =>
          Math.hypot(a.x - origin.x, a.y - origin.y) -
          Math.hypot(b.x - origin.x, b.y - origin.y),
      );
    if (neutralTowns.length > 0 && this.targetToggle % 3 !== 2) {
      return neutralTowns[0].id;
    }

    // 2. 根据外交敌友关系（三国混战 / 孙刘同盟友军 AI / 诸侯合击）精准选择敌对目标！
    const rivalTargets = canAttackRival
      ? game.cities
          .filter(
            (c) =>
              c.owner === otherRivalOwner &&
              c.type !== 'tower_slot' &&
              !c.isRuins &&
              c.hp > 0,
          )
          .sort(
            (a, b) =>
              Math.hypot(a.x - origin.x, a.y - origin.y) -
              Math.hypot(b.x - origin.x, b.y - origin.y),
          )
      : [];

    const playerTargets = canAttackPlayer
      ? game.cities
          .filter(
            (c) =>
              c.owner === 'player' &&
              c.type !== 'tower_slot' &&
              !c.isRuins &&
              c.hp > 0,
          )
          .sort(
            (a, b) =>
              Math.hypot(a.x - origin.x, a.y - origin.y) -
              Math.hypot(b.x - origin.x, b.y - origin.y),
          )
      : [];

    if (rivalTargets.length > 0 && (!canAttackPlayer || this.targetToggle % 2 === 1)) {
      return rivalTargets[0].id;
    }
    if (playerTargets.length > 0) {
      return playerTargets[0].id;
    }
    if (rivalTargets.length > 0) {
      return rivalTargets[0].id;
    }
    if (canAttackRival) {
      const otherCap = game.getCity(otherRivalCapId);
      if (otherCap && otherCap.hp > 0) return otherRivalCapId;
    }
    return canAttackPlayer ? 'cap_a' : 'cap_b';
  }

  private launchMultiFrontWave(
    game: Game,
    cfg: AiSideConfig,
    cap: CityNode,
    roster: UnitDef[],
  ): void {
    const frontPool = roster.filter(
      (u) =>
        u.cls === 'shield' ||
        u.cls === 'spear' ||
        u.cls === 'cav' ||
        u.cls === 'unique' ||
        u.cls === 'militia',
    );
    const rangedPool = roster.filter(
      (u) => u.cls === 'bow' || u.cls === 'mage' || u.cls === 'siege',
    );

    const baseSize = game.level.waveSize;
    const isNightRaid = cfg.owner === 'enemy' && game.events.nightRaidPending;
    const count = isNightRaid
      ? Math.max(baseSize + 2, Math.round(baseSize * 1.5))
      : baseSize;
    if (isNightRaid) {
      game.events.nightRaidPending = false;
    }

    // 统计本势力拥有且可出兵的城池（主城 + 前线城镇），分多路出击
    const ownedTowns = game.cities.filter(
      (c) => c.owner === cfg.owner && c.type === 'town' && !c.isRuins && c.hp > 0,
    );
    const origins: CityNode[] = [cap, ...ownedTowns.slice(0, 2)];

    const frontCount = Math.round(count * 0.62);
    const isIntroStage = game.level.campaign !== 'true' && game.level.index === 1;
    const guaranteedBase = isIntroStage
      ? Math.min(2, count)
      : Math.max(3, Math.ceil(count * 0.55));
    this.targetToggle++;

    for (let i = 0; i < count; i++) {
      const origin = origins[i % origins.length];
      // 每路可选不同目标（如主城攻玩家、侧翼城攻第三国，形成多线混战）
      const targetId = this.pickWaveTarget(game, origin, cfg.owner);
      let def: UnitDef;
      if (i < frontCount) {
        const pool = frontPool.length > 0 ? frontPool : roster;
        def = pool[this.frontCursor % pool.length];
        this.frontCursor++;
      } else {
        const pool = rangedPool.length > 0 ? rangedPool : roster;
        def = pool[this.rangedCursor % pool.length];
        this.rangedCursor++;
      }

      // 前 guaranteedBase 名士兵保障最低动员兵力（绝不因缺钱陷入哑火死水），其余消耗敌方经济
      const allowFreeMobilize = i < guaranteedBase;
      this.trySpawnUnit(game, cfg, origin, def, targetId, allowFreeMobilize);
      if (i === Math.floor(count / 2)) {
        this.targetToggle++;
      }
    }
  }

  private trySpawnUnit(
    game: Game,
    cfg: AiSideConfig,
    origin: CityNode,
    def: UnitDef,
    targetNodeId: string,
    allowFreeMobilize = false,
  ): boolean {
    if (game.units.length >= game.maxUnits) return false;
    if (def.costGold > 0 || def.costFood > 0) {
      if (!cfg.eco.spend(def.costGold, def.costFood)) {
        if (!allowFreeMobilize) return false;
      }
    }
    const path = game.getShortestPath(origin.id, targetNodeId);
    const ox = origin.x + (Math.random() * 16 - 8);
    const oy = origin.y + (Math.random() * 16 - 8);
    game.spawnUnitDirect(
      def,
      cfg.owner,
      cfg.visualFaction,
      ox,
      oy,
      path,
      game.level.difficulty,
    );
    return true;
  }

  private handleEconomy(game: Game, cfg: AiSideConfig, cap: CityNode): void {
    const isIntroStage = game.level.campaign !== 'true' && game.level.index === 1;

    // 1. 优先在己方城旁建箭塔加强城防（第 1 关新手引导期不主动乱造箭塔压迫玩家）
    if (!isIntroStage && cfg.eco.gold >= 90) {
      for (const slot of game.cities) {
        if (slot.type !== 'tower_slot' || slot.hasTower || slot.towerBuildRemaining > 0) {
          continue;
        }
        const near = slot.near ? game.getCity(slot.near) : undefined;
        if (near && near.owner === cfg.owner && !near.isRuins) {
          if (slot.startBuildTower(cfg.eco, near, cfg.faction, cfg.owner)) {
            break;
          }
        }
      }
    }

    // 2. 敌方城镇建设市集/农田/祭坛
    if (cfg.eco.gold >= 120) {
      for (const c of game.cities) {
        if (c.owner !== cfg.owner || c.type !== 'town' || c.isRuins) continue;
        const emptyIdx = c.slots.findIndex((s) => s === null);
        if (emptyIdx === -1) continue;

        let bType: 'farm' | 'market' | 'altar';
        if (cfg.eco.food < 160) {
          bType = 'farm';
        } else {
          bType = this.buildingToggle ? 'altar' : 'market';
          this.buildingToggle = !this.buildingToggle;
        }
        if (c.startBuildSlot(emptyIdx, bType, cfg.eco, cfg.faction)) {
          break;
        }
      }
    }

    // 3. 升级主城强化耐久（第 1 关维持 Lv.1 方便新手破城）
    if (!isIntroStage && cfg.eco.gold >= 240 && cap.level < 3 && this.capitalUpgradeCooldown <= 0) {
      if (cap.startUpgrade(cfg.eco, cfg.faction)) {
        this.capitalUpgradeCooldown = 28;
      }
    }

    // 4. 中后期敌军 AI 同步锻造军械科技（Ⅱ / Ⅲ 阶），保证高阶兵团对抗张力
    if (!isIntroStage && cfg.eco.gold >= 210 && cfg.eco.food >= 110) {
      const tracks = ['infantry', 'ranged', 'cavalry'] as const;
      for (const tr of tracks) {
        if (game.upgradeArmory(tr, cfg.owner)) {
          break;
        }
      }
    }
  }
}
