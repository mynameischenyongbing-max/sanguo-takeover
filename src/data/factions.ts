import type { FactionDef, FactionId, VisualFaction } from '../types';

export const WARLORD_COLOR = '#8C5A2B';
export const NEUTRAL_COLOR = '#7D7A74';

export const FACTIONS: Record<FactionId, FactionDef> = {
  shu: {
    id: 'shu',
    name: '蜀',
    color: '#3A9D5D',
    capitalName: '成都',
    personality: '仁厚、热血',
    tags: ['盾阵', '回复', '后期'],
    passiveName: '仁德之师',
    passiveDesc: '所有己方单位每秒回复 0.5% 最大生命',
    playable: true,
  },
  wei: {
    id: 'wei',
    name: '魏',
    color: '#2F5DA8',
    capitalName: '许昌',
    personality: '冷静、霸道',
    tags: ['远程', '控制', '经济'],
    passiveName: '霸业营建',
    passiveDesc: '非主城建筑建造时间 -20%；市集金产出 +20%',
    playable: true,
  },
  wu: {
    id: 'wu',
    name: '吴',
    color: '#C0392B',
    capitalName: '建业',
    personality: '张扬、锐利',
    tags: ['高速', '火攻', '攻城'],
    passiveName: '江东锐旅',
    passiveDesc: '全兵种行军速度普遍更快，善用火攻与速推',
    playable: true,
  },
  huang: {
    id: 'huang',
    name: '黄天余烬',
    color: '#7B4FA0',
    capitalName: '洛阳废墟',
    personality: '怨毒、疯狂',
    tags: ['亡灵', '消耗'],
    passiveName: '不死残卷',
    passiveDesc: '洛阳观星台地底苏醒的腐化黄巾军团',
    playable: false,
  },
};

export function getVisualFactionColor(vf: VisualFaction): string {
  if (vf === 'warlord') return WARLORD_COLOR;
  if (vf === 'neutral') return NEUTRAL_COLOR;
  return FACTIONS[vf].color;
}
