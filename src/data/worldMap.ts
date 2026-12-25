import type {
  BorderExitDef,
  SaveData,
  SharedFrontierDef,
  WorldProvinceDef,
} from '../types';
import { LEVEL_MAP } from './levels';
import { MAP_TEMPLATE_MAP } from './maps';

export const WORLD_MAP_WIDTH = 860;
export const WORLD_MAP_HEIGHT = 470;

/**
 * 九州大舆图 16 块无缝接壤疆域（共享顶点网格，零缝隙环绕中央洛阳环形皇城）
 * - 左/西南翼：蜀汉五关（桃园碧岛 → 镜湖 → 新野 → 长坂 → 益州 → 洛阳西/西南门）
 * - 北/东北翼：曹魏五关（陈留 → 官渡 → 河北雪岭 → 荆北前哨 → 中原许昌 → 洛阳北/东北门）
 * - 东/东南翼：东吴五关（江东半岛 → 庐江大泽 → 赤壁大江 → 荆南山隘 → 建业王畿 → 洛阳东/东南门）
 * - 正中核心：司隶·洛阳（黄天余烬环形古垣）
 */
export const WORLD_PROVINCES: WorldProvinceDef[] = [
  // ================= 蜀 · 仁德之师 =================
  {
    levelId: 'shu_1',
    campaign: 'shu',
    regionName: '幽州·桃园',
    title: '桃园起兵',
    biome: 'plains',
    polygon: [
      [74, 342],
      [132, 314],
      [204, 326],
      [216, 384],
      [164, 424],
      [96, 412],
      [66, 378],
    ],
    center: [142, 368],
    miniBounds: { x: 96, y: 332, w: 94, h: 66 },
    lore: '桃花盛开的西南沃野浮屿，一道石桥向北贯通涿郡镜湖官道。',
  },
  {
    levelId: 'shu_2',
    campaign: 'shu',
    regionName: '涿郡·镜湖',
    title: '涿郡剿匪',
    biome: 'river',
    polygon: [
      [78, 206],
      [176, 178],
      [224, 198],
      [224, 212],
      [228, 282],
      [188, 304],
      [122, 298],
      [74, 258],
    ],
    center: [152, 244],
    miniBounds: { x: 96, y: 204, w: 112, h: 78 },
    lore: '碧波镜湖横亘东西，湖心铁洲扼守南北渡口与幽涿粮道。',
  },
  {
    levelId: 'shu_3',
    campaign: 'shu',
    regionName: '荆北·新野',
    title: '新野筑城',
    biome: 'mountain',
    polygon: [
      [228, 282],
      [224, 212],
      [316, 230],
      [334, 312],
      [282, 368],
      [226, 356],
    ],
    center: [274, 292],
    miniBounds: { x: 234, y: 238, w: 84, h: 102 },
    lore: '群山环谷之隘，南通荆南东吴界、北接长坂大江烽台。',
  },
  {
    levelId: 'shu_4',
    campaign: 'shu',
    regionName: '襄阳·长坂',
    title: '长坂突围',
    biome: 'river',
    polygon: [
      [184, 134],
      [274, 122],
      [342, 160],
      [316, 230],
      [224, 212],
      [224, 198],
      [176, 178],
    ],
    center: [256, 176],
    miniBounds: { x: 206, y: 140, w: 108, h: 70 },
    lore: '沧澜水网纵横交错，与曹魏荆州走廊隔水相望、兵锋直抵益州。',
  },
  {
    levelId: 'shu_5',
    campaign: 'shu',
    regionName: '蜀中·益州',
    title: '益州定鼎',
    biome: 'forest',
    polygon: [
      [342, 160],
      [388, 186],
      [368, 228],
      [384, 272],
      [334, 312],
      [316, 230],
    ],
    center: [348, 234],
    miniBounds: { x: 320, y: 186, w: 56, h: 98 },
    lore: '苍林险道与沃野交汇，由此向东直抵洛阳古垣西南乾门。',
  },

  // ================= 魏 · 霸业之师 =================
  {
    levelId: 'wei_1',
    campaign: 'wei',
    regionName: '兖州·陈留',
    title: '陈留起兵',
    biome: 'plains',
    polygon: [
      [176, 72],
      [252, 52],
      [322, 74],
      [312, 124],
      [274, 122],
      [184, 134],
      [156, 102],
    ],
    center: [242, 92],
    miniBounds: { x: 182, y: 66, w: 118, h: 52 },
    lore: '中原西北义兵首起之地，东接官渡黄河、南俯汉水荆北。',
  },
  {
    levelId: 'wei_2',
    campaign: 'wei',
    regionName: '豫北·官渡',
    title: '官渡对峙',
    biome: 'river',
    polygon: [
      [322, 74],
      [428, 52],
      [484, 92],
      [454, 138],
      [372, 136],
      [312, 124],
    ],
    center: [398, 96],
    miniBounds: { x: 334, y: 68, w: 126, h: 58 },
    lore: '黄河古渡扼守南北粮道，西承陈留、东启河北幽燕雪岭。',
  },
  {
    levelId: 'wei_3',
    campaign: 'wei',
    regionName: '冀州·河北',
    title: '河北平定',
    biome: 'snow',
    polygon: [
      [484, 92],
      [558, 52],
      [668, 66],
      [716, 128],
      [642, 168],
      [604, 194],
      [554, 152],
      [454, 138],
    ],
    center: [586, 114],
    miniBounds: { x: 506, y: 72, w: 158, h: 78 },
    lore: '北疆寒岭霜松苍茫，邺城高壁俯瞰整个黄淮中原与江东海疆。',
  },
  {
    levelId: 'wei_4',
    campaign: 'wei',
    regionName: '汉水·荆州',
    title: '荆州进军',
    biome: 'highland',
    polygon: [
      [274, 122],
      [312, 124],
      [372, 136],
      [388, 186],
      [342, 160],
    ],
    center: [344, 150],
    miniBounds: { x: 306, y: 128, w: 72, h: 44 },
    lore: '汉水北岸要冲，与长坂水网、许昌驰道三线交错的战略腰眼。',
  },
  {
    levelId: 'wei_5',
    campaign: 'wei',
    regionName: '许昌·中原',
    title: '中原一统',
    biome: 'highland',
    polygon: [
      [372, 136],
      [454, 138],
      [554, 152],
      [604, 194],
      [502, 232],
      [486, 188],
      [435, 170],
      [388, 186],
    ],
    center: [498, 172],
    miniBounds: { x: 432, y: 142, w: 128, h: 48 },
    lore: '虎豹铁骑驰骋的九州腹心，南临洛阳北阙、东南直逼建业江北。',
  },

  // ================= 吴 · 江东之师 =================
  {
    levelId: 'wu_1',
    campaign: 'wu',
    regionName: '吴郡·江东',
    title: '江东起事',
    biome: 'plains',
    polygon: [
      [642, 168],
      [716, 128],
      [784, 182],
      [776, 266],
      [696, 286],
      [634, 244],
    ],
    center: [712, 214],
    miniBounds: { x: 654, y: 168, w: 112, h: 90 },
    lore: '曲阿水乡翠林密布，东吴水师由此顺江启航、西指庐江建业。',
  },
  {
    levelId: 'wu_2',
    campaign: 'wu',
    regionName: '皖江·庐江',
    title: '庐江初战',
    biome: 'river',
    polygon: [
      [634, 244],
      [696, 286],
      [748, 344],
      [674, 404],
      [588, 378],
      [568, 304],
    ],
    center: [652, 326],
    miniBounds: { x: 590, y: 280, w: 124, h: 92 },
    lore: '江雾弥漫的皖江双湖，西连赤壁大江、北通建业水军大营。',
  },
  {
    levelId: 'wu_3',
    campaign: 'wu',
    regionName: '赤壁·大江',
    title: '赤壁火攻',
    biome: 'river',
    polygon: [
      [466, 336],
      [568, 304],
      [588, 378],
      [514, 424],
      [428, 412],
      [418, 356],
    ],
    center: [502, 368],
    miniBounds: { x: 444, y: 330, w: 118, h: 74 },
    lore: '赤壁高崖俯瞰千里江涛，东风借火焚连营，西可直入荆南。',
  },
  {
    levelId: 'wu_4',
    campaign: 'wu',
    regionName: '南郡·荆南',
    title: '荆州争夺',
    biome: 'mountain',
    polygon: [
      [334, 312],
      [384, 272],
      [435, 286],
      [466, 336],
      [418, 356],
      [368, 408],
      [282, 368],
    ],
    center: [374, 340],
    miniBounds: { x: 326, y: 294, w: 108, h: 86 },
    lore: '蜀吴必争之荆襄南麓，西北接新野山隘、北望洛阳南门。',
  },
  {
    levelId: 'wu_5',
    campaign: 'wu',
    regionName: '扬州·建业',
    title: '建业称王',
    biome: 'forest',
    polygon: [
      [502, 232],
      [604, 194],
      [642, 168],
      [634, 244],
      [568, 304],
      [466, 336],
      [435, 286],
      [482, 274],
    ],
    center: [554, 260],
    miniBounds: { x: 492, y: 214, w: 124, h: 86 },
    lore: '虎踞龙盘的江南王畿，大军渡江向西直扣洛阳东陵古塞。',
  },

  // ================= 终章 · 洛阳环形焦土皇城 =================
  {
    levelId: 'true_1',
    campaign: 'true',
    regionName: '司隶·洛阳',
    title: '黄天余烬',
    biome: 'ruins',
    polygon: [
      [435, 170],
      [486, 188],
      [502, 232],
      [482, 274],
      [435, 286],
      [384, 272],
      [368, 228],
      [388, 186],
    ],
    center: [435, 228],
    miniBounds: { x: 382, y: 184, w: 106, h: 88 },
    lore: '东汉旧都环形古垣，蜀魏吴三路官道于此汇流，观星台下黑气翻涌。',
  },
];

export const WORLD_PROVINCE_MAP: Record<string, WorldProvinceDef> =
  Object.fromEntries(WORLD_PROVINCES.map((p) => [p.levelId, p]));

/**
 * 18 处跨关「共享边关据点 & 贯通驰道」（直接致敬原版相邻关卡边境据点实为同一座城池的巧思！）
 * - 15 条三线战役主干驰道
 * - 3 条跨势力地理共址彩蛋（荆北新野↔荆南南郡 / 长坂↔荆州汉水 / 许昌中原↔建业扬州）
 */
export const SHARED_FRONTIERS: SharedFrontierDef[] = [
  // ---- 蜀线贯通 ----
  {
    id: 'fr_shu_1_2',
    levelA: 'shu_1',
    nodeA: 'cap_b',
    strongholdA: '北岭寨·东北门',
    levelB: 'shu_2',
    nodeB: 'cap_a',
    strongholdB: '北津渡·西北营',
    roadName: '幽涿石桥古驿道',
    lore: '桃园东北端的「北岭寨」与涿郡西北端的「北津渡」仅一桥之隔，正是同一条北行驿道的上下两段！',
    worldPos: [164, 308],
  },
  {
    id: 'fr_shu_2_3',
    levelA: 'shu_2',
    nodeA: 'cap_b',
    strongholdA: '东南水乡埠口',
    levelB: 'shu_3',
    nodeB: 'cap_a',
    strongholdB: '新野南谷大营',
    roadName: '镜湖入荆谷道',
    lore: '双镜渡口东南出城官道直入新野南谷，两关战场由此首尾相接。',
    worldPos: [226, 254],
  },
  {
    id: 'fr_shu_3_4',
    levelA: 'shu_3',
    nodeA: 't7',
    strongholdA: '北巅烽台',
    levelB: 'shu_4',
    nodeB: 'cap_a',
    strongholdB: '长坂东岸营',
    roadName: '荆北烽火驰道',
    lore: '新野北端的「北巅烽台」与长坂东岸高崖上的「赤壁烽台」遥相呼应，实为同一条江北山脊防线！',
    worldPos: [272, 222],
  },
  {
    id: 'fr_shu_4_5',
    levelA: 'shu_4',
    nodeA: 'cap_b',
    strongholdA: '长坂西北寨门',
    levelB: 'shu_5',
    nodeB: 'cap_a',
    strongholdB: '益州西门大寨',
    roadName: '入蜀栈道官道',
    lore: '突破长坂西岸后沿栈道西进，即抵益州通衢西门堡。',
    worldPos: [328, 198],
  },
  {
    id: 'fr_shu_5_true',
    levelA: 'shu_5',
    nodeA: 'cap_b',
    strongholdA: '东北王城高台道',
    levelB: 'true_1',
    nodeB: 'cap_a',
    strongholdB: '洛阳·西南乾门营',
    roadName: '蜀汉北伐洛阳驰道',
    lore: '益州东北通衢驰道直抵洛阳古垣西南乾门——三路合围之西翼动脉！',
    worldPos: [376, 250],
  },

  // ---- 魏线贯通 ----
  {
    id: 'fr_wei_1_2',
    levelA: 'wei_1',
    nodeA: 'cap_b',
    strongholdA: '陈留东北官道',
    levelB: 'wei_2',
    nodeB: 'cap_a',
    strongholdB: '官渡西岸大营',
    roadName: '陈留官渡粮道',
    lore: '陈留东北起兵驿道一路向东，直通官渡西岸渡口。',
    worldPos: [317, 98],
  },
  {
    id: 'fr_wei_2_3',
    levelA: 'wei_2',
    nodeA: 't4',
    strongholdA: '官渡高岭关',
    levelB: 'wei_3',
    nodeB: 'cap_a',
    strongholdB: '河北南谷营',
    roadName: '渡河北伐冀州道',
    lore: '官渡东北「高岭关」与河北南端山隘同属太行古道，攻克高岭即可长驱直入冀州！',
    worldPos: [470, 114],
  },
  {
    id: 'fr_wei_3_4',
    levelA: 'wei_3',
    nodeA: 'cap_b',
    strongholdA: '冀州西岭关',
    levelB: 'wei_4',
    nodeB: 'cap_a',
    strongholdB: '汉水东岸营',
    roadName: '南征汉水驰道',
    lore: '平定河北后大军沿太行西麓南下，直指汉水荆州走廊。',
    worldPos: [380, 136],
  },
  {
    id: 'fr_wei_4_5',
    levelA: 'wei_4',
    nodeA: 'cap_b',
    strongholdA: '荆北北寨门',
    levelB: 'wei_5',
    nodeB: 'cap_a',
    strongholdB: '中原西门大营',
    roadName: '许昌回师铁道',
    lore: '荆北高台铁岭直连许昌中原通衢，粮草铁骑旦夕可至。',
    worldPos: [382, 164],
  },
  {
    id: 'fr_wei_5_true',
    levelA: 'wei_5',
    nodeA: 'cap_b',
    strongholdA: '中原北松关',
    levelB: 'true_1',
    nodeB: 't5',
    strongholdB: '洛阳·北阙烽台',
    roadName: '曹魏南指北阙御道',
    lore: '中原通衢的「北松关」南连洛阳古垣「北阙烽台」——三路合围之北翼动脉！',
    worldPos: [454, 178],
  },

  // ---- 吴线贯通 ----
  {
    id: 'fr_wu_1_2',
    levelA: 'wu_1',
    nodeA: 'cap_b',
    strongholdA: '江东曲阿水埠',
    levelB: 'wu_2',
    nodeB: 'cap_a',
    strongholdB: '庐江北津渡',
    roadName: '江东庐江水驿',
    lore: '曲阿水乡官道向南弯入皖江大泽，直连庐江北津渡口。',
    worldPos: [666, 266],
  },
  {
    id: 'fr_wu_2_3',
    levelA: 'wu_2',
    nodeA: 'cap_b',
    strongholdA: '庐江西南水寨',
    levelB: 'wu_3',
    nodeB: 'cap_a',
    strongholdB: '赤壁江东大寨',
    roadName: '溯江赤壁水路',
    lore: '庐江水寨出港溯江而上，正抵赤壁东岸江东大寨！',
    worldPos: [578, 340],
  },
  {
    id: 'fr_wu_3_4',
    levelA: 'wu_3',
    nodeA: 'cap_c',
    strongholdA: '乌林西南水口',
    levelB: 'wu_4',
    nodeB: 'cap_a',
    strongholdB: '南郡谷口大寨',
    roadName: '赤壁西进荆南道',
    lore: '赤壁火攻得手后沿乌林西进，即叩开荆南群山谷口。',
    worldPos: [442, 346],
  },
  {
    id: 'fr_wu_4_5',
    levelA: 'wu_4',
    nodeA: 'cap_c',
    strongholdA: '东崖枫岭关',
    levelB: 'wu_5',
    nodeB: 'cap_b',
    strongholdB: '建业西林屯道',
    roadName: '荆扬沿江铁运道',
    lore: '荆州东崖山道连通江南西林屯，两关共享沿江铁运走廊。',
    worldPos: [450, 310],
  },
  {
    id: 'fr_wu_5_true',
    levelA: 'wu_5',
    nodeA: 'cap_a',
    strongholdA: '建业江北高台',
    levelB: 'true_1',
    nodeB: 't8',
    strongholdB: '洛阳·东陵古塞',
    roadName: '东吴北上东陵驰道',
    lore: '建业跨江北上的官道直抵洛阳「东陵古塞」——三路合围之东南动脉！',
    worldPos: [492, 254],
  },

  // ---- 3 处跨势力地理共址彩蛋（像原版第3/5、第4/7关那样跨越篇章共享同一座城！） ----
  {
    id: 'fr_cross_jingzhou',
    levelA: 'shu_3',
    nodeA: 't3',
    strongholdA: '新野·东麓铁坊',
    levelB: 'wu_4',
    nodeB: 't2',
    strongholdB: '荆南·竹径驿',
    roadName: '荆襄山隘共址古关',
    lore: '【隐藏彩蛋】蜀线「新野筑城」东南与吴线「荆州争夺」西北实为同一座荆襄边关！攻克任意一方皆可为另一方打通后勤驰道。',
    worldPos: [308, 340],
    crossCampaign: true,
  },
  {
    id: 'fr_cross_hanshui',
    levelA: 'shu_4',
    nodeA: 't3',
    strongholdA: '长坂·北岸烽台',
    levelB: 'wei_4',
    nodeB: 'cap_c',
    strongholdB: '汉水·南岸伏营',
    roadName: '汉水渡口共址桥头',
    lore: '【隐藏彩蛋】蜀线「长坂突围」与魏线「荆州进军」隔汉水相望，两岸渡口在九州大舆图上严丝合缝！',
    worldPos: [308, 142],
    crossCampaign: true,
  },
  {
    id: 'fr_cross_huaihe',
    levelA: 'wei_5',
    nodeA: 'cap_c',
    strongholdA: '中原·东南澄湖港',
    levelB: 'wu_5',
    nodeB: 'cap_c',
    strongholdB: '建业·东林烽台道',
    roadName: '江淮水陆共址津口',
    lore: '【隐藏彩蛋】魏线「中原一统」东南湖港与吴线「建业称王」北岸津口本为同一江淮要津！',
    worldPos: [554, 212],
    crossCampaign: true,
  },
];

/**
 * 各模板外缘节点的自然出界方向（避开其他城池与水域，直出最近地图边界）
 */
const TEMPLATE_NODE_EXIT_DIR: Record<
  string,
  Record<string, { dx: number; dy: number }>
> = {
  A: {
    cap_a: { dx: -0.92, dy: 0.39 },
    cap_b: { dx: 0.94, dy: -0.34 },
    t2: { dx: 0.24, dy: 0.97 },
  },
  B: {
    cap_a: { dx: -0.92, dy: -0.39 },
    cap_b: { dx: 0.92, dy: 0.39 },
    t4: { dx: 0.36, dy: -0.93 },
  },
  C: {
    cap_a: { dx: 0, dy: 1 },
    cap_b: { dx: -0.94, dy: -0.34 },
    cap_c: { dx: 0.94, dy: -0.34 },
    t7: { dx: 0, dy: -1 },
    t2: { dx: -0.96, dy: 0.28 },
    t3: { dx: 0.96, dy: 0.28 },
  },
  D: {
    cap_a: { dx: 1, dy: 0 },
    cap_b: { dx: -0.94, dy: -0.34 },
    cap_c: { dx: -0.94, dy: 0.34 },
    t3: { dx: 0.06, dy: -0.99 },
  },
  E: {
    cap_a: { dx: -0.92, dy: 0.39 },
    cap_b: { dx: 0.92, dy: -0.39 },
    cap_c: { dx: 0.92, dy: 0.39 },
  },
  F: {
    cap_a: { dx: 0, dy: -1 },
    cap_b: { dx: -0.92, dy: 0.39 },
    cap_c: { dx: 0.92, dy: 0.39 },
  },
  G: {
    cap_a: { dx: -0.92, dy: 0.39 },
    t5: { dx: 0.06, dy: -0.99 },
    t8: { dx: 0.95, dy: 0.31 },
  },
};

/** 方向箭头图标辅助 */
function dirArrow(dx: number, dy: number): string {
  const ang = Math.atan2(dy, dx);
  const deg = ((ang * 180) / Math.PI + 360) % 360;
  if (deg >= 337.5 || deg < 22.5) return '→';
  if (deg < 67.5) return '↘';
  if (deg < 112.5) return '↓';
  if (deg < 157.5) return '↙';
  if (deg < 202.5) return '←';
  if (deg < 247.5) return '↖';
  if (deg < 292.5) return '↑';
  return '↗';
}

/**
 * 获取某关卡在战场上延伸出画布边界的全部跨关古驿道（自动对齐九州大舆图相邻关卡）
 */
export function getBorderExitsForLevel(levelId: string): BorderExitDef[] {
  const lv = LEVEL_MAP[levelId];
  if (!lv) return [];
  const tpl = MAP_TEMPLATE_MAP[lv.template];
  if (!tpl) return [];

  const exits: BorderExitDef[] = [];
  const usedNodes = new Set<string>();

  for (const fr of SHARED_FRONTIERS) {
    let fromNodeId: string | null = null;
    let targetLevelId: string | null = null;
    let myHold = '';
    let otherHold = '';

    if (fr.levelA === levelId) {
      fromNodeId = fr.nodeA;
      targetLevelId = fr.levelB;
      myHold = fr.strongholdA;
      otherHold = fr.strongholdB;
    } else if (fr.levelB === levelId) {
      fromNodeId = fr.nodeB;
      targetLevelId = fr.levelA;
      myHold = fr.strongholdB;
      otherHold = fr.strongholdA;
    } else {
      continue;
    }

    if (usedNodes.has(fromNodeId)) continue;
    const node = tpl.nodes.find((n) => n.id === fromNodeId);
    const targetLv = LEVEL_MAP[targetLevelId];
    const targetProv = WORLD_PROVINCE_MAP[targetLevelId];
    if (!node || !targetLv || !targetProv) continue;

    usedNodes.add(fromNodeId);
    const dirSpec = TEMPLATE_NODE_EXIT_DIR[tpl.id]?.[fromNodeId];
    let dx = dirSpec?.dx ?? 0;
    let dy = dirSpec?.dy ?? 0;
    if (dx === 0 && dy === 0) {
      // 兜底：朝最近地图边界延伸
      const toLeft = node.x;
      const toRight = tpl.worldWidth - node.x;
      const toTop = node.y;
      const toBottom = tpl.worldHeight - node.y;
      const minD = Math.min(toLeft, toRight, toTop, toBottom);
      if (minD === toLeft) dx = -1;
      else if (minD === toRight) dx = 1;
      else if (minD === toTop) dy = -1;
      else dy = 1;
    }
    const len = Math.hypot(dx, dy) || 1;
    dx /= len;
    dy /= len;

    const arrow = dirArrow(dx, dy);
    exits.push({
      id: `${fr.id}:${levelId}`,
      frontierId: fr.id,
      fromNodeId,
      targetLevelId,
      targetLevelName: targetLv.name,
      targetRegionName: targetProv.regionName,
      targetBiome: targetProv.biome,
      roadName: fr.roadName,
      sharedStrongholdText: `${myHold} ↔ ${otherHold}`,
      signLabel: `${arrow} ${targetProv.regionName.split('·')[1] ?? targetLv.name}`,
      dx,
      dy,
      crossCampaign: fr.crossCampaign,
    });
  }

  return exits;
}

/**
 * 射线求交：计算从城池出发沿 (dx, dy) 抵达地图边界的交点及木牌界碑落点
 */
export function computeBorderExitGeometry(
  nodeX: number,
  nodeY: number,
  dx: number,
  dy: number,
  worldW: number,
  worldH: number,
): {
  edgeX: number;
  edgeY: number;
  steleX: number;
  steleY: number;
  points: Array<{ x: number; y: number; halfWidth: number }>;
} {
  let tMax = 1e9;
  if (dx > 1e-4) tMax = Math.min(tMax, (worldW - nodeX) / dx);
  else if (dx < -1e-4) tMax = Math.min(tMax, -nodeX / dx);
  if (dy > 1e-4) tMax = Math.min(tMax, (worldH - nodeY) / dy);
  else if (dy < -1e-4) tMax = Math.min(tMax, -nodeY / dy);

  tMax = Math.max(85, Math.min(tMax, 420));
  const edgeX = Math.max(0, Math.min(worldW, nodeX + dx * tMax));
  const edgeY = Math.max(0, Math.min(worldH, nodeY + dy * tMax));

  // 微幅自然弯折控制点，保持与手绘曲道一致的有机感
  const perpX = -dy;
  const perpY = dx;
  const bend = Math.min(26, tMax * 0.11);
  const ctrlX = (nodeX + edgeX) * 0.5 + perpX * bend;
  const ctrlY = (nodeY + edgeY) * 0.5 + perpY * bend;

  const steps = 10;
  const points: Array<{ x: number; y: number; halfWidth: number }> = [];
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const inv = 1 - t;
    const x = inv * inv * nodeX + 2 * inv * t * ctrlX + t * t * edgeX;
    const y = inv * inv * nodeY + 2 * inv * t * ctrlY + t * t * edgeY;
    const halfWidth = 16.5 - t * 4.5;
    points.push({ x, y, halfWidth });
  }

  // 界碑木牌位置：放在路侧 58% 处，并确保远离城池与画布最边缘
  const midPt = points[Math.min(points.length - 1, 6)];
  const steleX = Math.max(66, Math.min(worldW - 66, midPt.x + perpX * 26));
  const steleY = Math.max(68, Math.min(worldH - 54, midPt.y + perpY * 22));

  return { edgeX, edgeY, steleX, steleY, points };
}

/**
 * 查询某关卡的所有相连邻域中，玩家已经收复（stars >= 1）的邻域关卡列表
 */
export function getConnectedConqueredNeighbors(
  levelId: string,
  save: SaveData,
): Array<{
  levelId: string;
  levelName: string;
  regionName: string;
  roadName: string;
  crossCampaign: boolean;
}> {
  const result: Array<{
    levelId: string;
    levelName: string;
    regionName: string;
    roadName: string;
    crossCampaign: boolean;
  }> = [];
  const seen = new Set<string>();

  for (const fr of SHARED_FRONTIERS) {
    const otherId =
      fr.levelA === levelId ? fr.levelB : fr.levelB === levelId ? fr.levelA : null;
    if (!otherId || seen.has(otherId)) continue;
    if ((save.stars[otherId] ?? 0) < 1) continue;
    const otherLv = LEVEL_MAP[otherId];
    const otherProv = WORLD_PROVINCE_MAP[otherId];
    if (!otherLv || !otherProv) continue;
    seen.add(otherId);
    result.push({
      levelId: otherId,
      levelName: otherLv.name,
      regionName: otherProv.regionName,
      roadName: fr.roadName,
      crossCampaign: !!fr.crossCampaign,
    });
  }

  return result;
}

/**
 * 「邻域驰道贯通」补给加成：每条已收复邻域的贯通官道为开局提供 +25金 +15粮（上限 3 条 = +75金 +45粮）
 */
export function computeNeighborSupplyBonus(
  levelId: string,
  save: SaveData,
): {
  neighbors: ReturnType<typeof getConnectedConqueredNeighbors>;
  goldBonus: number;
  foodBonus: number;
} {
  const neighbors = getConnectedConqueredNeighbors(levelId, save);
  const capped = Math.min(3, neighbors.length);
  return {
    neighbors,
    goldBonus: capped * 25,
    foodBonus: capped * 15,
  };
}
