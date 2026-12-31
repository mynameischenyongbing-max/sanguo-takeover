import type { UnitClass } from '../types';

const COUNTER_TABLE: Partial<Record<UnitClass, Partial<Record<UnitClass, number>>>> = {
  spear: {
    cav: 1.75,
  },
  cav: {
    bow: 1.6,
    mage: 1.5,
    siege: 1.5,
  },
  bow: {
    spear: 1.4,
    mage: 1.2,
  },
  shield: {
    bow: 1.35,
  },
  mage: {
    shield: 1.5,
    spear: 1.4,
  },
};

export function getCounterMultiplier(
  attacker: UnitClass,
  defender: UnitClass,
): number {
  return COUNTER_TABLE[attacker]?.[defender] ?? 1.0;
}

export function calculateDamage(
  atk: number,
  counterMult: number,
  buildingMult: number,
  targetArmor: number,
  damageMult = 1.0,
): number {
  const effectiveArmor = Math.max(-25, targetArmor);
  const raw =
    atk * counterMult * buildingMult * damageMult * (50 / (50 + effectiveArmor));
  return Math.max(1, Math.floor(raw));
}

/** 在兵种 `[minAtk, maxAtk]` 伤害区间内采样单次攻击基础伤害 */
export function rollAttackDamage(
  minAtk: number,
  maxAtk: number,
  rng: () => number = Math.random,
): number {
  if (maxAtk <= minAtk) return minAtk;
  return minAtk + rng() * (maxAtk - minAtk);
}
