import type { FactionId, SpellDef } from '../types';

export const SPELLS: SpellDef[] = [
  {
    id: 'reinforce',
    name: '援军',
    faction: 'common',
    cost: 30,
    cooldown: 40,
    target: 'friendly_city',
    effect: '在该城召唤 4 名民兵（存在 30s 后消失，不占人口）',
    icon: '⚔',
  },
  {
    id: 'inspire',
    name: '鼓舞',
    faction: 'common',
    cost: 25,
    cooldown: 30,
    target: 'none',
    effect: '己方全体 10s 攻速 +20%、攻击 +20%',
    icon: '🥁',
  },
  {
    id: 'thunder',
    name: '落雷',
    faction: 'common',
    cost: 40,
    cooldown: 35,
    target: 'point',
    radius: 120,
    effect: '半径 120px 内敌方单位 80 伤害（对建筑 ×0.5）',
    icon: '⚡',
  },
  {
    id: 'heal',
    name: '回春',
    faction: 'common',
    cost: 30,
    cooldown: 40,
    target: 'point',
    radius: 150,
    effect: '半径 150px 内友军回复 30% 最大生命',
    icon: '✚',
  },
  {
    id: 'grace',
    name: '仁德之光',
    faction: 'shu',
    cost: 35,
    cooldown: 40,
    target: 'none',
    effect: '全体友军回复 20% 最大生命，并获得 8s 护盾（吸收 30 伤害）',
    icon: '✦',
  },
  {
    id: 'farm_order',
    name: '屯田令',
    faction: 'wei',
    cost: 20,
    cooldown: 60,
    target: 'none',
    effect: '立即获得 80 金，且 20s 内金收入 +30%',
    icon: '💰',
  },
  {
    id: 'fire_ships',
    name: '火船夜袭',
    faction: 'wu',
    cost: 40,
    cooldown: 40,
    target: 'point',
    radius: 180,
    effect: '半径 180px 内 5s 持续伤害，每秒 35（对建筑每秒 20）',
    icon: '🔥',
  },
];

export const FORBIDDEN_OBELISK_SPELL: SpellDef = {
  id: 'meteor',
  name: '天火陨星',
  faction: 'common',
  cost: 50,
  cooldown: 45,
  target: 'point',
  radius: 175,
  effect:
    '【奇门禁咒】占领奇门法坛(烽火台)或建2座石碑解锁：天火流星轰击175px内敌军145伤害（攻城105）并眩晕1.2s',
  icon: '☄',
};

export const SPELL_MAP: Record<string, SpellDef> = {
  ...Object.fromEntries(SPELLS.map((s) => [s.id, s])),
  meteor: FORBIDDEN_OBELISK_SPELL,
};

export function getFactionSpells(faction: FactionId): SpellDef[] {
  return SPELLS.filter((s) => s.faction === 'common' || s.faction === faction);
}
