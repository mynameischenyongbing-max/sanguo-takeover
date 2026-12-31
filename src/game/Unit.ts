import type { Owner, UnitDef, VisualFaction } from '../types';
import { ARMORY_TRACKS, getArmoryTrackForUnit } from '../data/units';
import { rollAttackDamage } from './Combat';

export type StrikeKind = 'normal' | 'charge' | 'brace';

export class UnitEntity {
  public readonly id: number;
  public readonly def: UnitDef;
  public owner: Owner;
  public visualFaction: VisualFaction;

  public x: number;
  public y: number;
  public hp: number;
  public maxHp: number;
  public atk: number;
  public atkMin: number;
  public atkMax: number;
  public attackSpeed: number;
  public range: number;
  public speed: number;
  public armor: number;
  public buildingMult: number;

  private readonly baseScaledHp: number;
  private readonly baseScaledAtkMin: number;
  private readonly baseScaledAtkMax: number;
  private readonly baseRange: number;
  private readonly baseArmor: number;
  public externalHpMult = 1.0;

  /** 局内三系军械锻造阶数（1 / 2 / 3） */
  public armoryTier: 1 | 2 | 3 = 1;
  public chargeBonus = 0;

  /** 百战老兵晋升（杀敌 >= 2 或累计对敌伤害 >= 240 自动点亮头顶圆章右上角大金星 ★） */
  public isVeteran = false;
  public veteranJustPromoted = false;
  public kills = 0;
  public combatDamageDealt = 0;

  public path: string[];
  public pathIndex = 0;
  public waypoints: Array<{ x: number; y: number }> = [];
  public waypointIndex = 0;
  public targetNodeId: string;
  public laneOffsetY: number;

  public attackCooldown = 0;
  public retargetTimer = 0;
  public attackCount = 0;
  public firstHitUsed = false;
  public outOfCombatTime = 3.0;
  public inCombat = false;

  public shieldHp = 0;
  public shieldRemaining = 0;
  public slowPct = 0;
  public slowRemaining = 0;
  public hastePct = 0;
  public hasteRemaining = 0;
  public atkSpeedBuffPct = 0;
  public atkSpeedBuffRemaining = 0;
  public burnDps = 0;
  public burnRemaining = 0;
  public stunRemaining = 0;
  public fearRemaining = 0;
  public armorDebuff = 0;
  public armorDebuffRemaining = 0;

  public lifetime: number | null = null;
  public isGarrison = false;
  public homeCityId: string | null = null;
  /** 路旁军饷宝箱的酣睡巨汉/山贼守卫（未惊醒前头顶飘 ZZZ 气泡） */
  public isTreasureGuard = false;
  public isSleeping = false;
  public wakeAlertTimer = 0;

  /** 玩家手动调遣模式：生成后待命驻守，由鼠标指定路间点/空旷区/城池，警戒范围内主动迎敌 */
  public manualControl = false;
  public orderMode: 'idle' | 'move' = 'idle';
  public guardX: number;
  public guardY: number;
  public commandTargetCityId: string | null = null;
  public isMovingNow = false;

  public isHero = false;
  public heroId: string | null = null;
  public isBoss = false;
  public isImmuneSlow = false;

  public facing: 1 | -1;
  public animTime = 0;
  public travelDist = 0;
  public attackAnimTimer = 0;
  public attackAnimDuration = 0.36;
  public hitFlashTimer = 0;
  public recoilX = 0;
  public recoilY = 0;

  public targetUnitId: number | null = null;
  public targetCityId: string | null = null;

  constructor(
    id: number,
    def: UnitDef,
    owner: Owner,
    visualFaction: VisualFaction,
    x: number,
    y: number,
    path: string[],
    statScale = 1.0,
  ) {
    this.id = id;
    this.def = def;
    this.owner = owner;
    this.visualFaction = visualFaction;
    this.x = x;
    this.y = y;

    this.baseScaledHp = Math.max(1, def.hp * statScale);
    this.baseScaledAtkMin = Math.max(1, (def.atkMin ?? def.atk) * statScale);
    this.baseScaledAtkMax = Math.max(
      this.baseScaledAtkMin,
      (def.atkMax ?? def.atk) * statScale,
    );
    this.baseRange = def.range;
    this.baseArmor = def.armor;

    this.maxHp = Math.max(1, Math.round(this.baseScaledHp));
    this.hp = this.maxHp;
    this.atkMin = Math.max(1, Math.round(this.baseScaledAtkMin));
    this.atkMax = Math.max(this.atkMin, Math.round(this.baseScaledAtkMax));
    this.atk = Math.max(1, Math.round((this.atkMin + this.atkMax) * 0.5));
    this.attackSpeed = def.attackSpeed;
    this.range = def.range;
    this.speed = def.speed;
    this.armor = def.armor;
    this.buildingMult = def.buildingMult;

    this.path = path.length > 0 ? path : ['cap_a'];
    this.pathIndex = path.length > 1 ? 1 : 0;
    this.targetNodeId = this.path[this.path.length - 1];
    this.guardX = x;
    this.guardY = y;
    // 适配非等宽道路的车道微偏移（±7px）
    this.laneOffsetY = ((id * 11) % 15) - 7;
    this.facing = owner === 'enemy' || owner === 'enemy2' ? -1 : 1;
  }

  /**
   * 同步局内三系军械阶数（Ⅰ/Ⅱ/Ⅲ）与老兵金星（★）成长属性，保持当前血量并即时补偿新增上限
   */
  public syncUpgrades(tier: 1 | 2 | 3): void {
    this.armoryTier = tier;
    if (this.isHero || this.isBoss || this.isTreasureGuard) return;

    const track = getArmoryTrackForUnit(this.def);
    let hpMult = this.externalHpMult;
    let atkMult = 1.0;
    let armorAdd = 0;
    let rangeAdd = 0;
    let chargeAdd = 0;

    if (track && (tier === 2 || tier === 3)) {
      const spec = ARMORY_TRACKS[track].tiers[tier];
      hpMult *= spec.hpMult;
      atkMult *= spec.atkMult;
      armorAdd += spec.armorBonus;
      rangeAdd += spec.rangeBonus;
      chargeAdd += spec.chargeBonus;
    }

    if (this.isVeteran) {
      hpMult *= 1.2;
      atkMult *= 1.25;
      armorAdd += 6;
    }

    const prevMaxHp = this.maxHp;
    const nextMaxHp = Math.max(1, Math.round(this.baseScaledHp * hpMult));
    this.maxHp = nextMaxHp;
    if (this.hp > 0) {
      const delta = Math.max(0, nextMaxHp - prevMaxHp);
      this.hp = Math.min(nextMaxHp, this.hp + delta);
    }

    this.atkMin = Math.max(1, Math.round(this.baseScaledAtkMin * atkMult));
    this.atkMax = Math.max(
      this.atkMin,
      Math.round(this.baseScaledAtkMax * atkMult),
    );
    this.atk = Math.max(1, Math.round((this.atkMin + this.atkMax) * 0.5));
    this.armor = this.baseArmor + armorAdd;
    this.range = this.baseRange + rangeAdd;
    this.chargeBonus = chargeAdd;
  }

  public rollDamage(rng: () => number = Math.random): number {
    return rollAttackDamage(this.atkMin, this.atkMax, rng);
  }

  public setStandbyAt(x: number, y: number): void {
    this.manualControl = true;
    this.orderMode = 'idle';
    this.guardX = x;
    this.guardY = y;
    this.waypoints = [];
    this.waypointIndex = 0;
    this.commandTargetCityId = null;
  }

  public get isAlive(): boolean {
    return this.hp > 0 && (this.lifetime === null || this.lifetime > 0);
  }

  public get isRanged(): boolean {
    return (
      this.def.cls === 'bow' ||
      this.def.cls === 'mage' ||
      this.def.cls === 'siege' ||
      this.range >= 100
    );
  }

  public getEffectiveRange(fogActive: boolean): number {
    if (fogActive && this.isRanged) {
      return this.range * 0.75;
    }
    return this.range;
  }

  public getEffectiveSpeed(globalMoveMult = 1.0): number {
    if (this.stunRemaining > 0) return 0;
    let mult = globalMoveMult;
    if (this.fearRemaining > 0) mult *= 0.5;
    if (this.slowRemaining > 0 && !this.isImmuneSlow) {
      mult *= Math.max(0.2, 1 - this.slowPct);
    }
    if (this.hasteRemaining > 0) {
      mult *= 1 + this.hastePct;
    }
    return this.speed * mult;
  }

  public getEffectiveAttackSpeed(globalAtkSpeedMult = 1.0): number {
    let mult = globalAtkSpeedMult;
    if (this.atkSpeedBuffRemaining > 0) {
      mult *= 1 + this.atkSpeedBuffPct;
    }
    return Math.max(0.1, this.attackSpeed * mult);
  }

  public getEffectiveArmor(extraArmor = 0): number {
    let total = this.armor + extraArmor;
    if (this.heroId === 'zhang_fei' && this.hp < this.maxHp * 0.5) {
      total += 20;
    }
    if (this.armorDebuffRemaining > 0) {
      total -= this.armorDebuff;
    }
    return total;
  }

  /**
   * 结算原版《城邦争霸》骑兵「奔袭冲锋攻击（2.1×~2.75×）」与长枪兵「迎锋首刺（1.65×~1.95×）」
   */
  public consumeStrikeInfo(): { mult: number; kind: StrikeKind } {
    if (!this.firstHitUsed) {
      if (
        this.def.cls === 'cav' ||
        this.def.id === 'wei_unique' ||
        this.def.special === 'first_hit_plus_50pct'
      ) {
        this.firstHitUsed = true;
        const base = this.def.chargeMult ?? 1.5;
        return { mult: base + this.chargeBonus, kind: 'charge' };
      }
      if (this.def.cls === 'spear' && (this.def.chargeMult ?? 0) > 1) {
        this.firstHitUsed = true;
        return {
          mult: (this.def.chargeMult ?? 1.65) + this.chargeBonus,
          kind: 'brace',
        };
      }
    }
    return { mult: 1.0, kind: 'normal' };
  }

  public consumeAttackMultiplier(): number {
    return this.consumeStrikeInfo().mult;
  }

  public onAttackPerformed(): boolean {
    this.attackCount++;
    this.outOfCombatTime = 0;
    this.attackAnimDuration = this.def.cls === 'siege' ? 0.46 : 0.36;
    this.attackAnimTimer = this.attackAnimDuration;
    return (
      this.def.special === 'every_5th_hit_aoe_60_25' &&
      this.attackCount % 5 === 0
    );
  }

  private tryPromoteVeteran(): void {
    if (
      this.isVeteran ||
      this.isHero ||
      this.isBoss ||
      this.isTreasureGuard ||
      this.lifetime !== null ||
      this.owner === 'neutral'
    ) {
      return;
    }
    if (this.kills >= 2 || this.combatDamageDealt >= 240) {
      this.isVeteran = true;
      this.veteranJustPromoted = true;
      this.syncUpgrades(this.armoryTier);
      this.heal(this.maxHp * 0.22);
    }
  }

  public recordCombatDamage(dmg: number): void {
    if (dmg <= 0) return;
    this.combatDamageDealt += dmg;
    this.tryPromoteVeteran();
  }

  public onKill(): void {
    this.kills++;
    if (this.def.special === 'kill_haste_30pct_3s') {
      this.hastePct = Math.max(this.hastePct, 0.3);
      this.hasteRemaining = Math.max(this.hasteRemaining, 3.0);
    }
    if (this.heroId === 'sun_ce') {
      this.atkSpeedBuffPct = Math.max(this.atkSpeedBuffPct, 0.3);
      this.atkSpeedBuffRemaining = Math.max(this.atkSpeedBuffRemaining, 5.0);
    }
    this.tryPromoteVeteran();
  }

  public applyDamage(amount: number, knockDirX = 0, knockDirY = 0): number {
    if (amount <= 0 || this.hp <= 0) return 0;
    let remaining = amount;
    if (this.shieldRemaining > 0 && this.shieldHp > 0) {
      const absorbed = Math.min(this.shieldHp, remaining);
      this.shieldHp -= absorbed;
      remaining -= absorbed;
      if (this.shieldHp <= 0) {
        this.shieldHp = 0;
        this.shieldRemaining = 0;
      }
    }
    if (remaining > 0) {
      this.hp = Math.max(0, this.hp - remaining);
      this.hitFlashTimer = 0.16;
      const amp = Math.min(9, 3.2 + remaining * 0.08);
      if (knockDirX !== 0 || knockDirY !== 0) {
        this.recoilX = knockDirX * amp;
        this.recoilY = knockDirY * amp * 0.5;
      } else {
        this.recoilX = -this.facing * amp * 0.75;
      }
    }
    return remaining;
  }

  public heal(amount: number): void {
    if (this.hp <= 0 || amount <= 0) return;
    this.hp = Math.min(this.maxHp, this.hp + amount);
  }

  public applyShield(amount: number, duration: number): void {
    this.shieldHp = Math.max(this.shieldHp, amount);
    this.shieldRemaining = Math.max(this.shieldRemaining, duration);
  }

  public applySlow(pct: number, duration: number): void {
    if (this.isImmuneSlow) return;
    if (pct >= this.slowPct || this.slowRemaining <= 0) {
      this.slowPct = pct;
    }
    this.slowRemaining = Math.max(this.slowRemaining, duration);
  }

  public applyBurn(dps: number, duration: number): void {
    this.burnDps = Math.max(this.burnDps, dps);
    this.burnRemaining = Math.max(this.burnRemaining, duration);
  }

  public applyStun(duration: number): void {
    this.stunRemaining = Math.max(this.stunRemaining, duration);
  }

  public applyFear(duration: number): void {
    this.fearRemaining = Math.max(this.fearRemaining, duration);
  }

  public applyArmorDebuff(amount: number, duration: number): void {
    this.armorDebuff = Math.max(this.armorDebuff, amount);
    this.armorDebuffRemaining = Math.max(this.armorDebuffRemaining, duration);
  }

  public tickStatus(
    dt: number,
    shuFactionRegen: boolean,
    plagueActive = false,
  ): void {
    this.animTime += dt;
    if (!this.inCombat) {
      this.outOfCombatTime += dt;
      // 脱离接战满 2.2s 后重新蓄势：骑兵恢复奔袭冲锋，长枪恢复迎锋首刺
      if (this.outOfCombatTime >= 2.2) {
        this.firstHitUsed = false;
      }
    } else {
      this.outOfCombatTime = 0;
    }

    if (this.attackCooldown > 0) {
      this.attackCooldown = Math.max(0, this.attackCooldown - dt);
    }
    if (this.attackAnimTimer > 0) {
      this.attackAnimTimer = Math.max(0, this.attackAnimTimer - dt);
    }
    if (this.hitFlashTimer > 0) {
      this.hitFlashTimer = Math.max(0, this.hitFlashTimer - dt);
    }
    if (Math.abs(this.recoilX) > 0.05 || Math.abs(this.recoilY) > 0.05) {
      const damp = Math.max(0, 1 - dt * 14);
      this.recoilX *= damp;
      this.recoilY *= damp;
    } else {
      this.recoilX = 0;
      this.recoilY = 0;
    }
    if (this.retargetTimer > 0) {
      this.retargetTimer = Math.max(0, this.retargetTimer - dt);
    }

    if (this.shieldRemaining > 0) {
      this.shieldRemaining = Math.max(0, this.shieldRemaining - dt);
      if (this.shieldRemaining === 0) this.shieldHp = 0;
    }
    if (this.slowRemaining > 0) {
      this.slowRemaining = Math.max(0, this.slowRemaining - dt);
      if (this.slowRemaining === 0) this.slowPct = 0;
    }
    if (this.hasteRemaining > 0) {
      this.hasteRemaining = Math.max(0, this.hasteRemaining - dt);
      if (this.hasteRemaining === 0) this.hastePct = 0;
    }
    if (this.atkSpeedBuffRemaining > 0) {
      this.atkSpeedBuffRemaining = Math.max(0, this.atkSpeedBuffRemaining - dt);
      if (this.atkSpeedBuffRemaining === 0) this.atkSpeedBuffPct = 0;
    }
    if (this.stunRemaining > 0) {
      this.stunRemaining = Math.max(0, this.stunRemaining - dt);
    }
    if (this.fearRemaining > 0) {
      this.fearRemaining = Math.max(0, this.fearRemaining - dt);
    }
    if (this.armorDebuffRemaining > 0) {
      this.armorDebuffRemaining = Math.max(0, this.armorDebuffRemaining - dt);
      if (this.armorDebuffRemaining === 0) this.armorDebuff = 0;
    }

    // 生命回复（蜀被动 0.5%/s + 藤甲盾卫 1%/s）
    let regenRate = 0;
    if (shuFactionRegen) regenRate += 0.005;
    if (this.def.special === 'regen_1pct_per_sec') regenRate += 0.01;
    if (regenRate > 0 && this.hp > 0) {
      this.heal(this.maxHp * regenRate * dt);
    }

    // 灼烧/淬毒固定持续伤害（无视护甲）
    if (this.burnRemaining > 0) {
      const tickTime = Math.min(dt, this.burnRemaining);
      this.burnRemaining = Math.max(0, this.burnRemaining - dt);
      this.hp = Math.max(0, this.hp - this.burnDps * tickTime);
      if (this.burnRemaining === 0) this.burnDps = 0;
    }

    // 瘟疫全场每秒 -1 HP
    if (plagueActive && this.hp > 0) {
      this.hp = Math.max(0, this.hp - 1.0 * dt);
    }

    // 召唤民兵限时消失
    if (this.lifetime !== null) {
      this.lifetime -= dt;
      if (this.lifetime <= 0) {
        this.hp = 0;
      }
    }
  }
}
