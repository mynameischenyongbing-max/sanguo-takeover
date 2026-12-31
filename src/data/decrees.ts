import type { DecreeDef, PlayableFactionId, SaveData } from '../types';

export const DECREES: DecreeDef[] = [
  // ===== 强军线（军事突击与韧性） =====
  {
    id: 'mil_armor',
    name: '精甲厉兵',
    branch: 'military',
    tier: 1,
    maxRank: 2,
    costPerRank: 1,
    icon: '🛡',
    desc: '强化我方全军甲胄与体魄，正面接战更抗打。',
    rankSummary: ['全军最大生命 +12%', '全军最大生命 +24%'],
  },
  {
    id: 'mil_march',
    name: '急行军令',
    branch: 'military',
    tier: 2,
    maxRank: 2,
    costPerRank: 1,
    requires: 'mil_armor',
    icon: '🐎',
    desc: '提升全军沿路行军与包抄机动速度，抢夺宝箱与据点先人一步。',
    rankSummary: ['全军移速 +10%', '全军移速 +20%'],
  },
  {
    id: 'mil_elite',
    name: '以战养战',
    branch: 'military',
    tier: 3,
    maxRank: 2,
    costPerRank: 2,
    requires: 'mil_march',
    icon: '⚔',
    desc: '全军攻击增强，且我方士兵阵亡后自动回收部分军饷粮草。',
    rankSummary: ['全军攻击 +10% · 阵亡返还 25% 金粮', '全军攻击 +20% · 阵亡返还 45% 金粮'],
  },

  // ===== 富国线（后勤经济与兵力规模） =====
  {
    id: 'eco_start',
    name: '开府屯田',
    branch: 'economy',
    tier: 1,
    maxRank: 2,
    costPerRank: 1,
    icon: '💰',
    desc: '开战即携丰厚辎重，迅速组建首批出征部队。',
    rankSummary: ['开局 +70金 +50粮', '开局 +140金 +100粮'],
  },
  {
    id: 'eco_rate',
    name: '商路通达',
    branch: 'economy',
    tier: 2,
    maxRank: 2,
    costPerRank: 1,
    requires: 'eco_start',
    icon: '🌾',
    desc: '全面提升己方城池与市集农田的金粮产出效率。',
    rankSummary: ['金粮产速 +15%', '金粮产速 +30%'],
  },
  {
    id: 'eco_pop',
    name: '广积军户',
    branch: 'economy',
    tier: 3,
    maxRank: 2,
    costPerRank: 2,
    requires: 'eco_rate',
    icon: '🏯',
    desc: '大幅扩编常备军户人口上限，破解「远征限兵」高难关的利器！',
    rankSummary: ['人口上限 +8', '人口上限 +16'],
  },

  // ===== 鬼谋线（法术武将与势力终极奥义） =====
  {
    id: 'tac_cd',
    name: '奇门缩时',
    branch: 'tactics',
    tier: 1,
    maxRank: 2,
    costPerRank: 1,
    icon: '⏳',
    desc: '缩短全部计谋法术与武将主动技冷却，高频掌控战场节奏。',
    rankSummary: ['法术/武将技冷却 -12%', '法术/武将技冷却 -22%'],
  },
  {
    id: 'tac_strat',
    name: '策士聚灵',
    branch: 'tactics',
    tier: 2,
    maxRank: 2,
    costPerRank: 1,
    requires: 'tac_cd',
    icon: '✨',
    desc: '开局储备更多「策」并加快谋略恢复速度。',
    rankSummary: ['开局 +15策 · 策产速 +25%', '开局 +30策 · 策产速 +50%'],
  },
  {
    id: 'tac_doctrine',
    name: '三国国策奥义',
    branch: 'tactics',
    tier: 3,
    maxRank: 1,
    costPerRank: 2,
    requires: 'tac_strat',
    icon: '👑',
    desc: '激活所选势力的终极国策：蜀·桃园铁壁（护甲+12）｜魏·铁骑霸业（骑兵攻+25%）｜吴·江东火阵（远程/火攻+22%、宝箱+40%）。',
    rankSummary: ['解锁对应三国势力终极国策奥义'],
  },
];

export const DECREE_MAP: Record<string, DecreeDef> = Object.fromEntries(
  DECREES.map((d) => [d.id, d]),
);

export interface DecreeBonuses {
  unitHpMult: number;
  unitMoveMult: number;
  unitAtkMult: number;
  deathRefundRatio: number;
  startGoldBonus: number;
  startFoodBonus: number;
  startStrategyBonus: number;
  goldRateMult: number;
  foodRateMult: number;
  strategyRateMult: number;
  popCapBonus: number;
  cooldownMult: number;
  extraArmor: number;
  cavalryAtkMult: number;
  rangedFireAtkMult: number;
  treasureRewardMult: number;
}

export function getTotalDecreePoints(save: SaveData): number {
  if (save.settings?.devMode) {
    return DECREES.reduce((sum, d) => sum + d.maxRank * d.costPerRank, 0);
  }
  const totalStars = Object.values(save.stars).reduce((a, b) => a + b, 0);
  // 赠送 1 点初始令符，让新玩家开局即可体验条令配点，每获得 1 颗星再 +1 点
  return 1 + totalStars;
}

export function getSpentDecreePoints(save: SaveData): number {
  let spent = 0;
  for (const d of DECREES) {
    const rank = Math.max(0, Math.min(d.maxRank, save.decrees?.[d.id] ?? 0));
    spent += rank * d.costPerRank;
  }
  return spent;
}

export function getAvailableDecreePoints(save: SaveData): number {
  return Math.max(0, getTotalDecreePoints(save) - getSpentDecreePoints(save));
}

export function canUpgradeDecree(save: SaveData, decreeId: string): boolean {
  const def = DECREE_MAP[decreeId];
  if (!def) return false;
  const cur = save.decrees?.[decreeId] ?? 0;
  if (cur >= def.maxRank) return false;
  if (def.requires && (save.decrees?.[def.requires] ?? 0) < 1) return false;
  return getAvailableDecreePoints(save) >= def.costPerRank;
}

export function computeDecreeBonuses(
  decrees: Record<string, number> | undefined,
  faction: PlayableFactionId,
): DecreeBonuses {
  const r = (id: string) => {
    const def = DECREE_MAP[id];
    if (!def) return 0;
    return Math.max(0, Math.min(def.maxRank, decrees?.[id] ?? 0));
  };

  const armorRank = r('mil_armor');
  const marchRank = r('mil_march');
  const eliteRank = r('mil_elite');
  const startRank = r('eco_start');
  const rateRank = r('eco_rate');
  const popRank = r('eco_pop');
  const cdRank = r('tac_cd');
  const stratRank = r('tac_strat');
  const ultRank = r('tac_doctrine');

  return {
    unitHpMult: 1 + armorRank * 0.12,
    unitMoveMult: 1 + marchRank * 0.1,
    unitAtkMult: 1 + eliteRank * 0.1,
    deathRefundRatio: eliteRank === 2 ? 0.45 : eliteRank === 1 ? 0.25 : 0,
    startGoldBonus: startRank * 70,
    startFoodBonus: startRank * 50,
    startStrategyBonus: stratRank * 15,
    goldRateMult: 1 + rateRank * 0.15,
    foodRateMult: 1 + rateRank * 0.15,
    strategyRateMult: 1 + stratRank * 0.25,
    popCapBonus: popRank * 8,
    cooldownMult: cdRank === 2 ? 0.78 : cdRank === 1 ? 0.88 : 1.0,
    extraArmor: ultRank > 0 && faction === 'shu' ? 12 : 0,
    cavalryAtkMult: ultRank > 0 && faction === 'wei' ? 1.25 : 1.0,
    rangedFireAtkMult: ultRank > 0 && faction === 'wu' ? 1.22 : 1.0,
    treasureRewardMult: ultRank > 0 && faction === 'wu' ? 1.4 : 1.0,
  };
}
