// 核心数据与运行时类型定义（严格对齐施工文档第 6.3 节）

export type FactionId = 'shu' | 'wei' | 'wu' | 'huang';
export type PlayableFactionId = 'shu' | 'wei' | 'wu';
export type VisualFaction = FactionId | 'warlord' | 'neutral';
export type UnitClass =
  | 'shield'
  | 'spear'
  | 'bow'
  | 'cav'
  | 'mage'
  | 'siege'
  | 'unique'
  | 'hero'
  | 'militia';
export type NodeType = 'capital' | 'town' | 'tower_slot';
export type BuildingType = 'market' | 'farm' | 'altar' | 'tower';
export type Theme = 'plains' | 'river' | 'mountain' | 'ruins';
export type BiomeType = 'plains' | 'forest' | 'lake' | 'highland' | 'ruins';
export type LandmarkType = 'granary' | 'armory' | 'post_station' | 'beacon';
export type Owner = 'player' | 'enemy' | 'enemy2' | 'neutral';

export type GameScreenState =
  | 'menu'
  | 'campaign_select'
  | 'level_select'
  | 'dialogue'
  | 'playing'
  | 'paused'
  | 'result'
  | 'ending';

export interface FactionDef {
  id: FactionId;
  name: string;
  color: string;
  capitalName: string;
  personality: string;
  tags: string[];
  passiveName: string;
  passiveDesc: string;
  playable: boolean;
}

export type ArmoryTrack = 'infantry' | 'ranged' | 'cavalry';
export type ArmoryTierMap = Record<ArmoryTrack, 1 | 2 | 3>;

export interface UnitDef {
  id: string;
  name: string;
  faction: FactionId | 'militia';
  cls: UnitClass;
  costGold: number;
  costFood: number;
  pop: number;
  hp: number;
  atk: number;
  /** 浮动伤害下限（参照原版《城邦争霸》阵营方差设计） */
  atkMin?: number;
  /** 浮动伤害上限（参照原版《城邦争霸》巅峰伤害梯度） */
  atkMax?: number;
  /** 骑兵奔袭冲锋 / 长枪迎击首击爆发倍率 */
  chargeMult?: number;
  attackSpeed: number;
  range: number;
  speed: number;
  armor: number;
  buildingMult: number;
  buildSeconds: number;
  aoeRadius?: number;
  special?: string;
  desc?: string;
}

export interface HeroActiveDef {
  id: string;
  name: string;
  cost: number;
  cooldown: number;
  target: 'self' | 'point' | 'none';
  radius?: number;
  effect: string;
}

export interface HeroDef {
  id: string;
  name: string;
  faction: FactionId;
  hp: number;
  atk: number;
  attackSpeed: number;
  range: number;
  speed: number;
  armor: number;
  buildingMult: number;
  passive: string;
  active: HeroActiveDef;
  appearance: string;
  quotes: string[];
  unlockLevel?: string;
}

export interface SpellDef {
  id: string;
  name: string;
  faction: 'common' | FactionId;
  cost: number;
  cooldown: number;
  target: 'none' | 'point' | 'friendly_city';
  radius?: number;
  effect: string;
  icon?: string;
}

export interface BuildingDef {
  id: BuildingType;
  name: string;
  costGold: number;
  buildSeconds: number;
  hp: number;
  armor: number;
  effect: string;
}

export interface TerrainZoneDef {
  type: BiomeType;
  x: number;
  y: number;
  rx: number;
  ry: number;
  rotation?: number;
  label?: string;
}

export interface RiverPathDef {
  points: Array<{ x: number; y: number }>;
  width: number;
  corrupted?: boolean;
}

export interface RoadClearingDef {
  x: number;
  y: number;
  rx: number;
  ry: number;
  rotation?: number;
  label?: string;
  kind?: 'field' | 'camp' | 'ford' | 'plaza';
}

/** 路旁守卫军饷宝箱（致敬原版食人魔财宝：清卫拾取可逆转兵力与经济劣势） */
export interface TreasureDef {
  id: string;
  x: number;
  y: number;
  rewardType: 'gold' | 'food' | 'strategy';
  amount: number;
  guards: number;
  label: string;
}

export interface TreasureChestState {
  def: TreasureDef;
  opened: boolean;
  openedBy: Owner | null;
}

export type WorldMapBiome =
  | 'plains'
  | 'forest'
  | 'river'
  | 'mountain'
  | 'highland'
  | 'snow'
  | 'ruins';

/** 九州大舆图疆域区块定义（16 关无缝拼接成完整大陆） */
export interface WorldProvinceDef {
  levelId: string;
  campaign: 'shu' | 'wei' | 'wu' | 'true';
  regionName: string;
  title: string;
  biome: WorldMapBiome;
  polygon: Array<[number, number]>;
  center: [number, number];
  /** 迷你战场地貌透视渲染的内部包络框 */
  miniBounds: { x: number; y: number; w: number; h: number };
  lore: string;
}

/** 相邻两关共享的边境据点与跨关驰道（致敬原版隐藏地图共址细节） */
export interface SharedFrontierDef {
  id: string;
  levelA: string;
  nodeA: string;
  strongholdA: string;
  levelB: string;
  nodeB: string;
  strongholdB: string;
  roadName: string;
  lore: string;
  /** 在九州大舆图（860×470）上的精确共址交点坐标 */
  worldPos: [number, number];
  /** 是否为跨势力地理共址彩蛋 */
  crossCampaign?: boolean;
}

/** 单关战场延伸至地图边界的跨关古驿道与木牌界碑 */
export interface BorderExitDef {
  id: string;
  frontierId: string;
  fromNodeId: string;
  targetLevelId: string;
  targetLevelName: string;
  targetRegionName: string;
  targetBiome: WorldMapBiome;
  roadName: string;
  sharedStrongholdText: string;
  signLabel: string;
  dx: number;
  dy: number;
  crossCampaign?: boolean;
}

export type DecreeBranch = 'military' | 'economy' | 'tactics';

export interface DecreeDef {
  id: string;
  name: string;
  branch: DecreeBranch;
  tier: 1 | 2 | 3;
  maxRank: number;
  costPerRank: number;
  requires?: string;
  icon: string;
  desc: string;
  rankSummary: string[];
}

export interface MapNodeDef {
  id: string;
  type: NodeType;
  x: number;
  y: number;
  near?: string;
  owner: Owner;
  name?: string;
  landmark?: LandmarkType;
}

export interface MapTemplateDef {
  id: string;
  name: string;
  theme: Theme;
  worldWidth: number;
  worldHeight: number;
  directionTag: string;
  terrainSummary: string;
  zones: TerrainZoneDef[];
  rivers?: RiverPathDef[];
  /** 道路沿线局部空旷战区（部队可自由展开阵型交战） */
  clearings?: RoadClearingDef[];
  /** 路旁由守军看守的高价值军饷宝箱 */
  treasures?: TreasureDef[];
  nodes: MapNodeDef[];
  edges: [string, string][];
}

export interface LevelDef {
  id: string;
  campaign: 'shu' | 'wei' | 'wu' | 'true';
  index: number;
  name: string;
  template: string;
  theme: Theme;
  enemyFaction: FactionId;
  enemyRoster: string[];
  /** 三国混战关卡的第二敌对势力（与玩家及 enemyFaction 互相敌对、彼此进攻） */
  enemyFaction2?: FactionId;
  enemyRoster2?: string[];
  /** 第一敌对势力城防与领军将领 ID */
  enemyHeroes?: string[];
  /** 第二敌对势力城防与领军将领 ID */
  enemyHeroes2?: string[];
  /** 是否为三国三方混战关卡 */
  threeWay?: boolean;
  difficulty: number;
  firstWave: number;
  waveInterval: number;
  waveSize: number;
  startGold: number;
  startFood: number;
  startStrategy: number;
  enemyCapitalLevel: number;
  parTime: number;
  unlockUnits?: string[];
  unlockHero?: string;
  enemyBoss?: string;
  visualEnemyFaction?: FactionId | 'warlord';
  /** 关卡专属战略机制标签与说明（远征限兵 / 夺宝奇兵 / 三国混战 / 围攻王都等） */
  tacticalTag?: string;
  tacticalRule?: string;
  /** 远征补给受限关卡的初始人口上限偏移（如 -6，逼迫玩家抢农田或配条令破局） */
  popCapDelta?: number;
  /** 孙刘同盟机制：true 时第二势力 (cap_c / enemy2) 作为玩家友军 AI 并肩作战，攻破主敌 cap_b 即获胜 */
  allySide2?: boolean;
  /** 诸侯合围机制：true 时敌方两国结成同盟一致讨伐玩家，彼此不互攻 */
  coalitionVsPlayer?: boolean;
  /** 北疆冰雪山岭地貌（如曹魏北征河北/白狼山，渲染积雪寒松与冰封崖壁） */
  snowTheme?: boolean;
}

export interface StoryDef {
  intro: string[];
  opening: string[];
  mid: string[];
  win: string;
  lose: string;
  ending?: string;
}

export interface EventDef {
  id: string;
  name: string;
  category: '天时' | '人和' | '战事';
  weight: number;
  effect: string;
  duration: number;
  text: string;
}

export interface SaveData {
  version: 1;
  stars: Record<string, number>;
  unlockedUnits: Record<string, string[]>;
  unlockedHeroes: Record<string, string[]>;
  trueEndingUnlocked: boolean;
  /** 局外「军政条令」兵法科技树配点（id -> 等级） */
  decrees: Record<string, number>;
  settings: { speed: 1 | 2 | 3; muted: boolean; devMode?: boolean };
}

export interface BattleResult {
  victory: boolean;
  levelId: string;
  elapsed: number;
  parTime: number;
  capitalHpRatio: number;
  stars: number;
  newlyUnlockedHero?: string;
  newlyUnlockedUnits: string[];
  campaignCompleted?: 'shu' | 'wei' | 'wu' | 'true';
  trueEndingJustUnlocked: boolean;
}

export interface TargetingState {
  kind: 'spell' | 'hero';
  id: string;
  name: string;
  target: 'point' | 'friendly_city';
  radius: number;
}

export interface ToastMessage {
  id: number;
  title: string;
  text: string;
  category?: '天时' | '人和' | '战事' | '提示';
  remaining: number;
}

export interface DialogueSession {
  mode: 'opening' | 'mid';
  intro?: string;
  lines: string[];
  index: number;
}

export interface ActiveEffectVisual {
  id: number;
  kind:
    | 'lightning'
    | 'fire'
    | 'ice'
    | 'heal'
    | 'slash'
    | 'roar'
    | 'charge'
    | 'drop'
    | 'grace'
    | 'inspire'
    | 'boss_bolt'
    | 'impact'
    | 'melee_arc'
    | 'spear_thrust';
  x: number;
  y: number;
  radius: number;
  angle?: number;
  color: string;
  duration: number;
  elapsed: number;
}

export interface FloatingTextVisual {
  id: number;
  x: number;
  y: number;
  text: string;
  color: string;
  scale: number;
  vy: number;
  elapsed: number;
  duration: number;
}

export interface ParticleVisual {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  color: string;
  gravity: number;
  elapsed: number;
  duration: number;
  kind: 'spark' | 'dust' | 'smoke' | 'debris' | 'ember' | 'petal';
}

export interface ActiveZoneEffect {
  id: number;
  kind: 'zhuge_lightning' | 'guo_jia_ice' | 'zhou_yu_fire' | 'fire_ships';
  owner: Owner;
  x: number;
  y: number;
  radius: number;
  remaining: number;
  tickInterval: number;
  tickTimer: number;
  damagePerTick: number;
  buildingDamagePerTick?: number;
  freezeDuration?: number;
  sourceHeroId?: string;
  isFire?: boolean;
}
