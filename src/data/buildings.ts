import type { BuildingDef, BuildingType } from '../types';

export const BUILDINGS: BuildingDef[] = [
  {
    id: 'market',
    name: '市集',
    costGold: 60,
    buildSeconds: 5,
    hp: 300,
    armor: 10,
    effect: '金产出 +4/s（魏 +20% → +4.8/s）',
  },
  {
    id: 'farm',
    name: '农田',
    costGold: 50,
    buildSeconds: 5,
    hp: 300,
    armor: 10,
    effect: '粮产出 +4/s，粮上限 +40，人口上限 +8',
  },
  {
    id: 'altar',
    name: '祭坛',
    costGold: 70,
    buildSeconds: 5,
    hp: 300,
    armor: 10,
    effect: '策产出 +2/s',
  },
  {
    id: 'tower',
    name: '箭塔',
    costGold: 50,
    buildSeconds: 6,
    hp: 350,
    armor: 10,
    effect: '自动攻击 145px 内敌军（攻 16，攻速 1.0/s）',
  },
];

export const BUILDING_MAP: Record<BuildingType, BuildingDef> = Object.fromEntries(
  BUILDINGS.map((b) => [b.id, b]),
) as Record<BuildingType, BuildingDef>;

export interface CityLevelSpec {
  hp: number;
  armor: number;
  popBonus: number;
  upgradeGold: number;
  upgradeFood: number;
  upgradeSeconds: number;
}

export const CAPITAL_LEVELS: Record<1 | 2 | 3, CityLevelSpec> = {
  1: { hp: 3000, armor: 25, popBonus: 0, upgradeGold: 120, upgradeFood: 40, upgradeSeconds: 10 },
  2: { hp: 4500, armor: 25, popBonus: 5, upgradeGold: 200, upgradeFood: 80, upgradeSeconds: 12 },
  3: { hp: 6000, armor: 25, popBonus: 10, upgradeGold: 0, upgradeFood: 0, upgradeSeconds: 0 },
};

export const TOWN_LEVELS: Record<1 | 2 | 3, CityLevelSpec> = {
  1: { hp: 800, armor: 15, popBonus: 0, upgradeGold: 80, upgradeFood: 0, upgradeSeconds: 8 },
  2: { hp: 1200, armor: 15, popBonus: 3, upgradeGold: 140, upgradeFood: 0, upgradeSeconds: 10 },
  3: { hp: 1600, armor: 15, popBonus: 6, upgradeGold: 0, upgradeFood: 0, upgradeSeconds: 0 },
};

export const TOWER_STATS = {
  hp: 350,
  armor: 10,
  atk: 16,
  attackSpeed: 1.0,
  range: 145,
  projectileSpeed: 320,
} as const;
