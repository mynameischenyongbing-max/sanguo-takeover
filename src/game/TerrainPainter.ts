import type {
  BiomeType,
  BorderExitDef,
  MapTemplateDef,
  RiverPathDef,
  TerrainZoneDef,
  Theme,
  WorldMapBiome,
} from '../types';
import { LEVEL_MAP } from '../data/levels';
import {
  computeBorderExitGeometry,
  getBorderExitsForLevel,
} from '../data/worldMap';
import {
  findRiverBridgeSpots,
  getBiomeAt,
  isPointInRiver,
  isPointInZone,
  sampleEdgeCurveWithWidths,
  sampleRiverPolyline,
  type Point2D,
  type RiverBridgeSpot,
  type RoadSamplePoint,
} from './RoadGeometry';
import { Camera, HUD_TOP, STAGE_WIDTH, VIEW_HEIGHT } from './Camera';

function seededRand(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (Math.imul(1664525, s) + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function hashStr(str: string): number {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

interface SceneryItem {
  x: number;
  y: number;
  scale: number;
  variant: number;
  kind:
    | 'lush_tree'
    | 'ancient_pine'
    | 'peach_tree'
    | 'maple_tree'
    | 'bamboo'
    | 'shrub'
    | 'mountain_peak'
    | 'rock'
    | 'dead_tree'
    | 'broken_pillar'
    | 'haystack'
    | 'camp_prop';
}

export class TerrainPainter {
  private cacheKey = '';
  private staticCanvas: HTMLCanvasElement | null = null;
  private cachedBridges: RiverBridgeSpot[] = [];

  public drawBackground(
    ctx: CanvasRenderingContext2D,
    template: MapTemplateDef,
    theme: Theme,
    camera: Camera,
    elapsed: number,
    levelId = '',
  ): void {
    const key = `${levelId}:${template.id}:${theme}:${template.worldWidth}x${template.worldHeight}:v5`;
    if (this.cacheKey !== key || !this.staticCanvas) {
      this.bakeStaticTerrain(template, theme, levelId);
      this.cacheKey = key;
    }

    if (this.staticCanvas) {
      ctx.drawImage(
        this.staticCanvas,
        camera.x,
        camera.y,
        STAGE_WIDTH,
        VIEW_HEIGHT,
        0,
        HUD_TOP,
        STAGE_WIDTH,
        VIEW_HEIGHT,
      );
    }

    this.drawAmbientOverlay(ctx, template, theme, camera, elapsed, levelId);
  }

  private bakeStaticTerrain(
    template: MapTemplateDef,
    theme: Theme,
    levelId = '',
  ): void {
    if (typeof document === 'undefined') return;
    const W = template.worldWidth;
    const H = template.worldHeight;
    const off = document.createElement('canvas');
    off.width = W;
    off.height = H;
    const c = off.getContext('2d');
    if (!c) return;

    const rand = seededRand(hashStr(`${template.id}:${theme}:${levelId}:lush`) || 101);
    const isRuinsMap = theme === 'ruins';
    const isSnowStage = Boolean(levelId && LEVEL_MAP[levelId]?.snowTheme);

    // 1. 基底厚涂水粉地表 + 层次坡地（支持北疆幽燕雪岭风貌！）
    this.paintGroundBase(c, W, H, theme, rand, isSnowStage);

    // 2. 顶部远景国风青绿/覆雪群山天际线
    this.paintHorizonRidges(c, W, theme, isSnowStage);

    // 3. 分层绘制多地貌区（沃野农田、密林苔地、悬崖高台、废墟古砖）
    for (const z of template.zones) {
      if (z.type === 'plains') this.paintPlainsZone(c, z, rand);
      else if (z.type === 'ruins') this.paintRuinsZone(c, z, rand);
    }
    for (const z of template.zones) {
      if (z.type === 'forest') this.paintForestGround(c, z, isRuinsMap, rand);
    }
    for (const z of template.zones) {
      if (z.type === 'highland') this.paintHighlandPlateau(c, z, isRuinsMap, rand);
    }

    // 4. 蜿蜒江河与碧波湖泊（含岸滩卵石、芦苇、荷叶、画舫小舟）
    if (template.rivers) {
      for (const r of template.rivers) {
        this.paintCustomRiver(c, r, rand);
      }
    }
    for (const z of template.zones) {
      if (z.type === 'lake') {
        this.paintLakeZone(c, z, isRuinsMap, rand);
      }
    }

    // 5. 收集全部非等宽迂回曲道与桥梁点
    const nodeMap = new Map(template.nodes.map((n) => [n.id, n]));
    const allCurves: RoadSamplePoint[][] = [];
    this.cachedBridges = [];

    for (const [aId, bId] of template.edges) {
      const a = nodeMap.get(aId);
      const b = nodeMap.get(bId);
      if (!a || !b) continue;
      const pts = sampleEdgeCurveWithWidths(a, b, aId, bId, theme, 26, W, H, template);
      allCurves.push(pts);
      this.cachedBridges.push(...findRiverBridgeSpots(pts, template));
    }

    // 5.5 跨关古驿道（从边关据点延伸至画布边界，直观衔接九州大舆图相邻关卡！）
    const borderExits = levelId ? getBorderExitsForLevel(levelId) : [];
    const borderExitEntries: Array<{
      exit: BorderExitDef;
      geom: ReturnType<typeof computeBorderExitGeometry>;
    }> = [];
    const borderExitCurves: RoadSamplePoint[][] = [];
    for (const exit of borderExits) {
      const node = nodeMap.get(exit.fromNodeId);
      if (!node) continue;
      const geom = computeBorderExitGeometry(node.x, node.y, exit.dx, exit.dy, W, H);
      borderExitEntries.push({ exit, geom });
      borderExitCurves.push(geom.points);
      this.paintBorderBiomeBleed(c, geom.edgeX, geom.edgeY, exit.targetBiome, isRuinsMap);
    }
    const allRoadCurvesForClearance = [...allCurves, ...borderExitCurves];

    // 6. 平原耕地麦田块（避开道路、空旷战区、城池与水域）
    if (!isRuinsMap) {
      this.paintMeadowFarmPlots(c, template, allRoadCurvesForClearance, rand);
    }

    // 7. 湖心岛地基 & 城池夯土青石广场 & 局部空旷战区（校场/谷地/滩坪）
    for (const node of template.nodes) {
      if (node.type === 'tower_slot') continue;
      if (getBiomeAt(template, node.x, node.y) === 'lake') {
        this.paintIslandFoundation(c, node.x, node.y, isRuinsMap);
      } else {
        this.paintCityPlaza(c, node.x, node.y, node.type === 'capital', isRuinsMap);
      }
    }
    this.paintOpenClearings(c, template, theme, rand);

    // 8. 终章焦土裂隙、八卦魔纹与史诗环形洛阳古垣城墙（致敬原版首都围城格局）
    if (isRuinsMap) {
      this.paintRuinsCracks(c, W, H, rand);
      if (template.id === 'G') {
        this.paintImperialCapitalWallRing(c, template, allCurves);
      }
    }

    // 8.5 绘制延伸至画布外缘的跨关古驿道（自然融入主干古道）
    if (borderExitEntries.length > 0) {
      this.paintBorderExitRoads(c, borderExitEntries, theme);
    }

    // 9. 非等宽有机厚涂古道（宽处可列阵会战、窄处成山隘咽喉，与空旷战区浑然一体）
    this.paintWindingRoads(c, allCurves, theme, rand);

    // 10. 跨水 2.5D 汉风青石拱券朱栏虹桥（自动适配河面交角跨度与路宽）
    for (const br of this.cachedBridges) {
      this.paintChineseBridge(c, br, isRuinsMap);
    }

    // 11. 高密度 Y 深度排序立体树林集群、层叠峰岩、灌木花丛与三国战场小品（自动避让跨关界碑底座）
    const steleSpots = borderExitEntries.map(({ geom }) => ({
      x: geom.steleX,
      y: geom.steleY,
    }));
    this.paintDenseLushScenery(
      c,
      template,
      theme,
      allRoadCurvesForClearance,
      rand,
      steleSpots,
    );

    // 12. 雅致水墨地名水印
    this.paintZoneCalligraphyLabels(c, template, isRuinsMap);

    // 12.5 原版《城邦争霸》2.5D 浮空大陆四周悬崖峭壁边沿与云海深渊（跨关古驿道处自动留出石梁关口）
    this.paintFloatingCliffRim(
      c,
      W,
      H,
      theme,
      isSnowStage,
      borderExitEntries.map((e) => ({ x: e.geom.edgeX, y: e.geom.edgeY })),
    );

    // 13. 左上暖阳斜照光线 + 柔和宣纸边框暗角
    if (!isRuinsMap) {
      const sunGrad = c.createRadialGradient(260, -40, 80, 480, 160, Math.max(W, H) * 0.75);
      sunGrad.addColorStop(0, 'rgba(255, 246, 204, 0.14)');
      sunGrad.addColorStop(0.55, 'rgba(255, 238, 184, 0.04)');
      sunGrad.addColorStop(1, 'rgba(255, 238, 184, 0)');
      c.fillStyle = sunGrad;
      c.fillRect(0, 0, W, H);
    }

    const vignette = c.createLinearGradient(0, 0, 0, H);
    vignette.addColorStop(0, 'rgba(43, 30, 24, 0.14)');
    vignette.addColorStop(0.08, 'rgba(0, 0, 0, 0)');
    vignette.addColorStop(0.92, 'rgba(0, 0, 0, 0)');
    vignette.addColorStop(1, 'rgba(38, 26, 18, 0.22)');
    c.fillStyle = vignette;
    c.fillRect(0, 0, W, H);

    this.staticCanvas = off;
  }

  private paintGroundBase(
    c: CanvasRenderingContext2D,
    W: number,
    H: number,
    theme: Theme,
    rand: () => number,
    isSnowStage = false,
  ): void {
    const grad = c.createLinearGradient(0, 0, 0, H);
    if (isSnowStage) {
      grad.addColorStop(0, '#eef5fa');
      grad.addColorStop(0.38, '#dbe8f2');
      grad.addColorStop(0.76, '#c5d6e4');
      grad.addColorStop(1, '#aebfcf');
    } else if (theme === 'plains') {
      grad.addColorStop(0, '#c6e08b');
      grad.addColorStop(0.35, '#a4cc6e');
      grad.addColorStop(0.75, '#86b35a');
      grad.addColorStop(1, '#6a9647');
    } else if (theme === 'river') {
      grad.addColorStop(0, '#b3d792');
      grad.addColorStop(0.4, '#8ebd76');
      grad.addColorStop(0.8, '#73a261');
      grad.addColorStop(1, '#5d8c4f');
    } else if (theme === 'mountain') {
      grad.addColorStop(0, '#d3ba8a');
      grad.addColorStop(0.35, '#ba9d6b');
      grad.addColorStop(0.75, '#9d8253');
      grad.addColorStop(1, '#816840');
    } else {
      grad.addColorStop(0, '#36234a');
      grad.addColorStop(0.35, '#43304d');
      grad.addColorStop(0.72, '#3a2c38');
      grad.addColorStop(1, '#261d24');
    }
    c.fillStyle = grad;
    c.fillRect(0, 0, W, H);

    // 1. 柔和等距地形坡带（打破平面单调感）
    const hillCount = Math.round((W * H) / 17000);
    for (let i = 0; i < hillCount; i++) {
      const x = rand() * W;
      const y = 38 + rand() * (H - 76);
      const rx = 55 + rand() * 145;
      const ry = 22 + rand() * 54;
      c.save();
      c.fillStyle =
        theme === 'ruins'
          ? i % 2 === 0
            ? 'rgba(132, 72, 188, 0.14)'
            : 'rgba(18, 12, 22, 0.28)'
          : theme === 'mountain'
            ? i % 3 === 0
              ? 'rgba(242, 218, 162, 0.24)'
              : i % 3 === 1
                ? 'rgba(138, 152, 82, 0.18)'
                : 'rgba(108, 78, 42, 0.2)'
            : i % 3 === 0
              ? 'rgba(226, 245, 148, 0.28)'
              : i % 3 === 1
                ? 'rgba(122, 174, 78, 0.2)'
                : 'rgba(72, 122, 50, 0.18)';
      c.beginPath();
      c.ellipse(x, y, rx, ry, (rand() - 0.5) * 0.45, 0, Math.PI * 2);
      c.fill();
      c.restore();
    }

    // 2. 细腻水粉等高草坎线
    for (let t = 0; t < Math.floor(H / 165); t++) {
      const baseY = 105 + t * 165;
      c.save();
      c.strokeStyle =
        theme === 'ruins'
          ? 'rgba(128, 86, 160, 0.16)'
          : theme === 'mountain'
            ? 'rgba(246, 224, 174, 0.34)'
            : 'rgba(224, 246, 160, 0.34)';
      c.lineWidth = 4;
      c.beginPath();
      for (let x = 0; x <= W; x += 48) {
        const y = baseY - 2 + Math.sin(x * 0.0055 + t * 2.1) * 20;
        if (x === 0) c.moveTo(x, y);
        else c.lineTo(x, y);
      }
      c.stroke();

      c.strokeStyle =
        theme === 'ruins'
          ? 'rgba(22, 14, 26, 0.38)'
          : theme === 'mountain'
            ? 'rgba(108, 80, 44, 0.32)'
            : 'rgba(74, 118, 52, 0.3)';
      c.lineWidth = 2.6;
      c.beginPath();
      for (let x = 0; x <= W; x += 48) {
        const y = baseY + 2 + Math.sin(x * 0.0055 + t * 2.1) * 20;
        if (x === 0) c.moveTo(x, y);
        else c.lineTo(x, y);
      }
      c.stroke();
      c.restore();
    }

    // 3. 高密度手绘草叶簇、三叶草与山野碎花
    const tuftCount = Math.round((W * H) / 4800);
    for (let i = 0; i < tuftCount; i++) {
      const gx = 18 + rand() * (W - 36);
      const gy = 48 + rand() * (H - 76);
      if (theme === 'ruins') {
        c.fillStyle = i % 3 === 0 ? 'rgba(96, 76, 108, 0.4)' : 'rgba(26, 18, 30, 0.48)';
        c.beginPath();
        c.ellipse(gx, gy, 4 + rand() * 6, 2 + rand() * 2, rand(), 0, Math.PI * 2);
        c.fill();
      } else {
        this.drawGrassTuft(c, gx, gy, theme, rand);
      }
    }
  }

  private paintMeadowFarmPlots(
    c: CanvasRenderingContext2D,
    template: MapTemplateDef,
    curves: RoadSamplePoint[][],
    rand: () => number,
  ): void {
    // 在开阔平原/城镇周边铺设古风金黄麦田与篱笆，极大丰富视觉细节
    const W = template.worldWidth;
    const H = template.worldHeight;
    const plots: Array<{ x: number; y: number }> = [];
    const attempts = Math.round((W * H) / 42000);

    for (let i = 0; i < attempts; i++) {
      const x = 90 + rand() * (W - 180);
      const y = 90 + rand() * (H - 180);
      if (getBiomeAt(template, x, y) !== 'plains') continue;
      if (this.isNearRoadOrNode(x, y, template, curves, 108, 62)) continue;
      if (template.rivers?.some((r) => isPointInRiver(x, y, r, 45))) continue;
      if (template.zones.some((z) => z.type === 'lake' && isPointInZone(x, y, z, 1.18))) {
        continue;
      }
      if (plots.some((p) => Math.hypot(p.x - x, p.y - y) < 125)) continue;
      plots.push({ x, y });

      const pw = 54 + rand() * 34;
      const ph = 32 + rand() * 20;
      const ang = (rand() - 0.5) * 0.35;
      c.save();
      c.translate(x, y);
      c.rotate(ang);
      // 田埂泥土外框
      c.fillStyle = '#9a7a4b';
      c.strokeStyle = '#2b1e18';
      c.lineWidth = 1.8;
      c.beginPath();
      c.roundRect(-pw / 2 - 3, -ph / 2 - 3, pw + 6, ph + 6, 5);
      c.fill();
      c.stroke();

      // 金黄/翠绿交错麦浪条纹
      const isGolden = rand() > 0.35;
      c.fillStyle = isGolden ? '#dfc167' : '#96c660';
      c.beginPath();
      c.roundRect(-pw / 2, -ph / 2, pw, ph, 3);
      c.fill();

      c.strokeStyle = isGolden ? '#b8943a' : '#6c9c3d';
      c.lineWidth = 1.5;
      for (let fy = -ph / 2 + 5; fy < ph / 2 - 3; fy += 5.5) {
        c.beginPath();
        c.moveTo(-pw / 2 + 3, fy);
        c.lineTo(pw / 2 - 3, fy);
        c.stroke();
      }

      // 角落小草垛
      c.fillStyle = '#e5c158';
      c.strokeStyle = '#2b1e18';
      c.lineWidth = 1.4;
      c.beginPath();
      c.arc(pw / 2 - 7, -ph / 2 + 6, 6, Math.PI, 0);
      c.lineTo(pw / 2 - 1, -ph / 2 + 8);
      c.lineTo(pw / 2 - 13, -ph / 2 + 8);
      c.closePath();
      c.fill();
      c.stroke();
      c.restore();
    }
  }

  private paintCityPlaza(
    c: CanvasRenderingContext2D,
    x: number,
    y: number,
    isCapital: boolean,
    isRuins: boolean,
  ): void {
    const rx = isCapital ? 84 : 60;
    const ry = isCapital ? 48 : 35;
    c.save();
    c.translate(x, y + 6);

    // 1. 外圈夯土草地自然羽化过渡裙边
    const apron = c.createRadialGradient(0, 0, rx * 0.55, 0, 0, rx * 1.18);
    if (isRuins) {
      apron.addColorStop(0, 'rgba(72, 56, 86, 0.85)');
      apron.addColorStop(0.72, 'rgba(52, 38, 64, 0.52)');
      apron.addColorStop(1, 'rgba(38, 26, 48, 0)');
    } else {
      apron.addColorStop(0, 'rgba(218, 194, 146, 0.88)');
      apron.addColorStop(0.74, 'rgba(182, 154, 106, 0.52)');
      apron.addColorStop(1, 'rgba(148, 124, 82, 0)');
    }
    c.fillStyle = apron;
    c.beginPath();
    c.ellipse(0, 0, rx * 1.18, ry * 1.18, 0, 0, Math.PI * 2);
    c.fill();

    // 2. 2.5D 下缘青石台阶厚度暗边
    c.fillStyle = isRuins ? 'rgba(26, 16, 34, 0.55)' : 'rgba(66, 46, 28, 0.36)';
    c.beginPath();
    c.ellipse(1.5, 3, rx * 0.96, ry * 0.96, 0, 0, Math.PI * 2);
    c.fill();

    // 3. 青石瓮城广场主体石台（左上暖光渐变）
    const deckGrad = c.createLinearGradient(-rx, -ry, rx, ry);
    if (isRuins) {
      deckGrad.addColorStop(0, '#786685');
      deckGrad.addColorStop(0.55, '#5d4d68');
      deckGrad.addColorStop(1, '#473952');
    } else {
      deckGrad.addColorStop(0, '#e9d8b4');
      deckGrad.addColorStop(0.55, '#d5be92');
      deckGrad.addColorStop(1, '#b89e72');
    }
    c.fillStyle = deckGrad;
    c.strokeStyle = isRuins ? 'rgba(32, 20, 42, 0.72)' : 'rgba(58, 40, 26, 0.62)';
    c.lineWidth = 2;
    c.beginPath();
    c.ellipse(0, 0, rx * 0.95, ry * 0.95, 0, 0, Math.PI * 2);
    c.fill();
    c.stroke();

    // 4. 放射状错缝青石扇形砖缝 + 顶部暖白倒角高光
    const ringOuterX = rx * 0.91;
    const ringOuterY = ry * 0.91;
    const ringMidX = rx * 0.68;
    const ringMidY = ry * 0.68;
    c.strokeStyle = isRuins ? 'rgba(30, 18, 40, 0.45)' : 'rgba(84, 62, 38, 0.34)';
    c.lineWidth = 1.2;
    c.beginPath();
    c.ellipse(0, 0, ringMidX, ringMidY, 0, 0, Math.PI * 2);
    c.stroke();

    const sectors = isCapital ? 16 : 12;
    for (let i = 0; i < sectors; i++) {
      const a0 = (i / sectors) * Math.PI * 2;
      const a1 = ((i + 0.5) / sectors) * Math.PI * 2;
      c.beginPath();
      c.moveTo(Math.cos(a0) * ringMidX, Math.sin(a0) * ringMidY);
      c.lineTo(Math.cos(a0) * ringOuterX, Math.sin(a0) * ringOuterY);
      c.moveTo(Math.cos(a1) * (ringMidX * 0.42), Math.sin(a1) * (ringMidY * 0.42));
      c.lineTo(Math.cos(a1) * ringMidX, Math.sin(a1) * ringMidY);
      c.stroke();
    }

    // 左上弧顶石阶高光边
    c.strokeStyle = isRuins ? 'rgba(208, 174, 242, 0.32)' : 'rgba(255, 249, 232, 0.62)';
    c.lineWidth = 1.6;
    c.beginPath();
    c.ellipse(0, 0, rx * 0.92, ry * 0.92, 0, Math.PI * 0.92, Math.PI * 1.78);
    c.stroke();

    c.restore();
  }

  private paintPlainsZone(
    c: CanvasRenderingContext2D,
    z: TerrainZoneDef,
    rand: () => number,
  ): void {
    c.save();
    c.translate(z.x, z.y);
    c.rotate(z.rotation ?? 0);
    const g = c.createRadialGradient(-z.rx * 0.2, -z.ry * 0.2, 20, 0, 0, Math.max(z.rx, z.ry));
    g.addColorStop(0, 'rgba(222, 242, 146, 0.55)');
    g.addColorStop(0.65, 'rgba(168, 212, 112, 0.34)');
    g.addColorStop(1, 'rgba(142, 188, 96, 0)');
    c.fillStyle = g;
    c.beginPath();
    c.ellipse(0, 0, z.rx, z.ry, 0, 0, Math.PI * 2);
    c.fill();

    c.strokeStyle = 'rgba(164, 142, 74, 0.24)';
    c.lineWidth = 2;
    for (let i = -2; i <= 2; i++) {
      const fy = i * (z.ry * 0.24);
      const hw = z.rx * 0.52 * Math.sqrt(Math.max(0.1, 1 - (fy / z.ry) ** 2));
      c.beginPath();
      c.moveTo(-hw, fy);
      c.quadraticCurveTo(0, fy + (rand() - 0.5) * 14, hw, fy);
      c.stroke();
    }
    c.restore();
  }

  private paintForestGround(
    c: CanvasRenderingContext2D,
    z: TerrainZoneDef,
    isRuins: boolean,
    rand: () => number,
  ): void {
    c.save();
    c.translate(z.x, z.y);
    c.rotate(z.rotation ?? 0);
    const g = c.createRadialGradient(0, 0, 20, 0, 0, Math.max(z.rx, z.ry));
    if (isRuins) {
      g.addColorStop(0, 'rgba(52, 32, 60, 0.72)');
      g.addColorStop(0.7, 'rgba(40, 26, 46, 0.45)');
      g.addColorStop(1, 'rgba(40, 26, 46, 0)');
    } else {
      g.addColorStop(0, 'rgba(54, 112, 54, 0.65)');
      g.addColorStop(0.7, 'rgba(72, 130, 62, 0.38)');
      g.addColorStop(1, 'rgba(72, 130, 62, 0)');
    }
    c.fillStyle = g;
    c.beginPath();
    c.ellipse(0, 0, z.rx, z.ry, 0, 0, Math.PI * 2);
    c.fill();

    for (let i = 0; i < 18; i++) {
      const ang = rand() * Math.PI * 2;
      const r = Math.sqrt(rand()) * 0.76;
      const px = Math.cos(ang) * z.rx * r;
      const py = Math.sin(ang) * z.ry * r;
      c.fillStyle = isRuins ? 'rgba(20, 12, 26, 0.32)' : 'rgba(34, 72, 34, 0.24)';
      c.beginPath();
      c.ellipse(px, py, 24 + rand() * 28, 12 + rand() * 14, rand(), 0, Math.PI * 2);
      c.fill();
    }
    c.restore();
  }

  private paintHighlandPlateau(
    c: CanvasRenderingContext2D,
    z: TerrainZoneDef,
    isRuins: boolean,
    rand: () => number,
  ): void {
    c.save();
    c.translate(z.x, z.y);
    c.rotate(z.rotation ?? 0);

    c.fillStyle = 'rgba(32, 22, 14, 0.26)';
    c.beginPath();
    c.ellipse(6, 24, z.rx * 0.98, z.ry * 0.96, 0, 0, Math.PI * 2);
    c.fill();

    c.fillStyle = isRuins ? '#3b2d44' : '#8a6842';
    c.strokeStyle = '#2b1e18';
    c.lineWidth = 3;
    c.beginPath();
    c.ellipse(0, 16, z.rx * 0.95, z.ry * 0.93, 0, 0, Math.PI * 2);
    c.fill();
    c.stroke();

    c.strokeStyle = isRuins ? '#23192b' : '#583f26';
    c.lineWidth = 2;
    for (let a = 0.2; a <= Math.PI - 0.2; a += 0.18) {
      const bx = Math.cos(a) * z.rx * 0.94;
      const by = Math.sin(a) * z.ry * 0.92;
      c.beginPath();
      c.moveTo(bx, by);
      c.lineTo(bx + (rand() - 0.5) * 6, by + 15);
      c.stroke();
    }

    const topGrad = c.createLinearGradient(-z.rx * 0.5, -z.ry * 0.6, z.rx * 0.5, z.ry * 0.6);
    if (isRuins) {
      topGrad.addColorStop(0, '#5a4468');
      topGrad.addColorStop(1, '#3d2d48');
    } else {
      topGrad.addColorStop(0, '#e3ca95');
      topGrad.addColorStop(0.55, '#c8aa72');
      topGrad.addColorStop(1, '#a78854');
    }
    c.fillStyle = topGrad;
    c.strokeStyle = '#2b1e18';
    c.lineWidth = 2.6;
    c.beginPath();
    c.ellipse(0, 0, z.rx * 0.95, z.ry * 0.92, 0, 0, Math.PI * 2);
    c.fill();
    c.stroke();

    c.strokeStyle = isRuins ? 'rgba(195, 138, 240, 0.3)' : 'rgba(255, 244, 206, 0.48)';
    c.lineWidth = 3;
    c.beginPath();
    c.ellipse(0, 0, z.rx * 0.91, z.ry * 0.88, 0, Math.PI * 1.05, Math.PI * 1.9);
    c.stroke();
    c.restore();
  }

  private paintRuinsZone(
    c: CanvasRenderingContext2D,
    z: TerrainZoneDef,
    rand: () => number,
  ): void {
    c.save();
    c.translate(z.x, z.y);
    const g = c.createRadialGradient(0, 0, 30, 0, 0, Math.max(z.rx, z.ry));
    g.addColorStop(0, 'rgba(68, 38, 86, 0.48)');
    g.addColorStop(1, 'rgba(42, 26, 52, 0)');
    c.fillStyle = g;
    c.beginPath();
    c.ellipse(0, 0, z.rx, z.ry, 0, 0, Math.PI * 2);
    c.fill();

    c.strokeStyle = 'rgba(28, 18, 34, 0.38)';
    c.lineWidth = 1.6;
    for (let i = 0; i < 22; i++) {
      const px = (rand() - 0.5) * z.rx * 1.3;
      const py = (rand() - 0.5) * z.ry * 1.3;
      c.strokeRect(px, py, 24 + rand() * 18, 14 + rand() * 10);
    }
    c.restore();
  }

  private paintCustomRiver(
    c: CanvasRenderingContext2D,
    river: RiverPathDef,
    rand: () => number,
  ): void {
    const pts = sampleRiverPolyline(river, 12);
    if (pts.length < 2) return;

    const strokePath = (style: string, width: number) => {
      c.save();
      c.strokeStyle = style;
      c.lineWidth = width;
      c.lineCap = 'round';
      c.lineJoin = 'round';
      c.beginPath();
      c.moveTo(pts[0].x, pts[0].y);
      for (let i = 1; i < pts.length; i++) c.lineTo(pts[i].x, pts[i].y);
      c.stroke();
      c.restore();
    };

    const w = river.width;
    if (river.corrupted) {
      strokePath('#2b1e18', w + 22);
      strokePath('#5c4666', w + 16);
      strokePath('#6f359e', w);
      strokePath('#431c6b', w * 0.64);
    } else {
      strokePath('rgba(43, 30, 24, 0.34)', w + 24);
      strokePath('#d4bc89', w + 18);
      strokePath('#73c2df', w);
      strokePath('#3f8ec4', w * 0.64);
    }

    // 沿岸芦苇、卵石与水草
    for (let i = 2; i < pts.length - 2; i += 3) {
      const p = pts[i];
      const next = pts[i + 1];
      const ang = Math.atan2(next.y - p.y, next.x - p.x);
      const nx = -Math.sin(ang);
      const ny = Math.cos(ang);
      const side = i % 2 === 0 ? 1 : -1;
      const bx = p.x + nx * side * (w * 0.54 + 4);
      const by = p.y + ny * side * (w * 0.54 + 4);
      c.fillStyle = river.corrupted ? '#5b4b66' : '#948b7a';
      c.strokeStyle = '#2b1e18';
      c.lineWidth = 1.2;
      c.beginPath();
      c.ellipse(bx, by, 5.5, 3.2, ang, 0, Math.PI * 2);
      c.fill();
      c.stroke();

      if (!river.corrupted && rand() > 0.35) {
        this.drawReedCluster(c, bx + nx * side * 6, by + ny * side * 6);
      }
    }
  }

  private drawReedCluster(c: CanvasRenderingContext2D, x: number, y: number): void {
    c.save();
    c.translate(x, y);
    c.strokeStyle = '#386b3a';
    c.lineWidth = 1.7;
    c.lineCap = 'round';
    for (const rx of [-5, -1, 3, 6]) {
      const h = 10 + (Math.abs(rx) % 5);
      c.beginPath();
      c.moveTo(rx, 0);
      c.quadraticCurveTo(rx + 2, -h * 0.5, rx + 3, -h);
      c.stroke();
      if (rx === -1 || rx === 3) {
        c.fillStyle = '#7b4f2a';
        c.beginPath();
        c.ellipse(rx + 3, -h + 2, 1.8, 3.5, 0.2, 0, Math.PI * 2);
        c.fill();
      }
    }
    c.restore();
  }

  private paintLakeZone(
    c: CanvasRenderingContext2D,
    z: TerrainZoneDef,
    isRuins: boolean,
    rand: () => number,
  ): void {
    c.save();
    c.translate(z.x, z.y);
    c.rotate(z.rotation ?? 0);

    c.fillStyle = isRuins ? '#4d3c56' : '#d5be8b';
    c.strokeStyle = '#2b1e18';
    c.lineWidth = 2.6;
    c.beginPath();
    c.ellipse(0, 0, z.rx + 12, z.ry + 10, 0, 0, Math.PI * 2);
    c.fill();
    c.stroke();

    c.fillStyle = isRuins ? '#6c349c' : '#73c5e2';
    c.beginPath();
    c.ellipse(0, 0, z.rx, z.ry, 0, 0, Math.PI * 2);
    c.fill();

    const wGrad = c.createRadialGradient(-z.rx * 0.25, -z.ry * 0.25, 18, 0, 0, Math.max(z.rx, z.ry));
    if (isRuins) {
      wGrad.addColorStop(0, '#7c3cb5');
      wGrad.addColorStop(0.65, '#461d72');
      wGrad.addColorStop(1, '#311352');
    } else {
      wGrad.addColorStop(0, '#62b6dc');
      wGrad.addColorStop(0.6, '#3c8dc4');
      wGrad.addColorStop(1, '#2d72a8');
    }
    c.fillStyle = wGrad;
    c.beginPath();
    c.ellipse(0, 0, z.rx * 0.84, z.ry * 0.82, 0, 0, Math.PI * 2);
    c.fill();

    if (!isRuins) {
      // 岸边芦苇与水面荷叶粉荷
      for (let i = 0; i < 18; i++) {
        const ang = (i / 18) * Math.PI * 2 + rand() * 0.25;
        const dist = 0.76 + rand() * 0.14;
        const lx = Math.cos(ang) * z.rx * dist;
        const ly = Math.sin(ang) * z.ry * dist;
        c.fillStyle = '#4e9654';
        c.strokeStyle = '#2b1e18';
        c.lineWidth = 1.2;
        c.beginPath();
        c.arc(lx, ly, 7, 0.25, Math.PI * 1.85);
        c.lineTo(lx, ly);
        c.closePath();
        c.fill();
        c.stroke();
        if (i % 3 === 0) {
          c.fillStyle = '#ffaec6';
          c.beginPath();
          c.arc(lx + 2, ly - 2, 3, 0, Math.PI * 2);
          c.fill();
        }
        if (i % 2 === 0) {
          this.drawReedCluster(c, Math.cos(ang) * (z.rx + 8), Math.sin(ang) * (z.ry + 6));
        }
      }

      // 装饰双帆吴国战船剪影（湖面氛围）
      for (const pos of [
        { x: -z.rx * 0.48, y: z.ry * 0.24 },
        { x: z.rx * 0.44, y: -z.ry * 0.28 },
      ]) {
        c.save();
        c.translate(pos.x, pos.y);
        c.fillStyle = 'rgba(20, 48, 78, 0.34)';
        c.beginPath();
        c.ellipse(2, 6, 17, 4.5, 0, 0, Math.PI * 2);
        c.fill();
        c.fillStyle = '#8b572d';
        c.strokeStyle = '#2b1e18';
        c.lineWidth = 1.8;
        c.beginPath();
        c.moveTo(-15, 0);
        c.lineTo(15, 0);
        c.lineTo(10, 6);
        c.lineTo(-10, 6);
        c.closePath();
        c.fill();
        c.stroke();
        c.fillStyle = '#d44b36';
        c.beginPath();
        c.moveTo(0, -19);
        c.quadraticCurveTo(11, -10, 9, -1);
        c.lineTo(-2, -1);
        c.closePath();
        c.fill();
        c.stroke();
        c.restore();
      }
    }

    c.restore();
  }

  private paintIslandFoundation(
    c: CanvasRenderingContext2D,
    x: number,
    y: number,
    isRuins: boolean,
  ): void {
    c.save();
    c.translate(x, y + 6);
    c.fillStyle = 'rgba(20, 46, 70, 0.38)';
    c.beginPath();
    c.ellipse(4, 14, 86, 48, 0, 0, Math.PI * 2);
    c.fill();
    c.fillStyle = isRuins ? '#4b3b54' : '#c9b07e';
    c.strokeStyle = '#2b1e18';
    c.lineWidth = 2.6;
    c.beginPath();
    c.ellipse(0, 6, 82, 44, 0, 0, Math.PI * 2);
    c.fill();
    c.stroke();
    c.fillStyle = isRuins ? '#574662' : '#96c46d';
    c.beginPath();
    c.ellipse(0, -1, 70, 35, 0, 0, Math.PI * 2);
    c.fill();
    c.stroke();
    c.restore();
  }

  private paintHorizonRidges(
    c: CanvasRenderingContext2D,
    W: number,
    theme: Theme,
    isSnowStage = false,
  ): void {
    const layers = isSnowStage
      ? [
          { color: '#8da4ba', amp: 32, base: 46, freq: 0.006 },
          { color: '#f5faff', amp: 20, base: 62, freq: 0.011 },
        ]
      : theme === 'ruins'
        ? [
            { color: '#261835', amp: 26, base: 44, freq: 0.0055 },
            { color: '#342242', amp: 18, base: 60, freq: 0.0095 },
          ]
        : theme === 'mountain'
          ? [
              { color: '#8b7758', amp: 32, base: 46, freq: 0.006 },
              { color: '#a58c64', amp: 20, base: 64, freq: 0.011 },
            ]
          : [
              { color: 'rgba(84, 128, 108, 0.42)', amp: 26, base: 42, freq: 0.005 },
              { color: 'rgba(112, 156, 104, 0.38)', amp: 16, base: 58, freq: 0.009 },
            ];

    for (const l of layers) {
      c.fillStyle = l.color;
      c.beginPath();
      c.moveTo(0, 0);
      for (let x = 0; x <= W; x += 36) {
        const y =
          l.base +
          Math.sin(x * l.freq) * l.amp +
          Math.cos(x * l.freq * 2.3) * (l.amp * 0.45);
        c.lineTo(x, y);
      }
      c.lineTo(W, 0);
      c.closePath();
      c.fill();
    }
  }

  /**
   * 终章洛阳史诗环形皇城残垣（外垣石墙环绕八卦中枢，遇道路自动留出破损城门豁口）
   */
  private paintImperialCapitalWallRing(
    c: CanvasRenderingContext2D,
    template: MapTemplateDef,
    curves: RoadSamplePoint[][],
  ): void {
    const cx = 1120;
    const cy = 535;
    const rx = 430;
    const ry = 265;
    const steps = 110;

    const isRoadGate = (x: number, y: number): boolean => {
      for (const pts of curves) {
        for (let i = 0; i < pts.length; i += 2) {
          if (Math.hypot(pts[i].x - x, pts[i].y - y) < pts[i].halfWidth + 24) {
            return true;
          }
        }
      }
      for (const n of template.nodes) {
        if (Math.hypot(n.x - x, n.y - y) < 88) return true;
      }
      return false;
    };

    c.save();

    // 致敬原版《城邦争霸》皇城内城聚落：在环形古垣内部铺设汉代青石御街、错落瓦舍坊市与中央观星法台地纹！
    c.save();
    c.strokeStyle = 'rgba(138, 108, 168, 0.28)';
    c.lineWidth = 10;
    c.beginPath();
    c.ellipse(cx, cy, rx * 0.58, ry * 0.56, 0, 0, Math.PI * 2);
    c.stroke();

    // 中央观星古坛八角星轨纹
    c.strokeStyle = 'rgba(192, 126, 255, 0.36)';
    c.lineWidth = 2.2;
    c.beginPath();
    c.ellipse(cx - 42, cy - 18, 92, 56, 0, 0, Math.PI * 2);
    c.stroke();

    const wardSpots = [
      [cx - 245, cy - 115],
      [cx - 175, cy - 155],
      [cx + 165, cy - 145],
      [cx + 245, cy - 95],
      [cx - 255, cy + 105],
      [cx - 160, cy + 148],
      [cx + 155, cy + 145],
      [cx + 248, cy + 96],
      [cx - 295, cy - 8],
      [cx + 292, cy + 12],
    ];
    for (const [hx, hy] of wardSpots) {
      if (isRoadGate(hx, hy)) continue;
      // 汉代灰瓦朱柱内城坊舍
      c.fillStyle = 'rgba(16, 10, 22, 0.45)';
      c.beginPath();
      c.ellipse(hx + 2, hy + 11, 22, 9, 0, 0, Math.PI * 2);
      c.fill();
      c.fillStyle = '#4e3f57';
      c.strokeStyle = '#1e1426';
      c.lineWidth = 1.6;
      c.fillRect(hx - 15, hy - 6, 30, 16);
      c.strokeRect(hx - 15, hy - 6, 30, 16);
      // 歇山式古瓦屋顶
      c.fillStyle = '#382c44';
      c.beginPath();
      c.moveTo(hx - 19, hy - 5);
      c.lineTo(hx - 11, hy - 16);
      c.lineTo(hx + 11, hy - 16);
      c.lineTo(hx + 19, hy - 5);
      c.closePath();
      c.fill();
      c.stroke();
      // 微弱幽紫灯火窗格
      c.fillStyle = 'rgba(232, 180, 255, 0.55)';
      c.fillRect(hx - 4, hy - 1, 8, 6);
    }
    c.restore();

    for (let i = 0; i < steps; i++) {
      const a0 = (i / steps) * Math.PI * 2;
      const a1 = ((i + 0.92) / steps) * Math.PI * 2;
      const mx = cx + Math.cos((a0 + a1) * 0.5) * rx;
      const my = cy + Math.sin((a0 + a1) * 0.5) * ry;
      if (isRoadGate(mx, my)) continue;

      const x0 = cx + Math.cos(a0) * rx;
      const y0 = cy + Math.sin(a0) * ry;
      const x1 = cx + Math.cos(a1) * rx;
      const y1 = cy + Math.sin(a1) * ry;
      const ang = Math.atan2(y1 - y0, x1 - x0);
      const segLen = Math.hypot(x1 - x0, y1 - y0) + 4;

      c.save();
      c.translate(mx, my);
      c.rotate(ang);
      // 城墙投影
      c.fillStyle = 'rgba(18, 10, 26, 0.58)';
      c.fillRect(-segLen * 0.5, -5, segLen, 20);
      // 厚重古石城垣本体
      c.fillStyle = '#5a4e64';
      c.strokeStyle = '#1f1528';
      c.lineWidth = 2;
      c.fillRect(-segLen * 0.5, -10, segLen, 16);
      c.strokeRect(-segLen * 0.5, -10, segLen, 16);
      // 城墙垛口亮面
      c.fillStyle = '#827392';
      c.fillRect(-segLen * 0.44, -9, segLen * 0.36, 5);
      c.fillRect(segLen * 0.06, -9, segLen * 0.36, 5);
      c.restore();

      // 每隔一段点缀一座残破角楼墩台
      if (i % 10 === 0) {
        c.fillStyle = '#473c52';
        c.strokeStyle = '#1e1426';
        c.lineWidth = 2;
        c.beginPath();
        c.arc(mx, my, 13, 0, Math.PI * 2);
        c.fill();
        c.stroke();
        c.fillStyle = 'rgba(186, 118, 255, 0.65)';
        c.beginPath();
        c.arc(mx, my, 4.5, 0, Math.PI * 2);
        c.fill();
      }
    }
    c.restore();
  }

  private paintRuinsCracks(
    c: CanvasRenderingContext2D,
    W: number,
    H: number,
    rand: () => number,
  ): void {
    for (let i = 0; i < 28; i++) {
      let x = 120 + rand() * (W - 240);
      let y = 70 + rand() * (H - 140);
      c.save();
      c.strokeStyle = 'rgba(155, 76, 232, 0.48)';
      c.lineWidth = 4.2;
      c.beginPath();
      c.moveTo(x, y);
      for (let seg = 0; seg < 4; seg++) {
        x += (rand() - 0.5) * 72;
        y += (rand() - 0.5) * 54;
        c.lineTo(x, y);
      }
      c.stroke();
      c.strokeStyle = '#1d1421';
      c.lineWidth = 1.8;
      c.stroke();
      c.restore();
    }
  }

  private paintOpenClearings(
    c: CanvasRenderingContext2D,
    template: MapTemplateDef,
    theme: Theme,
    rand: () => number,
  ): void {
    if (!template.clearings || template.clearings.length === 0) return;
    const isRuins = theme === 'ruins';
    const isMountain = theme === 'mountain';

    for (const cl of template.clearings) {
      c.save();
      c.translate(cl.x, cl.y);
      c.rotate(cl.rotation ?? 0);

      // 生成 20 顶点自然起伏有机坪地轮廓（彻底告别生硬几何虚线椭圆）
      const lobes = 20;
      const seedPhase = rand() * Math.PI * 2;
      const buildOrganicContour = (scale: number, ox = 0, oy = 0) => {
        const pts: Array<{ x: number; y: number }> = [];
        for (let i = 0; i < lobes; i++) {
          const ang = (i / lobes) * Math.PI * 2;
          const wave =
            1 +
            0.045 * Math.sin(ang * 3 + seedPhase) +
            0.032 * Math.cos(ang * 5 - seedPhase * 0.7);
          pts.push({
            x: ox + Math.cos(ang) * cl.rx * scale * wave,
            y: oy + Math.sin(ang) * cl.ry * scale * wave,
          });
        }
        c.beginPath();
        const last = pts[pts.length - 1];
        c.moveTo((last.x + pts[0].x) * 0.5, (last.y + pts[0].y) * 0.5);
        for (let i = 0; i < pts.length; i++) {
          const cur = pts[i];
          const nxt = pts[(i + 1) % pts.length];
          c.quadraticCurveTo(cur.x, cur.y, (cur.x + nxt.x) * 0.5, (cur.y + nxt.y) * 0.5);
        }
        c.closePath();
      };

      // 1. 外围草土柔和晕染过渡裙边
      const outer = c.createRadialGradient(
        0,
        0,
        Math.min(cl.rx, cl.ry) * 0.42,
        0,
        0,
        Math.max(cl.rx, cl.ry) * 1.15,
      );
      if (isRuins) {
        outer.addColorStop(0, 'rgba(96, 80, 108, 0.9)');
        outer.addColorStop(0.74, 'rgba(66, 52, 78, 0.62)');
        outer.addColorStop(1, 'rgba(48, 36, 60, 0)');
      } else if (cl.kind === 'ford') {
        outer.addColorStop(0, 'rgba(232, 212, 166, 0.92)');
        outer.addColorStop(0.76, 'rgba(194, 170, 120, 0.62)');
        outer.addColorStop(1, 'rgba(164, 146, 102, 0)');
      } else if (isMountain) {
        outer.addColorStop(0, 'rgba(216, 192, 148, 0.92)');
        outer.addColorStop(0.74, 'rgba(166, 140, 98, 0.64)');
        outer.addColorStop(1, 'rgba(126, 106, 74, 0)');
      } else {
        outer.addColorStop(0, 'rgba(236, 214, 166, 0.93)');
        outer.addColorStop(0.76, 'rgba(196, 170, 118, 0.64)');
        outer.addColorStop(1, 'rgba(150, 134, 90, 0)');
      }
      c.fillStyle = outer;
      buildOrganicContour(1.15);
      c.fill();

      // 2. 夯土战坪斜坡厚度层 + 压实核心层（左上暖阳受光渐变）
      c.fillStyle = isRuins ? 'rgba(38, 26, 48, 0.45)' : 'rgba(132, 102, 62, 0.34)';
      buildOrganicContour(0.98, 1.5, 2.5);
      c.fill();

      const coreGrad = c.createLinearGradient(-cl.rx, -cl.ry, cl.rx, cl.ry);
      if (isRuins) {
        coreGrad.addColorStop(0, 'rgba(116, 98, 128, 0.9)');
        coreGrad.addColorStop(1, 'rgba(84, 68, 96, 0.88)');
      } else if (cl.kind === 'plaza') {
        coreGrad.addColorStop(0, 'rgba(245, 228, 188, 0.95)');
        coreGrad.addColorStop(1, 'rgba(218, 192, 144, 0.92)');
      } else {
        coreGrad.addColorStop(0, 'rgba(238, 218, 174, 0.92)');
        coreGrad.addColorStop(1, 'rgba(210, 184, 136, 0.88)');
      }
      c.fillStyle = coreGrad;
      buildOrganicContour(0.96);
      c.fill();

      // 断续手绘焦茶路坎细线（仅局部点破轮廓，不画封闭呆板圈线）
      c.strokeStyle = isRuins ? 'rgba(42, 28, 54, 0.42)' : 'rgba(92, 68, 40, 0.32)';
      c.lineWidth = 1.6;
      c.lineCap = 'round';
      for (const seg of [
        [0.18, 0.72],
        [1.22, 1.76],
        [3.34, 3.92],
        [4.55, 5.05],
      ]) {
        c.beginPath();
        c.ellipse(0, 0, cl.rx * 0.96, cl.ry * 0.96, 0, seg[0], seg[1]);
        c.stroke();
      }

      // 3. 演武校场/军营：嵌地错缝青石方砖演武坛与云纹角石；野战坪/渡口：古车辙与错落青石板
      if (cl.kind === 'plaza' || cl.kind === 'camp') {
        const prx = cl.rx * 0.62;
        const pry = cl.ry * 0.6;
        c.fillStyle = isRuins ? 'rgba(84, 70, 96, 0.56)' : 'rgba(206, 194, 168, 0.58)';
        c.strokeStyle = isRuins ? 'rgba(38, 26, 48, 0.5)' : 'rgba(86, 66, 42, 0.36)';
        c.lineWidth = 1.4;
        c.beginPath();
        c.ellipse(0, 0, prx, pry, 0, 0, Math.PI * 2);
        c.fill();
        c.stroke();

        // 校场内部错缝青石板网格（裁切在椭圆演武坛内）
        c.save();
        c.beginPath();
        c.ellipse(0, 0, prx - 2, pry - 2, 0, 0, Math.PI * 2);
        c.clip();
        const bw = 20;
        const bh = 12;
        for (let row = -5; row <= 5; row++) {
          const offset = (row & 1) * (bw * 0.5);
          for (let col = -6; col <= 6; col++) {
            const sx = col * bw + offset;
            const sy = row * bh;
            const shade = rand();
            c.fillStyle = isRuins
              ? shade > 0.5
                ? 'rgba(104, 88, 118, 0.44)'
                : 'rgba(72, 58, 86, 0.44)'
              : shade > 0.5
                ? 'rgba(226, 216, 192, 0.48)'
                : 'rgba(192, 180, 154, 0.44)';
            c.strokeStyle = isRuins ? 'rgba(34, 22, 46, 0.34)' : 'rgba(76, 58, 36, 0.24)';
            c.lineWidth = 1;
            c.beginPath();
            c.roundRect(sx - bw * 0.46, sy - bh * 0.44, bw * 0.92, bh * 0.88, 2.2);
            c.fill();
            c.stroke();
          }
        }
        c.restore();
      } else {
        // 野战坪与浅滩：自然弧形双车辙 + 零散风化青石踏板
        c.strokeStyle = isRuins ? 'rgba(54, 40, 68, 0.34)' : 'rgba(148, 116, 72, 0.32)';
        c.lineWidth = 2.2;
        for (const offY of [-6, 6]) {
          c.beginPath();
          c.moveTo(-cl.rx * 0.78, offY - 4);
          c.quadraticCurveTo(0, offY + 7, cl.rx * 0.78, offY - 2);
          c.stroke();
        }
        const stoneCount = cl.kind === 'ford' ? 11 : 7;
        for (let i = 0; i < stoneCount; i++) {
          const ang = rand() * Math.PI * 2;
          const rad = Math.sqrt(rand()) * 0.72;
          const sx = Math.cos(ang) * cl.rx * rad;
          const sy = Math.sin(ang) * cl.ry * rad;
          const sw = 9 + rand() * 8;
          const sh = 6 + rand() * 4.5;
          const rot = (rand() - 0.5) * 0.7;
          c.save();
          c.translate(sx, sy);
          c.rotate(rot);
          c.fillStyle = isRuins ? 'rgba(92, 78, 106, 0.65)' : 'rgba(198, 188, 166, 0.72)';
          c.strokeStyle = isRuins ? 'rgba(34, 22, 44, 0.48)' : 'rgba(72, 54, 34, 0.38)';
          c.lineWidth = 1.1;
          c.beginPath();
          c.roundRect(-sw * 0.5, -sh * 0.5, sw, sh, 2.5);
          c.fill();
          c.stroke();
          c.fillStyle = 'rgba(255, 250, 236, 0.42)';
          c.fillRect(-sw * 0.36, -sh * 0.36, sw * 0.55, 1.4);
          c.restore();
        }
      }

      // 4. 战坪四角稀疏自然乱石堆与栓马木桩（留出宽敞行军进出口，不摆等距圆点）
      for (const baseAng of [0.55, 2.48, 3.72, 5.58]) {
        const ang = baseAng + (rand() - 0.5) * 0.18;
        const bx = Math.cos(ang) * cl.rx * 0.94;
        const by = Math.sin(ang) * cl.ry * 0.94;
        // 接地暗影
        c.fillStyle = 'rgba(43, 30, 24, 0.24)';
        c.beginPath();
        c.ellipse(bx + 1.5, by + 2.5, 8.5, 4, 0, 0, Math.PI * 2);
        c.fill();
        // 主石 + 副石叠置
        c.fillStyle = isRuins ? '#6a5b75' : '#a99f8c';
        c.strokeStyle = '#2b1e18';
        c.lineWidth = 1.4;
        c.beginPath();
        c.ellipse(bx - 2, by, 5.8, 3.8, -0.2, 0, Math.PI * 2);
        c.fill();
        c.stroke();
        c.fillStyle = 'rgba(255, 248, 230, 0.42)';
        c.beginPath();
        c.ellipse(bx - 3.4, by - 1.2, 2.6, 1.4, -0.2, 0, Math.PI * 2);
        c.fill();
        c.fillStyle = isRuins ? '#574963' : '#918775';
        c.beginPath();
        c.ellipse(bx + 3.6, by + 1.5, 3.8, 2.6, 0.25, 0, Math.PI * 2);
        c.fill();
        c.stroke();
      }

      // 5. 战区轻量水墨名称标注
      if (cl.label) {
        c.save();
        c.rotate(-(cl.rotation ?? 0));
        c.font = 'bold 12.5px "KaiTi", "STKaiti", "Microsoft YaHei", serif';
        c.textAlign = 'center';
        c.fillStyle = isRuins ? 'rgba(220, 198, 242, 0.46)' : 'rgba(86, 60, 32, 0.44)';
        c.fillText(cl.label, 0, cl.ry * 0.74);
        c.restore();
      }

      c.restore();
    }
  }

  private fillVariableWidthRibbon(
    c: CanvasRenderingContext2D,
    pts: RoadSamplePoint[],
    extraWidth: number,
    fillStyle: string,
  ): void {
    if (pts.length < 2) return;
    const left: Point2D[] = [];
    const right: Point2D[] = [];

    for (let i = 0; i < pts.length; i++) {
      const pPrev = pts[Math.max(0, i - 1)];
      const pNext = pts[Math.min(pts.length - 1, i + 1)];
      const dx = pNext.x - pPrev.x;
      const dy = pNext.y - pPrev.y;
      const len = Math.max(1e-3, Math.hypot(dx, dy));
      const nx = -dy / len;
      const ny = dx / len;
      const hw = Math.max(4, pts[i].halfWidth + extraWidth);
      left.push({ x: pts[i].x + nx * hw, y: pts[i].y + ny * hw });
      right.push({ x: pts[i].x - nx * hw, y: pts[i].y - ny * hw });
    }

    c.fillStyle = fillStyle;
    c.beginPath();
    c.moveTo(left[0].x, left[0].y);
    for (let i = 1; i < left.length; i++) {
      c.lineTo(left[i].x, left[i].y);
    }
    for (let i = right.length - 1; i >= 0; i--) {
      c.lineTo(right[i].x, right[i].y);
    }
    c.closePath();
    c.fill();

    // 起止端点补圆形封口，保证路口衔接圆润无棱角
    const pStart = pts[0];
    const pEnd = pts[pts.length - 1];
    c.beginPath();
    c.arc(pStart.x, pStart.y, Math.max(4, pStart.halfWidth + extraWidth), 0, Math.PI * 2);
    c.arc(pEnd.x, pEnd.y, Math.max(4, pEnd.halfWidth + extraWidth), 0, Math.PI * 2);
    c.fill();
  }

  /**
   * 邻域生态边缘渐变：根据跨关驿道通往的相邻省份地貌，在地图边缘悄然透出邻国风貌
   */
  private paintBorderBiomeBleed(
    c: CanvasRenderingContext2D,
    edgeX: number,
    edgeY: number,
    targetBiome: WorldMapBiome,
    isRuinsMap: boolean,
  ): void {
    c.save();
    const radius = 155;
    const grad = c.createRadialGradient(edgeX, edgeY, 14, edgeX, edgeY, radius);
    if (targetBiome === 'ruins') {
      grad.addColorStop(0, 'rgba(92, 48, 128, 0.34)');
      grad.addColorStop(0.55, 'rgba(66, 38, 86, 0.14)');
      grad.addColorStop(1, 'rgba(66, 38, 86, 0)');
    } else if (targetBiome === 'snow') {
      grad.addColorStop(0, 'rgba(232, 242, 250, 0.42)');
      grad.addColorStop(0.55, 'rgba(202, 222, 238, 0.16)');
      grad.addColorStop(1, 'rgba(202, 222, 238, 0)');
    } else if (targetBiome === 'river') {
      grad.addColorStop(0, 'rgba(84, 166, 206, 0.24)');
      grad.addColorStop(0.6, 'rgba(92, 162, 168, 0.08)');
      grad.addColorStop(1, 'rgba(92, 162, 168, 0)');
    } else if (targetBiome === 'highland' || targetBiome === 'mountain') {
      grad.addColorStop(0, isRuinsMap ? 'rgba(110, 82, 122, 0.24)' : 'rgba(186, 148, 88, 0.28)');
      grad.addColorStop(0.6, 'rgba(164, 128, 72, 0.08)');
      grad.addColorStop(1, 'rgba(164, 128, 72, 0)');
    } else {
      grad.addColorStop(0, isRuinsMap ? 'rgba(116, 168, 92, 0.22)' : 'rgba(120, 178, 86, 0.22)');
      grad.addColorStop(1, 'rgba(120, 178, 86, 0)');
    }
    c.fillStyle = grad;
    c.beginPath();
    c.arc(edgeX, edgeY, radius, 0, Math.PI * 2);
    c.fill();
    c.restore();
  }

  /**
   * 绘制从边关据点通往画布外缘的跨关古驿道（双辙印 + 青石铺砌 + 汉代石界桩，无现代虚线）
   */
  private paintBorderExitRoads(
    c: CanvasRenderingContext2D,
    entries: Array<{
      exit: BorderExitDef;
      geom: ReturnType<typeof computeBorderExitGeometry>;
    }>,
    theme: Theme,
  ): void {
    const isRuins = theme === 'ruins';
    const isMountain = theme === 'mountain';
    c.save();
    for (const { geom } of entries) {
      const pts = geom.points;
      this.fillVariableWidthRibbon(
        c,
        pts,
        7.5,
        isRuins ? 'rgba(24, 14, 30, 0.28)' : 'rgba(72, 54, 30, 0.2)',
      );
      this.fillVariableWidthRibbon(
        c,
        pts,
        4.2,
        isRuins ? 'rgba(20, 12, 24, 0.56)' : 'rgba(48, 34, 22, 0.38)',
      );
      this.fillVariableWidthRibbon(
        c,
        pts,
        2.2,
        isRuins ? '#3b2d42' : isMountain ? '#826b4a' : '#a88b5d',
      );
      this.fillVariableWidthRibbon(
        c,
        pts,
        -0.3,
        isRuins ? '#615068' : isMountain ? '#d1ba8f' : '#e5ce9e',
      );
      this.fillVariableWidthRibbon(
        c,
        pts,
        -6,
        isRuins ? 'rgba(138, 114, 156, 0.22)' : 'rgba(255, 247, 224, 0.32)',
      );

      // 双平行古车辙印
      this.strokeRoadWheelRuts(c, pts, isRuins);

      // 路旁汉式石里程桩（带圆攒顶与高光）
      for (let i = 3; i < pts.length - 1; i += 3) {
        const p = pts[i];
        const prev = pts[i - 1];
        const ang = Math.atan2(p.y - prev.y, p.x - prev.x);
        const nx = -Math.sin(ang);
        const ny = Math.cos(ang);
        const mx = p.x + nx * (p.halfWidth + 6.5);
        const my = p.y + ny * (p.halfWidth + 6.5);
        c.fillStyle = 'rgba(43, 30, 24, 0.28)';
        c.beginPath();
        c.ellipse(mx + 1.5, my + 3.5, 4.5, 2.2, 0, 0, Math.PI * 2);
        c.fill();
        c.fillStyle = isRuins ? '#625270' : '#bfb5a2';
        c.strokeStyle = '#2b1e18';
        c.lineWidth = 1.3;
        c.beginPath();
        c.roundRect(mx - 3.2, my - 6, 6.4, 9.5, [2.8, 2.8, 1, 1]);
        c.fill();
        c.stroke();
        c.fillStyle = 'rgba(255, 250, 236, 0.52)';
        c.fillRect(mx - 2, my - 4.8, 2.2, 6.5);
      }
    }
    c.restore();
  }

  /**
   * 沿着弯曲古道法线两侧绘制双平行车辙凹槽与受光唇边
   */
  private strokeRoadWheelRuts(
    c: CanvasRenderingContext2D,
    pts: RoadSamplePoint[],
    isRuins: boolean,
  ): void {
    if (pts.length < 3) return;
    c.save();
    c.lineCap = 'round';
    c.lineJoin = 'round';

    for (const side of [-1, 1]) {
      const track: Point2D[] = [];
      for (let i = 0; i < pts.length; i++) {
        const pPrev = pts[Math.max(0, i - 1)];
        const pNext = pts[Math.min(pts.length - 1, i + 1)];
        const dx = pNext.x - pPrev.x;
        const dy = pNext.y - pPrev.y;
        const len = Math.max(1e-3, Math.hypot(dx, dy));
        const nx = -dy / len;
        const ny = dx / len;
        const offset = pts[i].halfWidth * 0.34 * side;
        track.push({ x: pts[i].x + nx * offset, y: pts[i].y + ny * offset });
      }

      // 辙槽压暗线
      c.strokeStyle = isRuins
        ? 'rgba(34, 22, 46, 0.42)'
        : 'rgba(128, 96, 56, 0.34)';
      c.lineWidth = 2.2;
      c.beginPath();
      c.moveTo(track[0].x, track[0].y);
      for (let i = 1; i < track.length; i++) c.lineTo(track[i].x, track[i].y);
      c.stroke();

      // 辙边左上暖光细唇线
      c.strokeStyle = isRuins
        ? 'rgba(182, 152, 212, 0.22)'
        : 'rgba(255, 248, 226, 0.42)';
      c.lineWidth = 1.05;
      c.beginPath();
      c.moveTo(track[0].x - 0.8, track[0].y - 0.8);
      for (let i = 1; i < track.length; i++) {
        c.lineTo(track[i].x - 0.8, track[i].y - 0.8);
      }
      c.stroke();
    }
    c.restore();
  }

  private paintWindingRoads(
    c: CanvasRenderingContext2D,
    curves: RoadSamplePoint[][],
    theme: Theme,
    rand: () => number,
  ): void {
    const isRuins = theme === 'ruins';
    const isMountain = theme === 'mountain';

    // 1. 最外层草土柔和自然咬合过渡层（消除生硬塑料切边）
    for (const pts of curves) {
      this.fillVariableWidthRibbon(
        c,
        pts,
        9.2,
        isRuins ? 'rgba(28, 18, 36, 0.26)' : 'rgba(84, 68, 38, 0.19)',
      );
    }

    // 2. 路基 2.5D 厚度暗坡层
    for (const pts of curves) {
      this.fillVariableWidthRibbon(
        c,
        pts,
        5.5,
        isRuins ? 'rgba(18, 10, 24, 0.64)' : 'rgba(46, 32, 20, 0.42)',
      );
    }

    // 3. 路肩碎石夯土压边层
    for (const pts of curves) {
      this.fillVariableWidthRibbon(
        c,
        pts,
        2.8,
        isRuins ? '#3c2e43' : isMountain ? '#7d6646' : '#a48658',
      );
    }

    // 4. 主体非等宽古驿道夯土路面层
    for (const pts of curves) {
      this.fillVariableWidthRibbon(
        c,
        pts,
        0,
        isRuins ? '#615067' : isMountain ? '#d4bd93' : '#e7d1a0',
      );
    }

    // 5. 路面中央微拱受光暖带（连续柔和渐变感，取代现代公路白色虚线！）
    for (const pts of curves) {
      this.fillVariableWidthRibbon(
        c,
        pts,
        -6.5,
        isRuins ? 'rgba(142, 118, 162, 0.24)' : 'rgba(255, 247, 224, 0.34)',
      );
    }

    // 6. 双平行古车辙印 + 错缝青石板铺砌 + 手绘断续焦茶路缘线与路畔乱石草簇
    for (let cIdx = 0; cIdx < curves.length; cIdx++) {
      const pts = curves[cIdx];
      if (pts.length < 3) continue;

      // 6a. 贯穿全路的双车辙印
      this.strokeRoadWheelRuts(c, pts, isRuins);

      // 6b. 路缘手绘断续深暖褐墨线（匹配草图 #2B1E18 笔触压感）
      c.save();
      c.strokeStyle = isRuins ? 'rgba(26, 16, 34, 0.62)' : 'rgba(54, 36, 24, 0.46)';
      c.lineWidth = 1.65;
      c.lineCap = 'round';
      for (const side of [-1, 1]) {
        for (let i = 1; i < pts.length - 2; i += 3) {
          const segEnd = Math.min(pts.length - 1, i + 2);
          c.beginPath();
          for (let k = i; k <= segEnd; k++) {
            const pPrev = pts[Math.max(0, k - 1)];
            const pNext = pts[Math.min(pts.length - 1, k + 1)];
            const dx = pNext.x - pPrev.x;
            const dy = pNext.y - pPrev.y;
            const len = Math.max(1e-3, Math.hypot(dx, dy));
            const nx = -dy / len;
            const ny = dx / len;
            const hw = pts[k].halfWidth + 2.8;
            const ex = pts[k].x + nx * hw * side;
            const ey = pts[k].y + ny * hw * side;
            if (k === i) c.moveTo(ex, ey);
            else c.lineTo(ex, ey);
          }
          c.stroke();
        }
      }
      c.restore();

      // 6c. 城门引道错缝青石板、山道全石阶与平原风化青石残段
      for (let i = 1; i < pts.length - 1; i++) {
        const p = pts[i];
        const next = pts[Math.min(pts.length - 1, i + 1)];
        const prev = pts[Math.max(0, i - 1)];
        const ang = Math.atan2(next.y - prev.y, next.x - prev.x);
        const nx = -Math.sin(ang);
        const ny = Math.cos(ang);

        const nearCityGate = i <= 4 || i >= pts.length - 5;
        const hasFlagstonePatch =
          isMountain ||
          isRuins ||
          nearCityGate ||
          (i + cIdx * 3) % 6 === 0 ||
          (i + cIdx * 3) % 6 === 1;

        if (hasFlagstonePatch) {
          c.save();
          c.translate(p.x, p.y);
          c.rotate(ang);
          const usableW = Math.max(14, p.halfWidth * 1.48);
          const rows = usableW >= 24 ? 3 : 2;
          const rowW = usableW / rows;
          const slabLen = nearCityGate ? 11.5 : 10.5;

          for (let r = 0; r < rows; r++) {
            // 相邻行错缝交错
            const staggerX = ((r + i) & 1) === 0 ? -2.2 : 2.2;
            const cy = -usableW * 0.5 + (r + 0.5) * rowW;
            const sw = slabLen * (0.86 + rand() * 0.22);
            const sh = rowW * 0.86;
            const tone = rand();

            c.fillStyle = isRuins
              ? tone > 0.5
                ? 'rgba(108, 92, 122, 0.68)'
                : 'rgba(78, 64, 92, 0.68)'
              : isMountain
                ? tone > 0.5
                  ? 'rgba(196, 186, 166, 0.76)'
                  : 'rgba(170, 158, 138, 0.74)'
                : tone > 0.5
                  ? 'rgba(218, 208, 184, 0.72)'
                  : 'rgba(196, 184, 158, 0.68)';
            c.strokeStyle = isRuins
              ? 'rgba(28, 18, 38, 0.55)'
              : 'rgba(68, 50, 32, 0.38)';
            c.lineWidth = 1.05;
            c.beginPath();
            c.roundRect(staggerX - sw * 0.5, cy - sh * 0.5, sw, sh, 2.4);
            c.fill();
            c.stroke();

            // 石板左上高光倒角
            c.fillStyle = isRuins
              ? 'rgba(208, 182, 236, 0.24)'
              : 'rgba(255, 251, 238, 0.48)';
            c.fillRect(staggerX - sw * 0.38, cy - sh * 0.36, sw * 0.62, 1.3);
          }

          // 石缝偶现青苔细点
          if (!isRuins && rand() > 0.72) {
            c.fillStyle = 'rgba(98, 146, 66, 0.58)';
            c.beginPath();
            c.arc((rand() - 0.5) * 5, (rand() - 0.5) * usableW * 0.5, 1.7, 0, Math.PI * 2);
            c.fill();
          }
          c.restore();
        } else {
          // 夯土路段细碎卵石与沙砾肌理
          for (let g = 0; g < 2; g++) {
            const gx = p.x + (rand() - 0.5) * p.halfWidth * 1.15;
            const gy = p.y + (rand() - 0.5) * p.halfWidth * 0.95;
            c.fillStyle =
              rand() > 0.45
                ? 'rgba(136, 108, 68, 0.42)'
                : 'rgba(255, 248, 228, 0.46)';
            c.beginPath();
            c.ellipse(gx, gy, 2.2 + rand() * 1.8, 1.4 + rand(), ang, 0, Math.PI * 2);
            c.fill();
          }
        }

        // 6d. 路肩外缘立体小卵石簇与野草（每 3 采样点点缀）
        if (i % 3 === 0) {
          const side = rand() > 0.5 ? 1 : -1;
          const rimDist = p.halfWidth + 4.2 + rand() * 2.5;
          const rx = p.x + nx * side * rimDist;
          const ry = p.y + ny * side * rimDist;
          c.fillStyle = isRuins ? '#5f516b' : '#afa592';
          c.strokeStyle = '#2b1e18';
          c.lineWidth = 1.05;
          c.beginPath();
          c.ellipse(rx, ry, 3.2 + rand() * 1.6, 2.1 + rand(), ang, 0, Math.PI * 2);
          c.fill();
          c.stroke();

          if (!isMountain && i % 6 === 0) {
            this.drawGrassTuft(
              c,
              p.x + nx * side * (p.halfWidth + 7.5),
              p.y + ny * side * (p.halfWidth + 7.5),
              theme,
              rand,
            );
          }
        }
      }
    }
  }

  /**
   * 2.5D 汉风青石分水拱券朱栏虹桥：
   * - 桥下活水贯通、拱洞深水倒影、青石分水尖桥墩与破水白沫涟漪
   * - 两岸雁翅青石阶引桥、桥头抱鼓石
   * - 微拱 2.5D 石拱券大木边梁立面、手绘木纹铆钉桥板、远近双层朱漆雕花栏楯与鎏金云头望柱
   */
  private paintChineseBridge(
    c: CanvasRenderingContext2D,
    br: RiverBridgeSpot,
    isRuins: boolean,
  ): void {
    // 将桥轴向归一化至 [-π/2, π/2]，使局部 -Y 恒朝屏幕上方（远侧受光栏杆），+Y 恒朝屏幕下方（近侧 2.5D 拱券立面与水面投影）
    let normAngle = br.angle;
    while (normAngle > Math.PI) normAngle -= Math.PI * 2;
    while (normAngle < -Math.PI) normAngle += Math.PI * 2;
    if (Math.cos(normAngle) < 0) {
      normAngle += normAngle > 0 ? -Math.PI : Math.PI;
    }

    const span = Math.max(84, Math.min(176, br.span ?? 98));
    const halfSpan = span * 0.5;
    const deckHalfW = Math.max(17, Math.min(25, br.halfWidth ?? 19.5));
    const isCorrupted = isRuins || Boolean(br.corrupted);
    const archRise = Math.min(12.5, Math.max(7.5, span * 0.088));
    const archAt = (lx: number): number => {
      const u = Math.max(-1, Math.min(1, lx / halfSpan));
      return -archRise * (1 - u * u);
    };

    c.save();
    c.translate(br.x, br.y);
    c.rotate(normAngle);

    // 1. 复原桥下贯通活水河床（消除先前道路土带横截水面的贴纸感）
    const waterHalf = halfSpan * 0.68;
    const waterBandH = deckHalfW + 17;
    const wGrad = c.createLinearGradient(-waterHalf, 0, waterHalf, 0);
    if (isCorrupted) {
      wGrad.addColorStop(0, 'rgba(92, 70, 102, 0)');
      wGrad.addColorStop(0.14, 'rgba(104, 52, 152, 0.92)');
      wGrad.addColorStop(0.5, 'rgba(67, 28, 107, 0.96)');
      wGrad.addColorStop(0.86, 'rgba(104, 52, 152, 0.92)');
      wGrad.addColorStop(1, 'rgba(92, 70, 102, 0)');
    } else {
      wGrad.addColorStop(0, 'rgba(212, 188, 137, 0)');
      wGrad.addColorStop(0.14, 'rgba(115, 194, 223, 0.92)');
      wGrad.addColorStop(0.5, 'rgba(63, 142, 196, 0.96)');
      wGrad.addColorStop(0.86, 'rgba(115, 194, 223, 0.92)');
      wGrad.addColorStop(1, 'rgba(212, 188, 137, 0)');
    }
    c.fillStyle = wGrad;
    c.fillRect(-waterHalf, -waterBandH, waterHalf * 2, waterBandH * 2 + 12);

    // 桥腹投射在水面上的弧形深色拱影 + 桥洞透水波光
    c.fillStyle = isCorrupted ? 'rgba(20, 8, 36, 0.56)' : 'rgba(16, 46, 74, 0.46)';
    c.beginPath();
    c.moveTo(-waterHalf * 0.92, -deckHalfW + 3);
    for (let s = -12; s <= 12; s++) {
      const lx = (s / 12) * waterHalf * 0.92;
      c.lineTo(lx, deckHalfW + 13 + archAt(lx) * 0.35);
    }
    c.lineTo(waterHalf * 0.92, -deckHalfW + 3);
    c.closePath();
    c.fill();

    // 桥洞水面微澜亮丝
    c.strokeStyle = isCorrupted
      ? 'rgba(214, 162, 255, 0.35)'
      : 'rgba(226, 248, 255, 0.52)';
    c.lineWidth = 1.4;
    c.lineCap = 'round';
    for (const wy of [deckHalfW + 7, deckHalfW + 12]) {
      c.beginPath();
      c.moveTo(-waterHalf * 0.42, wy);
      c.quadraticCurveTo(0, wy - 2.2, waterHalf * 0.42, wy + 0.5);
      c.stroke();
    }

    // 2. 青石分水尖桥墩（两端入水石墩 + 宽河中央分水墩）及破水白浪花
    const pierXs =
      span >= 122
        ? [-waterHalf * 0.72, 0, waterHalf * 0.72]
        : [-waterHalf * 0.68, waterHalf * 0.68];
    for (const px of pierXs) {
      const py = deckHalfW + 4 + archAt(px) * 0.55;
      // 破水白沫涟漪圈
      c.strokeStyle = isCorrupted
        ? 'rgba(218, 174, 255, 0.52)'
        : 'rgba(244, 252, 255, 0.74)';
      c.lineWidth = 1.6;
      c.beginPath();
      c.ellipse(px, py + 7.5, 11.5, 4.2, 0, -0.15, Math.PI + 0.15);
      c.stroke();

      // 三角分水尖青石墩
      c.fillStyle = isRuins ? '#5a4d66' : '#968e80';
      c.strokeStyle = '#2b1e18';
      c.lineWidth = 1.8;
      c.beginPath();
      c.moveTo(px - 7.5, py - 4);
      c.lineTo(px + 7.5, py - 4);
      c.lineTo(px + 6.5, py + 5);
      c.lineTo(px, py + 10.5);
      c.lineTo(px - 6.5, py + 5);
      c.closePath();
      c.fill();
      c.stroke();

      // 分水墩左斜面受光高光
      c.fillStyle = isRuins ? 'rgba(182, 156, 208, 0.28)' : 'rgba(245, 238, 222, 0.44)';
      c.beginPath();
      c.moveTo(px - 6.5, py - 3);
      c.lineTo(px, py - 3);
      c.lineTo(px, py + 9.2);
      c.lineTo(px - 5.5, py + 4.5);
      c.closePath();
      c.fill();
    }

    // 3. 两岸雁翅青石桥台与三级踏步引桥（平顺咬合古道夯土）
    for (const dir of [-1, 1]) {
      const bx = dir * halfSpan;
      c.save();
      c.translate(bx, 0);
      c.scale(dir, 1); // +X 指向桥外陆地端

      // 雁翅护坡石台
      c.fillStyle = isRuins ? '#635470' : '#b2a896';
      c.strokeStyle = '#2b1e18';
      c.lineWidth = 2;
      c.beginPath();
      c.moveTo(-4, -deckHalfW - 1.5);
      c.lineTo(13, -deckHalfW - 5);
      c.lineTo(15, deckHalfW + 6);
      c.lineTo(-4, deckHalfW + 3);
      c.closePath();
      c.fill();
      c.stroke();

      // 三级青石引桥踏步阶条
      for (let st = 0; st < 3; st++) {
        const sx = -2 + st * 4.6;
        const hw = deckHalfW - 0.5 + st * 0.9;
        c.fillStyle = isRuins
          ? st % 2 === 0
            ? '#746382'
            : '#5e4f6b'
          : st % 2 === 0
            ? '#d5cbb7'
            : '#bfb49e';
        c.strokeStyle = '#2b1e18';
        c.lineWidth = 1.2;
        c.beginPath();
        c.roundRect(sx, -hw, 4.8, hw * 2, 1.4);
        c.fill();
        c.stroke();
      }
      c.restore();
    }

    // 辅助采样拱形曲线点列
    const samples = 20;
    const sampleArchEdge = (yOffset: number): Point2D[] => {
      const arr: Point2D[] = [];
      for (let i = 0; i <= samples; i++) {
        const lx = -halfSpan + (i / samples) * span;
        arr.push({ x: lx, y: yOffset + archAt(lx) });
      }
      return arr;
    };

    const topEdge = sampleArchEdge(-deckHalfW);
    const botEdge = sampleArchEdge(deckHalfW);

    // 4. 远侧雕花栏楯（在桥面之前绘制，形成真实 2.5D 前后遮挡）
    this.paintBridgeBalustrade(c, topEdge, halfSpan, archAt, -deckHalfW, isRuins, false);

    // 5. 近侧 2.5D 石拱券外环与重木托梁立面（桥体立体厚度核心！）
    const fasciaDepth = 9.5;
    const archVaultGrad = c.createLinearGradient(0, deckHalfW - archRise, 0, deckHalfW + fasciaDepth);
    if (isRuins) {
      archVaultGrad.addColorStop(0, '#5a4966');
      archVaultGrad.addColorStop(1, '#34263e');
    } else {
      archVaultGrad.addColorStop(0, '#8d5b30');
      archVaultGrad.addColorStop(0.52, '#69401f');
      archVaultGrad.addColorStop(1, '#9c9282');
    }
    c.fillStyle = archVaultGrad;
    c.strokeStyle = '#2b1e18';
    c.lineWidth = 2;
    c.beginPath();
    c.moveTo(botEdge[0].x, botEdge[0].y);
    for (let i = 1; i < botEdge.length; i++) c.lineTo(botEdge[i].x, botEdge[i].y);
    for (let i = botEdge.length - 1; i >= 0; i--) {
      const lx = botEdge[i].x;
      const vaultCurve = archAt(lx) * 1.38;
      c.lineTo(lx, deckHalfW + fasciaDepth + vaultCurve * 0.42);
    }
    c.closePath();
    c.fill();
    c.stroke();

    // 边梁错缝拱石分格线与铜铆钉
    c.strokeStyle = '#2b1e18';
    c.lineWidth = 1.1;
    const voussoirs = Math.max(7, Math.round(span / 13));
    for (let v = 1; v < voussoirs; v++) {
      const lx = -halfSpan + (v / voussoirs) * span;
      const topY = deckHalfW + archAt(lx);
      c.beginPath();
      c.moveTo(lx, topY + 1);
      c.lineTo(lx, topY + fasciaDepth * 0.78);
      c.stroke();
      if (v % 2 === 1) {
        c.fillStyle = isRuins ? '#c794f5' : '#efc662';
        c.beginPath();
        c.arc(lx - span / (voussoirs * 2), topY + 3.4, 1.4, 0, Math.PI * 2);
        c.fill();
      }
    }

    // 6. 微拱厚涂木石桥面（带逐块桥板色差、木纹、铁铆钉、青石压边与双车辙）
    const deckGrad = c.createLinearGradient(-halfSpan, -deckHalfW, halfSpan, deckHalfW);
    if (isRuins) {
      deckGrad.addColorStop(0, '#6c5875');
      deckGrad.addColorStop(0.5, '#7e6888');
      deckGrad.addColorStop(1, '#594763');
    } else {
      deckGrad.addColorStop(0, '#ba7e46');
      deckGrad.addColorStop(0.5, '#d99f62');
      deckGrad.addColorStop(1, '#ad713b');
    }
    c.fillStyle = deckGrad;
    c.strokeStyle = '#2b1e18';
    c.lineWidth = 2.1;
    c.beginPath();
    c.moveTo(topEdge[0].x, topEdge[0].y);
    for (let i = 1; i < topEdge.length; i++) c.lineTo(topEdge[i].x, topEdge[i].y);
    for (let i = botEdge.length - 1; i >= 0; i--) c.lineTo(botEdge[i].x, botEdge[i].y);
    c.closePath();
    c.fill();
    c.stroke();

    // 逐块横向厚木桥板 + 木纹细丝 + 两端铁钉
    const plankStep = 7.5;
    let pIdx = 0;
    for (let lx = -halfSpan + 5; lx <= halfSpan - 5; lx += plankStep, pIdx++) {
      const ay = archAt(lx);
      if (pIdx % 2 === 0) {
        c.fillStyle = isRuins
          ? 'rgba(255, 235, 255, 0.06)'
          : 'rgba(255, 244, 214, 0.14)';
        c.fillRect(lx, -deckHalfW + 2.5 + ay, plankStep * 0.88, deckHalfW * 2 - 5);
      }
      c.strokeStyle = isRuins ? 'rgba(30, 18, 40, 0.65)' : 'rgba(74, 42, 18, 0.62)';
      c.lineWidth = 1.35;
      c.beginPath();
      c.moveTo(lx, -deckHalfW + 2.2 + ay);
      c.lineTo(lx, deckHalfW - 2.2 + ay);
      c.stroke();

      // 简笔木纹与铆钉
      c.strokeStyle = isRuins ? 'rgba(196, 168, 224, 0.18)' : 'rgba(92, 54, 24, 0.26)';
      c.lineWidth = 0.9;
      c.beginPath();
      c.moveTo(lx + 2.5, -deckHalfW * 0.45 + ay);
      c.lineTo(lx + 2.5, deckHalfW * 0.35 + ay);
      c.stroke();

      c.fillStyle = '#3b2618';
      c.beginPath();
      c.arc(lx + 3.4, -deckHalfW + 4.4 + ay, 1.05, 0, Math.PI * 2);
      c.arc(lx + 3.4, deckHalfW - 4.4 + ay, 1.05, 0, Math.PI * 2);
      c.fill();
    }

    // 桥面双车辙（自然衔接两端古驿道辙印）
    c.strokeStyle = isRuins ? 'rgba(36, 22, 48, 0.36)' : 'rgba(92, 54, 22, 0.3)';
    c.lineWidth = 2.1;
    for (const rOff of [-deckHalfW * 0.33, deckHalfW * 0.33]) {
      c.beginPath();
      for (let i = 0; i <= samples; i++) {
        const lx = -halfSpan + (i / samples) * span;
        const ly = rOff + archAt(lx);
        if (i === 0) c.moveTo(lx, ly);
        else c.lineTo(lx, ly);
      }
      c.stroke();
    }

    // 桥面上下青石压边条（地袱石基）
    for (const edge of [topEdge, botEdge]) {
      c.strokeStyle = isRuins ? '#8b779c' : '#cfc5b0';
      c.lineWidth = 2.6;
      c.beginPath();
      c.moveTo(edge[0].x, edge[0].y);
      for (let i = 1; i < edge.length; i++) c.lineTo(edge[i].x, edge[i].y);
      c.stroke();
    }

    // 7. 近侧立体朱漆雕花栏楯 + 四角汉式青石抱鼓石
    this.paintBridgeBalustrade(c, botEdge, halfSpan, archAt, deckHalfW, isRuins, true);

    for (const sx of [-halfSpan - 3.5, halfSpan + 3.5]) {
      for (const sy of [-deckHalfW - 1.5, deckHalfW + 1.5]) {
        c.fillStyle = isRuins ? '#7c6b8c' : '#cfc6b4';
        c.strokeStyle = '#2b1e18';
        c.lineWidth = 1.6;
        c.beginPath();
        c.arc(sx, sy, 4.4, 0, Math.PI * 2);
        c.fill();
        c.stroke();
        c.fillStyle = 'rgba(255, 250, 236, 0.55)';
        c.beginPath();
        c.arc(sx - 1.2, sy - 1.2, 1.7, 0, Math.PI * 2);
        c.fill();
      }
    }

    c.restore();
  }

  /**
   * 绘制汉风朱漆雕花栏楯（直棂护栏板 + 弧形朱漆寻杖扶手 + 鎏金云头望柱）
   */
  private paintBridgeBalustrade(
    c: CanvasRenderingContext2D,
    baseEdge: Point2D[],
    halfSpan: number,
    archAt: (lx: number) => number,
    yBase: number,
    isRuins: boolean,
    isForeground: boolean,
  ): void {
    const railH = isForeground ? 8.5 : 7.5;
    const lacquerDark = isRuins ? '#54244a' : '#8c2418';
    const lacquerMain = isRuins ? '#7d376c' : '#c83a28';
    const lacquerHi = isRuins ? '#cf8ef0' : '#ff9f7d';
    const goldCap = isRuins ? '#d9a3ff' : '#f7d36b';

    // 直棂透雕栏板竖格
    c.strokeStyle = lacquerDark;
    c.lineWidth = 1.5;
    for (let lx = -halfSpan + 4; lx <= halfSpan - 4; lx += 5.5) {
      const by = yBase + archAt(lx);
      c.beginPath();
      c.moveTo(lx, by);
      c.lineTo(lx, by - railH);
      c.stroke();
    }

    // 半透明雕花华板横撑
    c.strokeStyle = lacquerMain;
    c.lineWidth = 1.6;
    c.beginPath();
    for (let i = 0; i < baseEdge.length; i++) {
      const p = baseEdge[i];
      if (i === 0) c.moveTo(p.x, p.y - railH * 0.48);
      else c.lineTo(p.x, p.y - railH * 0.48);
    }
    c.stroke();

    // 顶层弧形朱漆寻杖扶手（外墨线 + 主朱漆 + 顶部受光亮线）
    c.lineCap = 'round';
    c.strokeStyle = '#2b1e18';
    c.lineWidth = 5.2;
    c.beginPath();
    for (let i = 0; i < baseEdge.length; i++) {
      const p = baseEdge[i];
      if (i === 0) c.moveTo(p.x, p.y - railH);
      else c.lineTo(p.x, p.y - railH);
    }
    c.stroke();

    c.strokeStyle = lacquerMain;
    c.lineWidth = 3.2;
    c.stroke();

    c.strokeStyle = lacquerHi;
    c.lineWidth = 1.1;
    c.beginPath();
    for (let i = 0; i < baseEdge.length; i++) {
      const p = baseEdge[i];
      if (i === 0) c.moveTo(p.x, p.y - railH - 0.9);
      else c.lineTo(p.x, p.y - railH - 0.9);
    }
    c.stroke();

    // 鎏金云头望柱（随跨度自动排布 5~7 根立柱）
    const postCount = halfSpan * 2 >= 120 ? 6 : 4;
    for (let k = 0; k <= postCount; k++) {
      const lx = -halfSpan + (k / postCount) * (halfSpan * 2);
      const by = yBase + archAt(lx);
      const postH = railH + 3.2;

      // 柱身
      c.fillStyle = isRuins ? '#705e82' : '#dfd6c3';
      c.strokeStyle = '#2b1e18';
      c.lineWidth = 1.4;
      c.beginPath();
      c.roundRect(lx - 2.3, by - postH, 4.6, postH + 1, 1.2);
      c.fill();
      c.stroke();

      // 鎏金莲珠柱头
      c.fillStyle = goldCap;
      c.beginPath();
      c.arc(lx, by - postH - 1.2, 2.9, 0, Math.PI * 2);
      c.fill();
      c.stroke();
    }
  }

  private isNearRoadOrNode(
    x: number,
    y: number,
    template: MapTemplateDef,
    curves: RoadSamplePoint[][],
    minNodeDist: number,
    minRoadDist: number,
  ): boolean {
    for (const n of template.nodes) {
      if (Math.hypot(n.x - x, n.y - y) < minNodeDist) return true;
    }
    // 避让全部局部空旷战区，使校场/谷地宽敞可供列阵活动，树木环绕其外缘
    if (template.clearings) {
      for (const cl of template.clearings) {
        if (isPointInZone(x, y, cl, 1.12)) return true;
      }
    }
    for (const pts of curves) {
      for (let i = 0; i < pts.length; i += 2) {
        const localClearance = Math.max(minRoadDist, pts[i].halfWidth + 20);
        if (Math.hypot(pts[i].x - x, pts[i].y - y) < localClearance) return true;
      }
    }
    return false;
  }

  /**
   * 高密度成片林地 + 丰满环境小品生成器（按 Y 深度排序呈现真实 2.5D 重叠遮挡）
   */
  private paintDenseLushScenery(
    c: CanvasRenderingContext2D,
    template: MapTemplateDef,
    theme: Theme,
    curves: RoadSamplePoint[][],
    rand: () => number,
    steleSpots: Point2D[] = [],
  ): void {
    const W = template.worldWidth;
    const H = template.worldHeight;
    const isRuins = theme === 'ruins';
    const items: SceneryItem[] = [];

    const canPlace = (x: number, y: number, minSpace: number): boolean => {
      if (x < 26 || x > W - 26 || y < 34 || y > H - 24) return false;
      if (this.isNearRoadOrNode(x, y, template, curves, 82, 42)) return false;
      for (const st of steleSpots) {
        if (Math.hypot(st.x - x, st.y - y) < 52) return false;
      }
      const biome = getBiomeAt(template, x, y);
      if (biome === 'lake') return false;
      if (template.rivers?.some((r) => isPointInRiver(x, y, r, 18))) return false;
      if (template.zones.some((z) => z.type === 'lake' && isPointInZone(x, y, z, 1.06))) {
        return false;
      }
      for (let i = items.length - 1; i >= Math.max(0, items.length - 180); i--) {
        if (Math.hypot(items[i].x - x, items[i].y - y) < minSpace) return false;
      }
      return true;
    };

    const pickKindForBiome = (biome: BiomeType): SceneryItem['kind'] => {
      const r = rand();
      if (biome === 'forest') {
        if (isRuins) return r < 0.56 ? 'dead_tree' : r < 0.8 ? 'rock' : 'broken_pillar';
        if (r < 0.34) return 'lush_tree';
        if (r < 0.62) return 'ancient_pine';
        if (r < 0.82) return 'bamboo';
        if (r < 0.92) return 'peach_tree';
        return 'shrub';
      }
      if (biome === 'highland') {
        if (isRuins) return r < 0.42 ? 'mountain_peak' : r < 0.72 ? 'broken_pillar' : 'dead_tree';
        if (r < 0.34) return 'mountain_peak';
        if (r < 0.64) return 'maple_tree';
        if (r < 0.84) return 'ancient_pine';
        return 'rock';
      }
      if (biome === 'ruins') {
        if (r < 0.38) return 'broken_pillar';
        if (r < 0.72) return 'dead_tree';
        if (r < 0.9) return 'rock';
        return 'camp_prop';
      }
      // 平原：高密度田园树丛、桃林、古榕、灌木与战场小品（消灭空旷草坪！）
      if (r < 0.3) return 'lush_tree';
      if (r < 0.54) return 'peach_tree';
      if (r < 0.72) return 'ancient_pine';
      if (r < 0.84) return 'shrub';
      if (r < 0.93) return 'rock';
      return 'camp_prop';
    };

    // Pass 1：成簇林地种子（每簇自然聚合 3~6 棵大树 + 周边灌木，打造真实茂密森林群落！）
    const groveCenters = Math.round((W * H) / 28000);
    for (let g = 0; g < groveCenters; g++) {
      const gx = 45 + rand() * (W - 90);
      const gy = 55 + rand() * (H - 95);
      const biome = getBiomeAt(template, gx, gy);
      if (biome === 'lake') continue;
      const clusterSize = biome === 'forest' ? 6 : biome === 'highland' ? 5 : 4;
      const spread = biome === 'forest' ? 76 : 64;

      for (let k = 0; k < clusterSize; k++) {
        const px = gx + (rand() - 0.5) * spread * 2;
        const py = gy + (rand() - 0.5) * spread * 1.3;
        const minSp = biome === 'forest' ? 24 : 30;
        if (!canPlace(px, py, minSp)) continue;
        items.push({
          x: px,
          y: py,
          scale: 0.85 + rand() * 0.45,
          variant: Math.floor(rand() * 4),
          kind: pickKindForBiome(biome),
        });
      }
    }

    // Pass 2：全图补密扫描（填补边角、路侧空地与灌木/岩石/路障小品，彻底杜绝空荡感）
    const fillerAttempts = Math.round((W * H) / 2200);
    for (let i = 0; i < fillerAttempts; i++) {
      const x = 28 + rand() * (W - 56);
      const y = 40 + rand() * (H - 68);
      const biome = getBiomeAt(template, x, y);
      if (biome === 'lake') continue;
      const minSp = biome === 'forest' ? 23 : 32;
      if (!canPlace(x, y, minSp)) continue;
      items.push({
        x,
        y,
        scale: 0.78 + rand() * 0.44,
        variant: Math.floor(rand() * 4),
        kind: pickKindForBiome(biome),
      });
    }

    // Pass 3：沿 Y 轴从上到下排序渲染，呈现层叠浓密的国风 2.5D 树冠层次
    items.sort((a, b) => a.y - b.y);
    for (const it of items) {
      switch (it.kind) {
        case 'lush_tree':
          this.drawLushCanopyTree(c, it.x, it.y, it.scale, it.variant);
          break;
        case 'ancient_pine':
          this.drawAncientPine(c, it.x, it.y, it.scale);
          break;
        case 'peach_tree':
          this.drawPeachTree(c, it.x, it.y, it.scale);
          break;
        case 'maple_tree':
          this.drawMapleTree(c, it.x, it.y, it.scale);
          break;
        case 'bamboo':
          this.drawBambooClump(c, it.x, it.y, it.scale);
          break;
        case 'shrub':
          this.drawShrubCluster(c, it.x, it.y, it.scale, it.variant);
          break;
        case 'mountain_peak':
          this.drawCraggyPeak(c, it.x, it.y, it.scale * 1.12, isRuins);
          break;
        case 'rock':
          this.drawRockCluster(c, it.x, it.y, isRuins ? '#52445c' : '#9b9384', it.scale);
          break;
        case 'dead_tree':
          this.drawDeadTree(c, it.x, it.y, it.scale);
          break;
        case 'broken_pillar':
          this.drawBrokenPillar(c, it.x, it.y, it.scale);
          break;
        case 'camp_prop':
          this.drawCampProp(c, it.x, it.y, it.variant, isRuins);
          break;
        default:
          break;
      }
    }
  }

  /**
   * 立体厚涂古榕/阔叶大树（4 层体积明暗树冠 + 虬曲树干根系 + 左上暖阳叶簇高光）
   */
  private drawLushCanopyTree(
    c: CanvasRenderingContext2D,
    x: number,
    y: number,
    s: number,
    variant: number,
  ): void {
    c.save();
    c.translate(x, y);
    c.scale(s, s);

    // 地面暖褐斜投影
    c.fillStyle = 'rgba(35, 25, 16, 0.28)';
    c.beginPath();
    c.ellipse(6, 6, 24, 9, 0, 0, Math.PI * 2);
    c.fill();

    // 树根小灌木与虬曲树干
    c.fillStyle = '#5e3c22';
    c.strokeStyle = '#2b1e18';
    c.lineWidth = 2.3;
    c.beginPath();
    c.moveTo(-7, 6);
    c.quadraticCurveTo(-4, -4, -5, -18);
    c.lineTo(5, -18);
    c.quadraticCurveTo(4, -4, 8, 6);
    c.closePath();
    c.fill();
    c.stroke();

    // 树干受光高光条
    c.strokeStyle = '#8b5e38';
    c.lineWidth = 1.6;
    c.beginPath();
    c.moveTo(-2.5, 3);
    c.lineTo(-2, -14);
    c.stroke();

    // 多层云团式立体树冠（底层暗影 -> 中层翠绿 -> 受光暖嫩绿 -> 顶光点彩）
    const palettes = [
      ['#26582e', '#41803f', '#72b54d', '#b0dc6e'],
      ['#225134', '#3b7a4a', '#64ad58', '#9dd374'],
      ['#305e28', '#528c3a', '#85be4e', '#c5e276'],
    ];
    const pal = palettes[variant % palettes.length];

    // 1. 整体外轮廓 + 暗底叶层
    c.fillStyle = pal[0];
    c.strokeStyle = '#2b1e18';
    c.lineWidth = 2.4;
    c.beginPath();
    c.arc(-14, -20, 12.5, 0, Math.PI * 2);
    c.arc(14, -19, 12, 0, Math.PI * 2);
    c.arc(0, -20, 15, 0, Math.PI * 2);
    c.arc(-8, -31, 13.5, 0, Math.PI * 2);
    c.arc(9, -30, 12.5, 0, Math.PI * 2);
    c.arc(0, -37, 11.5, 0, Math.PI * 2);
    c.fill();
    c.stroke();

    // 2. 中层饱满叶团
    c.fillStyle = pal[1];
    c.beginPath();
    c.arc(-12, -23, 10, 0, Math.PI * 2);
    c.arc(11, -22, 9.5, 0, Math.PI * 2);
    c.arc(0, -25, 13, 0, Math.PI * 2);
    c.arc(-7, -33, 11.5, 0, Math.PI * 2);
    c.arc(7, -32, 10, 0, Math.PI * 2);
    c.fill();

    // 3. 左上受光亮冠层
    c.fillStyle = pal[2];
    c.beginPath();
    c.arc(-9, -34, 9, 0, Math.PI * 2);
    c.arc(4, -36, 8, 0, Math.PI * 2);
    c.arc(-13, -25, 6.5, 0, Math.PI * 2);
    c.arc(0, -28, 7.5, 0, Math.PI * 2);
    c.fill();

    // 4. 顶光碎叶高光点触（厚涂手绘质感）
    c.fillStyle = pal[3];
    c.beginPath();
    c.arc(-10, -37, 4.2, 0, Math.PI * 2);
    c.arc(-3, -41, 3.6, 0, Math.PI * 2);
    c.arc(5, -38, 3.2, 0, Math.PI * 2);
    c.arc(-15, -27, 2.8, 0, Math.PI * 2);
    c.fill();

    c.restore();
  }

  /**
   * 国风苍松古柏（层叠松云盘枝 + 暗红褐老干 + 粗墨轮廓）
   */
  private drawAncientPine(c: CanvasRenderingContext2D, x: number, y: number, s: number): void {
    c.save();
    c.translate(x, y);
    c.scale(s, s);

    c.fillStyle = 'rgba(35, 25, 16, 0.28)';
    c.beginPath();
    c.ellipse(6, 6, 22, 8, 0, 0, Math.PI * 2);
    c.fill();

    // 苍劲微曲松干
    c.fillStyle = '#5c3921';
    c.strokeStyle = '#2b1e18';
    c.lineWidth = 2.3;
    c.beginPath();
    c.moveTo(-5.5, 6);
    c.quadraticCurveTo(-2, -10, -4, -36);
    c.lineTo(3.5, -36);
    c.quadraticCurveTo(4, -10, 6.5, 6);
    c.closePath();
    c.fill();
    c.stroke();

    // 4 层国画云片松针层（由下到上渐收，每层含深暗底 + 翠绿面 + 顶暖光）
    const tiers = [
      { ty: -14, rx: 22, ry: 8.5 },
      { ty: -24, rx: 19, ry: 8 },
      { ty: -34, rx: 15, ry: 7.2 },
      { ty: -43, rx: 10.5, ry: 6.2 },
    ];
    for (let i = 0; i < tiers.length; i++) {
      const { ty, rx, ry } = tiers[i];
      c.fillStyle = '#214d2c';
      c.strokeStyle = '#2b1e18';
      c.lineWidth = 2.2;
      c.beginPath();
      c.ellipse(0, ty + 1.5, rx, ry, 0, 0, Math.PI * 2);
      c.ellipse(-rx * 0.58, ty + 2, rx * 0.48, ry * 0.78, 0, 0, Math.PI * 2);
      c.ellipse(rx * 0.58, ty + 2, rx * 0.48, ry * 0.78, 0, 0, Math.PI * 2);
      c.fill();
      c.stroke();

      c.fillStyle = i >= 2 ? '#4d8d4a' : '#37733e';
      c.beginPath();
      c.ellipse(-1.5, ty - 0.8, rx * 0.86, ry * 0.74, 0, 0, Math.PI * 2);
      c.fill();

      c.fillStyle = '#82be5d';
      c.beginPath();
      c.ellipse(-rx * 0.25, ty - 2.6, rx * 0.46, ry * 0.42, -0.1, 0, Math.PI * 2);
      c.fill();
    }

    c.restore();
  }

  private drawPeachTree(c: CanvasRenderingContext2D, x: number, y: number, s: number): void {
    c.save();
    c.translate(x, y);
    c.scale(s, s);
    c.fillStyle = 'rgba(43, 30, 24, 0.24)';
    c.beginPath();
    c.ellipse(5, 7, 22, 8, 0, 0, Math.PI * 2);
    c.fill();

    // 落花草地
    c.fillStyle = '#f9c2d6';
    for (const [px, py] of [
      [-14, 7],
      [12, 8],
      [-4, 10],
      [18, 4],
    ]) {
      c.beginPath();
      c.ellipse(px, py, 2.5, 1.3, 0.4, 0, Math.PI * 2);
      c.fill();
    }

    c.fillStyle = '#6c452b';
    c.strokeStyle = '#2b1e18';
    c.lineWidth = 2.3;
    c.beginPath();
    c.moveTo(-6, 6);
    c.quadraticCurveTo(-2, -6, -5, -18);
    c.lineTo(4, -18);
    c.quadraticCurveTo(3, -6, 7, 6);
    c.closePath();
    c.fill();
    c.stroke();

    c.fillStyle = '#d46a89';
    c.beginPath();
    c.arc(-13, -19, 12, 0, Math.PI * 2);
    c.arc(13, -18, 11.5, 0, Math.PI * 2);
    c.arc(0, -24, 15.5, 0, Math.PI * 2);
    c.arc(-7, -32, 11.5, 0, Math.PI * 2);
    c.arc(8, -30, 10.5, 0, Math.PI * 2);
    c.fill();
    c.stroke();

    c.fillStyle = '#f5a5be';
    c.beginPath();
    c.arc(-9, -29, 10.5, 0, Math.PI * 2);
    c.arc(6, -27, 9, 0, Math.PI * 2);
    c.arc(-12, -21, 7, 0, Math.PI * 2);
    c.fill();

    c.fillStyle = '#ffeaf2';
    c.beginPath();
    c.arc(-10, -33, 5, 0, Math.PI * 2);
    c.arc(2, -32, 4, 0, Math.PI * 2);
    c.fill();
    c.restore();
  }

  private drawMapleTree(c: CanvasRenderingContext2D, x: number, y: number, s: number): void {
    c.save();
    c.translate(x, y);
    c.scale(s, s);
    c.fillStyle = 'rgba(43, 30, 24, 0.26)';
    c.beginPath();
    c.ellipse(6, 7, 21, 7.5, 0, 0, Math.PI * 2);
    c.fill();

    c.fillStyle = '#e56830';
    for (const [px, py] of [
      [-12, 7],
      [14, 6],
      [2, 10],
    ]) {
      c.beginPath();
      c.ellipse(px, py, 2.8, 1.4, -0.3, 0, Math.PI * 2);
      c.fill();
    }

    c.fillStyle = '#5e3a22';
    c.strokeStyle = '#2b1e18';
    c.lineWidth = 2.3;
    c.beginPath();
    c.moveTo(-5.5, 6);
    c.lineTo(-3.5, -18);
    c.lineTo(3.5, -18);
    c.lineTo(6, 6);
    c.closePath();
    c.fill();
    c.stroke();

    c.fillStyle = '#a32f1e';
    c.beginPath();
    c.arc(-13, -19, 11.5, 0, Math.PI * 2);
    c.arc(13, -19, 11, 0, Math.PI * 2);
    c.arc(0, -24, 15, 0, Math.PI * 2);
    c.arc(-7, -32, 11.5, 0, Math.PI * 2);
    c.arc(8, -31, 10.5, 0, Math.PI * 2);
    c.fill();
    c.stroke();

    c.fillStyle = '#dc5324';
    c.beginPath();
    c.arc(-8, -28, 10.5, 0, Math.PI * 2);
    c.arc(6, -26, 9, 0, Math.PI * 2);
    c.fill();

    c.fillStyle = '#f59834';
    c.beginPath();
    c.arc(-9, -32, 6.5, 0, Math.PI * 2);
    c.arc(3, -31, 5, 0, Math.PI * 2);
    c.fill();

    c.fillStyle = '#ffd562';
    c.beginPath();
    c.arc(-10, -34, 3.2, 0, Math.PI * 2);
    c.fill();
    c.restore();
  }

  private drawBambooClump(c: CanvasRenderingContext2D, x: number, y: number, s: number): void {
    c.save();
    c.translate(x, y);
    c.scale(s, s);
    c.fillStyle = 'rgba(35, 25, 16, 0.24)';
    c.beginPath();
    c.ellipse(4, 5, 19, 6.5, 0, 0, Math.PI * 2);
    c.fill();

    const stalks = [
      { bx: -11, h: 32, lean: -4 },
      { bx: -5, h: 42, lean: -1 },
      { bx: 1, h: 46, lean: 2 },
      { bx: 7, h: 38, lean: 4 },
      { bx: 12, h: 29, lean: 6 },
    ];
    for (const st of stalks) {
      c.strokeStyle = '#2b1e18';
      c.lineWidth = 4.6;
      c.lineCap = 'round';
      c.beginPath();
      c.moveTo(st.bx, 4);
      c.quadraticCurveTo(st.bx + st.lean * 0.4, -st.h * 0.5, st.bx + st.lean, -st.h);
      c.stroke();

      c.strokeStyle = '#62ac4b';
      c.lineWidth = 2.3;
      c.stroke();

      // 竹节横纹
      c.strokeStyle = '#2b1e18';
      c.lineWidth = 1.2;
      for (let ny = -10; ny > -st.h + 6; ny -= 11) {
        const tx = st.bx + (st.lean * -ny) / st.h;
        c.beginPath();
        c.moveTo(tx - 2.4, ny);
        c.lineTo(tx + 2.4, ny);
        c.stroke();
      }
    }

    // 浓密剑状竹叶冠层
    const leafSpots = [
      [-12, -32, '#3d7d3d'],
      [-2, -43, '#549b47'],
      [8, -38, '#468841'],
      [14, -29, '#6db655'],
      [-7, -38, '#89cc64'],
      [4, -46, '#94d46c'],
    ] as const;
    for (const [lx, ly, col] of leafSpots) {
      c.fillStyle = col;
      c.strokeStyle = '#2b1e18';
      c.lineWidth = 1.3;
      for (const ang of [-0.55, 0.1, 0.65]) {
        c.beginPath();
        c.ellipse(lx + Math.cos(ang) * 5, ly + Math.sin(ang) * 3, 7.5, 2.4, ang, 0, Math.PI * 2);
        c.fill();
        c.stroke();
      }
    }
    c.restore();
  }

  private drawShrubCluster(
    c: CanvasRenderingContext2D,
    x: number,
    y: number,
    s: number,
    variant: number,
  ): void {
    c.save();
    c.translate(x, y);
    c.scale(s, s);
    c.fillStyle = 'rgba(35, 25, 16, 0.22)';
    c.beginPath();
    c.ellipse(3, 4, 15, 5.5, 0, 0, Math.PI * 2);
    c.fill();

    c.fillStyle = '#336c34';
    c.strokeStyle = '#2b1e18';
    c.lineWidth = 2;
    c.beginPath();
    c.arc(-7, -3, 7.5, 0, Math.PI * 2);
    c.arc(6, -2, 7, 0, Math.PI * 2);
    c.arc(0, -7, 8.5, 0, Math.PI * 2);
    c.fill();
    c.stroke();

    c.fillStyle = '#6db34c';
    c.beginPath();
    c.arc(-3, -8, 5.5, 0, Math.PI * 2);
    c.arc(4, -5, 4.2, 0, Math.PI * 2);
    c.fill();

    if (variant % 2 === 0) {
      c.fillStyle = variant === 0 ? '#ffe588' : '#ffb8cf';
      for (const [fx, fy] of [
        [-6, -5],
        [1, -10],
        [6, -3],
      ]) {
        c.beginPath();
        c.arc(fx, fy, 1.9, 0, Math.PI * 2);
        c.fill();
      }
    }
    c.restore();
  }

  private drawCampProp(
    c: CanvasRenderingContext2D,
    x: number,
    y: number,
    variant: number,
    isRuins: boolean,
  ): void {
    c.save();
    c.translate(x, y);
    c.fillStyle = 'rgba(35, 25, 16, 0.22)';
    c.beginPath();
    c.ellipse(3, 5, 14, 5, 0, 0, Math.PI * 2);
    c.fill();

    if (variant % 3 === 0) {
      // 三国木质拒马桩
      c.strokeStyle = '#2b1e18';
      c.lineWidth = 4.2;
      c.lineCap = 'round';
      c.beginPath();
      c.moveTo(-12, 3);
      c.lineTo(12, 3);
      c.moveTo(-9, 6);
      c.lineTo(-3, -7);
      c.moveTo(-3, 6);
      c.lineTo(-9, -7);
      c.moveTo(9, 6);
      c.lineTo(3, -7);
      c.moveTo(3, 6);
      c.lineTo(9, -7);
      c.stroke();
      c.strokeStyle = isRuins ? '#6a564c' : '#a87442';
      c.lineWidth = 2;
      c.stroke();
    } else if (variant % 3 === 1) {
      // 古石碑 / 界碑
      c.fillStyle = isRuins ? '#5a4b63' : '#a49b8a';
      c.strokeStyle = '#2b1e18';
      c.lineWidth = 2;
      c.beginPath();
      c.roundRect(-6, -16, 12, 20, [5, 5, 1, 1]);
      c.fill();
      c.stroke();
      c.fillStyle = isRuins ? '#403448' : '#7f7768';
      c.fillRect(-9, 2, 18, 4);
      c.strokeRect(-9, 2, 18, 4);
    } else {
      // 粮草木桶与辎重堆
      c.fillStyle = '#996432';
      c.strokeStyle = '#2b1e18';
      c.lineWidth = 1.8;
      c.beginPath();
      c.roundRect(-9, -9, 10, 12, 3);
      c.roundRect(1, -6, 9, 10, 3);
      c.fill();
      c.stroke();
      c.strokeStyle = '#3b2614';
      c.lineWidth = 1.3;
      c.beginPath();
      c.moveTo(-9, -4);
      c.lineTo(1, -4);
      c.stroke();
    }
    c.restore();
  }

  private drawCraggyPeak(
    c: CanvasRenderingContext2D,
    x: number,
    y: number,
    s: number,
    isRuins: boolean,
  ): void {
    c.save();
    c.translate(x, y);
    c.scale(s, s);
    c.fillStyle = 'rgba(43, 30, 24, 0.26)';
    c.beginPath();
    c.ellipse(6, 13, 32, 10, 0, 0, Math.PI * 2);
    c.fill();
    c.strokeStyle = '#2b1e18';
    c.lineWidth = 2.5;
    c.lineJoin = 'round';
    c.fillStyle = isRuins ? '#4d3b59' : '#8b7352';
    c.beginPath();
    c.moveTo(-30, 12);
    c.lineTo(-10, -28);
    c.lineTo(8, -16);
    c.lineTo(18, -22);
    c.lineTo(30, 12);
    c.closePath();
    c.fill();
    c.stroke();
    c.fillStyle = isRuins ? '#6a537a' : '#c8ad80';
    c.beginPath();
    c.moveTo(-30, 12);
    c.lineTo(-10, -28);
    c.lineTo(-2, 12);
    c.closePath();
    c.fill();
    // 山麓点缀青苔
    if (!isRuins) {
      c.fillStyle = '#5e9649';
      c.beginPath();
      c.ellipse(-14, 9, 10, 4, 0, 0, Math.PI * 2);
      c.ellipse(12, 10, 9, 3.5, 0, 0, Math.PI * 2);
      c.fill();
    }
    c.restore();
  }

  private drawRockCluster(
    c: CanvasRenderingContext2D,
    x: number,
    y: number,
    color: string,
    s = 1,
  ): void {
    c.save();
    c.translate(x, y);
    c.scale(s, s);
    c.fillStyle = 'rgba(43, 30, 24, 0.22)';
    c.beginPath();
    c.ellipse(3, 5, 16, 6, 0, 0, Math.PI * 2);
    c.fill();
    c.fillStyle = color;
    c.strokeStyle = '#2b1e18';
    c.lineWidth = 2.2;
    c.beginPath();
    c.ellipse(-5, 0, 10, 7, -0.2, 0, Math.PI * 2);
    c.fill();
    c.stroke();
    c.fillStyle = 'rgba(255, 246, 224, 0.3)';
    c.beginPath();
    c.ellipse(-8, -2.5, 4.5, 2.6, -0.2, 0, Math.PI * 2);
    c.fill();
    c.fillStyle = color;
    c.beginPath();
    c.ellipse(7, 3, 7, 5, 0.2, 0, Math.PI * 2);
    c.fill();
    c.stroke();
    c.restore();
  }

  private drawBrokenPillar(c: CanvasRenderingContext2D, x: number, y: number, s = 1): void {
    c.save();
    c.translate(x, y);
    c.scale(s, s);
    c.fillStyle = '#5b4c61';
    c.strokeStyle = '#221826';
    c.lineWidth = 2.2;
    c.fillRect(-7, -20, 14, 24);
    c.strokeRect(-7, -20, 14, 24);
    c.fillStyle = '#7b312f';
    c.fillRect(-6, -18, 12, 5);
    c.restore();
  }

  private drawDeadTree(c: CanvasRenderingContext2D, x: number, y: number, s = 1): void {
    c.save();
    c.translate(x, y);
    c.scale(s, s);
    c.strokeStyle = '#2d222e';
    c.lineWidth = 3.2;
    c.lineCap = 'round';
    c.beginPath();
    c.moveTo(0, 6);
    c.lineTo(-2, -22);
    c.moveTo(-1, -11);
    c.lineTo(-14, -22);
    c.moveTo(-1, -15);
    c.lineTo(13, -26);
    c.stroke();
    c.restore();
  }

  private drawGrassTuft(
    c: CanvasRenderingContext2D,
    x: number,
    y: number,
    theme: Theme,
    rand: () => number,
  ): void {
    c.save();
    c.strokeStyle = theme === 'mountain' ? '#7b683b' : '#467834';
    c.lineWidth = 1.6;
    c.lineCap = 'round';
    c.beginPath();
    c.moveTo(x, y);
    c.lineTo(x - 3.5, y - 5.5);
    c.moveTo(x, y);
    c.lineTo(x + 0.5, y - 6.5);
    c.moveTo(x, y);
    c.lineTo(x + 4, y - 4.8);
    c.stroke();
    if (theme !== 'mountain' && rand() > 0.68) {
      c.fillStyle = rand() > 0.5 ? '#fff3b8' : '#ffd0dc';
      c.beginPath();
      c.arc(x + 2, y - 5.5, 1.8, 0, Math.PI * 2);
      c.fill();
    }
    c.restore();
  }

  private paintZoneCalligraphyLabels(
    c: CanvasRenderingContext2D,
    template: MapTemplateDef,
    isRuins: boolean,
  ): void {
    c.save();
    c.font = 'bold 16px "KaiTi", "STKaiti", "Microsoft YaHei", serif';
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    for (const z of template.zones) {
      if (!z.label) continue;
      let ly = z.y - z.ry * 0.56;
      if (ly < 60) ly = z.y + z.ry * 0.56;
      c.fillStyle = isRuins
        ? 'rgba(220, 178, 255, 0.3)'
        : z.type === 'lake'
          ? 'rgba(240, 250, 255, 0.48)'
          : 'rgba(43, 30, 24, 0.32)';
      c.fillText(z.label, z.x, ly);
    }
    c.restore();
  }

  /**
   * 原版《城邦争霸》2.5D 浮空大陆悬崖峭壁边沿 + 云海流岚（自动在跨关古驿道出口留出关隘石梁）
   */
  private paintFloatingCliffRim(
    c: CanvasRenderingContext2D,
    W: number,
    H: number,
    theme: Theme,
    isSnowStage: boolean,
    roadExits: Array<{ x: number; y: number }>,
  ): void {
    const nearExit = (x: number, y: number) =>
      roadExits.some((e) => Math.hypot(e.x - x, e.y - y) <= 58);

    const isRuins = theme === 'ruins';
    const rockDark = isRuins ? '#24182e' : isSnowStage ? '#4e6073' : '#563d28';
    const rockMid = isRuins ? '#3d2b4c' : isSnowStage ? '#73889e' : '#7b583a';
    const rockLip = isRuins ? '#705885' : isSnowStage ? '#dce9f5' : '#b89464';

    c.save();
    // 1. 底部浮空悬崖厚边（最具立体浮岛感！）
    const step = 38;
    for (let x = 0; x < W; x += step) {
      const mx = x + step * 0.5;
      if (nearExit(mx, H)) continue;
      const jag = Math.sin(x * 0.045) * 5 + Math.cos(x * 0.11) * 3;
      const topY = H - 18 + jag;

      c.fillStyle = rockDark;
      c.beginPath();
      c.moveTo(x - 2, topY + 4);
      c.lineTo(x + step + 2, topY + 4);
      c.lineTo(x + step + 2, H);
      c.lineTo(x - 2, H);
      c.closePath();
      c.fill();

      c.fillStyle = rockMid;
      c.beginPath();
      c.moveTo(x, topY);
      c.lineTo(x + step * 0.55, topY + 2);
      c.lineTo(x + step * 0.48, H);
      c.lineTo(x, H);
      c.closePath();
      c.fill();

      c.strokeStyle = rockLip;
      c.lineWidth = 2.4;
      c.beginPath();
      c.moveTo(x - 1, topY);
      c.lineTo(x + step + 1, topY + 1.5);
      c.stroke();
    }

    // 2. 左右两侧浮空断崖石棱
    const sideStep = 42;
    for (const side of ['left', 'right'] as const) {
      const edgeX = side === 'left' ? 0 : W;
      const dir = side === 'left' ? 1 : -1;
      for (let y = 38; y < H - 16; y += sideStep) {
        const my = y + sideStep * 0.5;
        if (nearExit(edgeX, my)) continue;
        const w = 13 + Math.sin(y * 0.06) * 4;
        c.fillStyle = rockDark;
        c.beginPath();
        c.moveTo(edgeX, y - 2);
        c.lineTo(edgeX + dir * w, y + 4);
        c.lineTo(edgeX + dir * (w - 2), y + sideStep + 2);
        c.lineTo(edgeX, y + sideStep + 2);
        c.closePath();
        c.fill();

        c.strokeStyle = rockLip;
        c.lineWidth = 2;
        c.beginPath();
        c.moveTo(edgeX + dir * w, y + 3);
        c.lineTo(edgeX + dir * (w - 2), y + sideStep);
        c.stroke();
      }
    }

    // 3. 悬崖外缘轻柔云海雾带
    const cloudCol = isRuins
      ? 'rgba(182, 146, 224, 0.18)'
      : 'rgba(255, 252, 244, 0.34)';
    c.fillStyle = cloudCol;
    for (let x = 40; x < W; x += 150) {
      if (nearExit(x, H)) continue;
      c.beginPath();
      c.ellipse(x, H - 3, 62, 11, 0, 0, Math.PI * 2);
      c.fill();
    }
    c.restore();
  }

  private drawAmbientOverlay(
    ctx: CanvasRenderingContext2D,
    template: MapTemplateDef,
    theme: Theme,
    camera: Camera,
    elapsed: number,
    levelId = '',
  ): void {
    ctx.save();
    const W = template.worldWidth;
    const H = template.worldHeight;

    ctx.strokeStyle =
      theme === 'ruins'
        ? 'rgba(216, 145, 255, 0.36)'
        : 'rgba(255, 255, 255, 0.44)';
    ctx.lineWidth = 2;
    for (const z of template.zones) {
      if (z.type !== 'lake') continue;
      for (let i = 0; i < 8; i++) {
        const ang = i * 0.85;
        const wx =
          z.x + Math.cos(ang) * z.rx * 0.56 + Math.sin(elapsed * 1.8 + i) * 10;
        const wy = z.y + Math.sin(ang) * z.ry * 0.52;
        const { sx, sy } = camera.worldToScreen(wx, wy);
        if (sx < -30 || sx > STAGE_WIDTH + 30 || sy < HUD_TOP - 15 || sy > HUD_TOP + VIEW_HEIGHT + 15) {
          continue;
        }
        ctx.beginPath();
        ctx.moveTo(sx - 10, sy);
        ctx.quadraticCurveTo(sx, sy - 3, sx + 10, sy);
        ctx.stroke();
      }
    }

    if (theme === 'ruins') {
      for (let i = 0; i < 26; i++) {
        const wx = (i * 139 + Math.sin(elapsed * 0.8 + i) * 35 + W) % W;
        const wy = H - ((i * 89 + elapsed * 26) % H);
        const { sx, sy } = camera.worldToScreen(wx, wy);
        if (sx < -10 || sx > STAGE_WIDTH + 10 || sy < HUD_TOP - 10 || sy > HUD_TOP + VIEW_HEIGHT + 10) {
          continue;
        }
        ctx.fillStyle = i % 2 === 0 ? 'rgba(186, 106, 255, 0.65)' : 'rgba(255, 198, 92, 0.5)';
        ctx.beginPath();
        ctx.arc(sx, sy, 2.5 + (i % 2), 0, Math.PI * 2);
        ctx.fill();
      }
    } else {
      const isSnow = Boolean(levelId && LEVEL_MAP[levelId]?.snowTheme);
      ctx.fillStyle = isSnow
        ? 'rgba(255, 255, 255, 0.85)'
        : theme === 'mountain'
          ? 'rgba(235, 118, 56, 0.66)'
          : 'rgba(255, 186, 206, 0.68)';
      for (let i = 0; i < (isSnow ? 24 : 18); i++) {
        const wx = (i * 173 + elapsed * (20 + (i % 4) * 5)) % W;
        const wy = (i * 107 + elapsed * (isSnow ? 22 : 13) + Math.sin(elapsed + i) * 18) % H;
        const { sx, sy } = camera.worldToScreen(wx, wy);
        if (sx < -10 || sx > STAGE_WIDTH + 10 || sy < HUD_TOP - 10 || sy > HUD_TOP + VIEW_HEIGHT + 10) {
          continue;
        }
        ctx.beginPath();
        if (isSnow) {
          ctx.arc(sx, sy, 2.2 + (i % 2), 0, Math.PI * 2);
        } else {
          ctx.ellipse(sx, sy, 3.6, 2.1, elapsed + i, 0, Math.PI * 2);
        }
        ctx.fill();
      }
    }

    // 浮空大陆悬崖底缘缓缓飘动的流云团（强化原版《城邦争霸》云上浮岛质感）
    for (let i = 0; i < 5; i++) {
      const wx = ((i * 460 + elapsed * (14 + i * 2)) % (W + 240)) - 120;
      const wy = H - 8;
      const { sx, sy } = camera.worldToScreen(wx, wy);
      if (sx < -120 || sx > STAGE_WIDTH + 120 || sy < -40 || sy > VIEW_HEIGHT + 50) {
        continue;
      }
      ctx.fillStyle =
        theme === 'ruins'
          ? 'rgba(176, 132, 224, 0.16)'
          : 'rgba(255, 253, 246, 0.28)';
      ctx.beginPath();
      ctx.ellipse(sx, sy, 66, 14, 0, 0, Math.PI * 2);
      ctx.ellipse(sx + 32, sy - 4, 42, 11, 0, 0, Math.PI * 2);
      ctx.fill();
    }

    // 高空归雁/白鹤掠影（带地面微弱投影，洛阳焦土改为盘旋黑鸦，赋予水墨画卷鲜活生命力）
    this.drawAmbientBirds(ctx, W, H, theme, camera, elapsed);
    ctx.restore();
  }

  private drawAmbientBirds(
    ctx: CanvasRenderingContext2D,
    W: number,
    H: number,
    theme: Theme,
    camera: Camera,
    elapsed: number,
  ): void {
    const isRuins = theme === 'ruins';
    const flocks = isRuins ? 2 : 2;
    for (let f = 0; f < flocks; f++) {
      const speed = isRuins ? 26 + f * 6 : 34 + f * 9;
      const baseWx = ((elapsed * speed + f * 940) % (W + 320)) - 160;
      const baseWy =
        (isRuins ? H * 0.22 + f * H * 0.32 : H * 0.18 + f * H * 0.34) +
        Math.sin(elapsed * 0.45 + f * 2.1) * 44;

      for (let b = 0; b < 3; b++) {
        const ox = -b * 18;
        const oy = (b === 1 ? -11 : b === 2 ? 12 : 0) + Math.sin(elapsed * 2.4 + b) * 2.5;
        const { sx, sy } = camera.worldToScreen(baseWx + ox, baseWy + oy);
        if (
          sx < -30 ||
          sx > STAGE_WIDTH + 30 ||
          sy < HUD_TOP - 20 ||
          sy > HUD_TOP + VIEW_HEIGHT + 20
        ) {
          continue;
        }
        const flap = Math.sin(elapsed * 7.2 + b * 1.4 + f) * 3.2;

        // 地面柔和投影
        ctx.strokeStyle = 'rgba(26, 20, 14, 0.14)';
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.moveTo(sx + 16 - 5, sy + 24 + flap * 0.5);
        ctx.quadraticCurveTo(sx + 16, sy + 21, sx + 16 + 5, sy + 24 + flap * 0.5);
        ctx.stroke();

        // 飞鸟双翼
        ctx.strokeStyle = isRuins
          ? 'rgba(34, 18, 46, 0.72)'
          : 'rgba(255, 252, 240, 0.85)';
        ctx.lineWidth = 1.9;
        ctx.beginPath();
        ctx.moveTo(sx - 6.5, sy + flap);
        ctx.quadraticCurveTo(sx - 2, sy - 3, sx, sy);
        ctx.quadraticCurveTo(sx + 2, sy - 3, sx + 6.5, sy + flap);
        ctx.stroke();
      }
    }
  }
}
