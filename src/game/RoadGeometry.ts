import type {
  BiomeType,
  MapTemplateDef,
  RiverPathDef,
  RoadClearingDef,
  Theme,
} from '../types';
import { WORLD_HEIGHT, WORLD_WIDTH } from '../data/maps';
import { findShortestPath } from './Pathfinding';

export interface Point2D {
  x: number;
  y: number;
}

export interface RoadSamplePoint extends Point2D {
  halfWidth: number;
}

export const RIVER_BASE_XS = [680, 1000, 1320] as const;

export function getRiverCenterX(baseX: number, worldY: number): number {
  const t = worldY / WORLD_HEIGHT;
  return (
    baseX +
    Math.sin(t * Math.PI * 2 + baseX * 0.01) * 28 +
    Math.cos(t * Math.PI * 3.1) * 10
  );
}

function hashEdge(key: string): number {
  let h = 2166136261;
  for (let i = 0; i < key.length; i++) {
    h ^= key.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return Math.abs(h);
}

export function getCanonicalEdgeKey(aId: string, bId: string): string {
  return aId < bId ? `${aId}|${bId}` : `${bId}|${aId}`;
}

export function sampleEdgeCurve(
  a: Point2D,
  b: Point2D,
  aId: string,
  bId: string,
  theme: Theme,
  segments = 16,
  worldWidth = WORLD_WIDTH,
  worldHeight = WORLD_HEIGHT,
): Point2D[] {
  const reversed = aId > bId;
  const p0 = reversed ? b : a;
  const p3 = reversed ? a : b;
  const key = getCanonicalEdgeKey(aId, bId);
  const hash = hashEdge(key);

  const dx = p3.x - p0.x;
  const dy = p3.y - p0.y;
  const len = Math.max(1, Math.hypot(dx, dy));
  const nx = -dy / len;
  const ny = dx / len;

  const sign = hash % 2 === 0 ? 1 : -1;
  const ampBase =
    theme === 'mountain'
      ? Math.min(82, len * 0.23)
      : theme === 'river'
        ? Math.min(64, len * 0.18)
        : Math.min(72, len * 0.2);

  const isSCurve = (hash >> 3) % 3 !== 0;
  const offset1 = sign * ampBase * (0.76 + ((hash >> 5) % 24) / 100);
  const offset2 = isSCurve
    ? -sign * ampBase * (0.7 + ((hash >> 9) % 26) / 100)
    : sign * ampBase * 0.62;

  const clampY = (y: number) => Math.max(66, Math.min(worldHeight - 66, y));
  const clampX = (x: number) => Math.max(54, Math.min(worldWidth - 54, x));

  const p1: Point2D = {
    x: clampX(p0.x + dx * 0.33 + nx * offset1),
    y: clampY(p0.y + dy * 0.33 + ny * offset1),
  };
  const p2: Point2D = {
    x: clampX(p0.x + dx * 0.67 + nx * offset2),
    y: clampY(p0.y + dy * 0.67 + ny * offset2),
  };

  const pts: Point2D[] = [];
  for (let i = 0; i <= segments; i++) {
    const t = i / segments;
    const u = 1 - t;
    const x =
      u * u * u * p0.x +
      3 * u * u * t * p1.x +
      3 * u * t * t * p2.x +
      t * t * t * p3.x;
    const y =
      u * u * u * p0.y +
      3 * u * u * t * p1.y +
      3 * u * t * t * p2.y +
      t * t * t * p3.y;
    pts.push({ x, y });
  }

  if (reversed) {
    pts.reverse();
  }
  return pts;
}

/**
 * 非等宽有机道路半宽函数：
 * - 干道/主城连接路更宽阔（16–26px 半宽），山隘/侧翼小道与桥梁处自然收窄（10–14px 半宽）
 * - 沿路 t ∈ [0,1] 平滑起伏并在城镇入口处自然喇叭口加宽，消除道路同质化！
 */
export function getRoadHalfWidth(
  aId: string,
  bId: string,
  t: number,
  theme: Theme,
  p: Point2D,
  template?: MapTemplateDef,
): number {
  const key = getCanonicalEdgeKey(aId, bId);
  const hash = hashEdge(key);
  const canonicalT = aId > bId ? 1 - t : t;

  const touchesCap = aId.startsWith('cap_') || bId.startsWith('cap_');
  const baseByTheme =
    theme === 'mountain' ? 12.2 : theme === 'ruins' ? 14.5 : theme === 'river' ? 14.0 : 15.2;
  const edgeVariety = ((hash >> 2) % 7) - 2; // -2 ~ +4
  const majorBonus = touchesCap ? 3.5 : 0;

  const phase1 = ((hash >> 6) % 314) / 100;
  const phase2 = ((hash >> 11) % 314) / 100;
  // 道路中段自然起伏（部分段落形成宽阔会车/列阵带，部分路段收束成咽喉）
  const swell =
    Math.sin(canonicalT * Math.PI) * (3.2 + ((hash >> 14) % 4)) * Math.cos(canonicalT * Math.PI * 1.6 + phase1) +
    Math.sin(canonicalT * Math.PI * 2.5 + phase2) * 2.4;

  // 城镇出入口喇叭口自然过渡加宽
  const endDist = Math.min(canonicalT, 1 - canonicalT);
  const flare = endDist < 0.16 ? ((0.16 - endDist) / 0.16) * 5.2 : 0;

  let halfW = baseByTheme + edgeVariety + majorBonus + swell + flare;

  if (template) {
    const biome = getBiomeAt(template, p.x, p.y);
    if (biome === 'plains') halfW += 3.0;
    else if (biome === 'highland') halfW -= 1.6;
    else if (biome === 'lake') halfW = Math.min(halfW, 13.0);

    // 涉水桥段收窄契合拱桥宽度
    if (template.rivers?.some((r) => isPointInRiver(p.x, p.y, r, 14))) {
      halfW = Math.min(halfW, 12.5);
    }

    // 途径空旷战区边缘平滑过渡增宽
    if (template.clearings) {
      for (const cl of template.clearings) {
        if (isPointInZone(p.x, p.y, cl, 1.15)) {
          halfW = Math.max(halfW, 21.5);
        }
      }
    }
  }

  return Math.max(9.5, Math.min(28.5, halfW));
}

export function sampleEdgeCurveWithWidths(
  a: Point2D,
  b: Point2D,
  aId: string,
  bId: string,
  theme: Theme,
  segments = 24,
  worldWidth = WORLD_WIDTH,
  worldHeight = WORLD_HEIGHT,
  template?: MapTemplateDef,
): RoadSamplePoint[] {
  const pts = sampleEdgeCurve(a, b, aId, bId, theme, segments, worldWidth, worldHeight);
  const denom = Math.max(1, pts.length - 1);
  return pts.map((p, idx) => ({
    x: p.x,
    y: p.y,
    halfWidth: getRoadHalfWidth(aId, bId, idx / denom, theme, p, template),
  }));
}

interface CachedRiverGeom {
  pts: Point2D[];
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
}

const riverPolyCache = new WeakMap<RiverPathDef, Map<number, CachedRiverGeom>>();

function getCachedRiverGeom(river: RiverPathDef, subSteps: number): CachedRiverGeom {
  let byStep = riverPolyCache.get(river);
  if (!byStep) {
    byStep = new Map();
    riverPolyCache.set(river, byStep);
  }
  const hit = byStep.get(subSteps);
  if (hit) return hit;

  const src = river.points;
  const out: Point2D[] = [];
  if (src.length < 2) {
    out.push(...src);
  } else {
    for (let i = 0; i < src.length - 1; i++) {
      const p0 = src[Math.max(0, i - 1)];
      const p1 = src[i];
      const p2 = src[i + 1];
      const p3 = src[Math.min(src.length - 1, i + 2)];
      for (let s = 0; s < subSteps; s++) {
        const t = s / subSteps;
        const t2 = t * t;
        const t3 = t2 * t;
        const x =
          0.5 *
          (2 * p1.x +
            (-p0.x + p2.x) * t +
            (2 * p0.x - 5 * p1.x + 4 * p2.x - p3.x) * t2 +
            (-p0.x + 3 * p1.x - 3 * p2.x + p3.x) * t3);
        const y =
          0.5 *
          (2 * p1.y +
            (-p0.y + p2.y) * t +
            (2 * p0.y - 5 * p1.y + 4 * p2.y - p3.y) * t2 +
            (-p0.y + 3 * p1.y - 3 * p2.y + p3.y) * t3);
        out.push({ x, y });
      }
    }
    out.push(src[src.length - 1]);
  }

  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;
  for (const p of out) {
    if (p.x < minX) minX = p.x;
    if (p.x > maxX) maxX = p.x;
    if (p.y < minY) minY = p.y;
    if (p.y > maxY) maxY = p.y;
  }
  const entry: CachedRiverGeom = { pts: out, minX, maxX, minY, maxY };
  byStep.set(subSteps, entry);
  return entry;
}

/** 将一条 RiverPathDef 折线细分为平滑的 Catmull-Rom 河道采样点（自动缓存） */
export function sampleRiverPolyline(river: RiverPathDef, subSteps = 10): Point2D[] {
  return getCachedRiverGeom(river, subSteps).pts;
}

export function pointToSegmentDist(p: Point2D, a: Point2D, b: Point2D): number {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const lenSq = dx * dx + dy * dy;
  if (lenSq < 1e-6) return Math.hypot(p.x - a.x, p.y - a.y);
  const t = Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / lenSq));
  return Math.hypot(p.x - (a.x + t * dx), p.y - (a.y + t * dy));
}

export function isPointInZone(
  x: number,
  y: number,
  z: { x: number; y: number; rx: number; ry: number; rotation?: number },
  scale = 1.0,
): boolean {
  const dx = x - z.x;
  const dy = y - z.y;
  const rot = -(z.rotation ?? 0);
  const cos = Math.cos(rot);
  const sin = Math.sin(rot);
  const lx = dx * cos - dy * sin;
  const ly = dx * sin + dy * cos;
  const rx = z.rx * scale;
  const ry = z.ry * scale;
  return (lx * lx) / (rx * rx) + (ly * ly) / (ry * ry) <= 1.0;
}

export function isPointInRiver(x: number, y: number, river: RiverPathDef, pad = 0): boolean {
  const g = getCachedRiverGeom(river, 6);
  const halfW = river.width * 0.5 + pad;
  if (x < g.minX - halfW || x > g.maxX + halfW || y < g.minY - halfW || y > g.maxY + halfW) {
    return false;
  }
  const pts = g.pts;
  for (let i = 0; i < pts.length - 1; i++) {
    if (pointToSegmentDist({ x, y }, pts[i], pts[i + 1]) <= halfW) {
      return true;
    }
  }
  return false;
}

/**
 * 查询某世界坐标所处的主导地貌（用于地形战术判定：山林掩护 / 高地增伤 / 水域东吴专精）
 */
export function getBiomeAt(
  template: MapTemplateDef,
  x: number,
  y: number,
): BiomeType {
  // 优先级：湖泊/河道 > 高地 > 山林 > 废墟 > 平原
  if (template.rivers) {
    for (const r of template.rivers) {
      if (isPointInRiver(x, y, r, 10)) return 'lake';
    }
  }
  for (const z of template.zones) {
    if (z.type === 'lake' && isPointInZone(x, y, z, 1.02)) return 'lake';
  }
  for (const z of template.zones) {
    if (z.type === 'highland' && isPointInZone(x, y, z, 0.96)) return 'highland';
  }
  for (const z of template.zones) {
    if (z.type === 'forest' && isPointInZone(x, y, z, 0.98)) return 'forest';
  }
  for (const z of template.zones) {
    if (z.type === 'ruins' && isPointInZone(x, y, z, 1.0)) return 'ruins';
  }
  return template.theme === 'ruins' ? 'ruins' : 'plains';
}

export interface RiverBridgeSpot {
  x: number;
  y: number;
  angle: number;
  /** 沿道路方向的真实跨水净距（自动适配斜交河道与宽窄水系） */
  span?: number;
  /** 桥面半宽（自动衔接所在路段路宽） */
  halfWidth?: number;
  /** 是否跨越魔化紫水河道 */
  corrupted?: boolean;
}

function segmentIntersect(
  a: Point2D,
  b: Point2D,
  c: Point2D,
  d: Point2D,
): Point2D | null {
  const rX = b.x - a.x;
  const rY = b.y - a.y;
  const sX = d.x - c.x;
  const sY = d.y - c.y;
  const denom = rX * sY - rY * sX;
  if (Math.abs(denom) < 1e-6) return null;
  const u = ((c.x - a.x) * rY - (c.y - a.y) * rX) / denom;
  const t = ((c.x - a.x) * sY - (c.y - a.y) * sX) / denom;
  if (t >= 0 && t <= 1 && u >= 0 && u <= 1) {
    return { x: a.x + t * rX, y: a.y + t * rY };
  }
  return null;
}

/** 兼容旧接口 + 自动探测道路与自定义河道/湖泊水域交点及真实跨度以架设 2.5D 拱桥 */
export function findRiverBridgeSpots(
  pts: Point2D[],
  template?: MapTemplateDef,
): RiverBridgeSpot[] {
  const bridges: RiverBridgeSpot[] = [];

  const sampleHalfWidthAt = (idx: number): number => {
    const p = pts[Math.max(0, Math.min(pts.length - 1, idx))] as Partial<RoadSamplePoint>;
    return Math.max(17, Math.min(25, (p.halfWidth ?? 18) + 1.5));
  };

  const pushBridge = (
    x: number,
    y: number,
    angle: number,
    span = 96,
    halfWidth = 19,
    corrupted = false,
  ) => {
    // 避开城池节点核心（湖心岛城池 76px，普通岸畔城镇 56px 以便临水城口也能完整架桥）
    if (template) {
      for (const n of template.nodes) {
        if (n.type === 'tower_slot') continue;
        const minClear = getBiomeAt(template, n.x, n.y) === 'lake' ? 76 : 56;
        if (Math.hypot(n.x - x, n.y - y) < minClear) {
          return;
        }
      }
    }
    if (!bridges.some((br) => Math.hypot(br.x - x, br.y - y) < 60)) {
      bridges.push({ x, y, angle, span, halfWidth, corrupted });
    }
  };

  if (template) {
    // 1. 检测自定义河道交叉点并按交角计算真实跨河桥长
    if (template.rivers) {
      for (const river of template.rivers) {
        const rPts = sampleRiverPolyline(river, 8);
        for (let i = 0; i < pts.length - 1; i++) {
          const a = pts[i];
          const b = pts[i + 1];
          const roadAng = Math.atan2(b.y - a.y, b.x - a.x);
          for (let j = 0; j < rPts.length - 1; j++) {
            const hit = segmentIntersect(a, b, rPts[j], rPts[j + 1]);
            if (hit) {
              const rivAng = Math.atan2(
                rPts[j + 1].y - rPts[j].y,
                rPts[j + 1].x - rPts[j].x,
              );
              const sinCross = Math.max(0.46, Math.abs(Math.sin(roadAng - rivAng)));
              const span = Math.max(86, Math.min(168, (river.width + 24) / sinCross));
              const hw = (sampleHalfWidthAt(i) + sampleHalfWidthAt(i + 1)) * 0.5;
              pushBridge(
                hit.x,
                hit.y,
                roadAng,
                span,
                hw,
                Boolean(river.corrupted),
              );
            }
          }
        }
      }
    }
    // 2. 检测穿过湖泊水域边缘/湖面的长路段（中段架设长栈拱桥）
    for (const z of template.zones) {
      if (z.type !== 'lake') continue;
      let runStart = -1;
      for (let i = 0; i < pts.length; i++) {
        const inside = isPointInZone(pts[i].x, pts[i].y, z, 0.92);
        if (inside && runStart === -1) {
          runStart = i;
        } else if ((!inside || i === pts.length - 1) && runStart !== -1) {
          const runEnd = inside ? i : i - 1;
          if (runEnd - runStart >= 2) {
            const mid = Math.floor((runStart + runEnd) / 2);
            const pPrev = pts[Math.max(0, mid - 1)];
            const pNext = pts[Math.min(pts.length - 1, mid + 1)];
            const chord = Math.hypot(
              pts[runEnd].x - pts[runStart].x,
              pts[runEnd].y - pts[runStart].y,
            );
            const span = Math.max(94, Math.min(176, chord + 26));
            pushBridge(
              pts[mid].x,
              pts[mid].y,
              Math.atan2(pNext.y - pPrev.y, pNext.x - pPrev.x),
              span,
              sampleHalfWidthAt(mid),
              false,
            );
          }
          runStart = -1;
        }
      }
    }
    return bridges;
  }

  // 无 template 时回退兼容旧三河线检测
  for (const baseX of RIVER_BASE_XS) {
    for (let i = 0; i < pts.length - 1; i++) {
      const a = pts[i];
      const b = pts[i + 1];
      const da = a.x - getRiverCenterX(baseX, a.y);
      const db = b.x - getRiverCenterX(baseX, b.y);
      if ((da <= 0 && db >= 0) || (da >= 0 && db <= 0)) {
        const denom = Math.abs(da) + Math.abs(db);
        const t = denom < 1e-4 ? 0.5 : Math.abs(da) / denom;
        const x = a.x + (b.x - a.x) * t;
        const y = a.y + (b.y - a.y) * t;
        pushBridge(x, y, Math.atan2(b.y - a.y, b.x - a.x), 96, sampleHalfWidthAt(i));
        break;
      }
    }
  }
  return bridges;
}

export function buildCurvedRoadWaypoints(
  template: MapTemplateDef,
  nodeIds: string[],
  theme: Theme,
  laneOffset = 0,
): Point2D[] {
  if (nodeIds.length === 0) return [];
  const nodeMap = new Map(template.nodes.map((n) => [n.id, n]));
  const wW = template.worldWidth ?? WORLD_WIDTH;
  const wH = template.worldHeight ?? WORLD_HEIGHT;

  if (nodeIds.length === 1) {
    const n = nodeMap.get(nodeIds[0]);
    return n ? [{ x: n.x, y: n.y + laneOffset * 0.4 }] : [];
  }

  const out: Point2D[] = [];
  for (let i = 0; i < nodeIds.length - 1; i++) {
    const aId = nodeIds[i];
    const bId = nodeIds[i + 1];
    const na = nodeMap.get(aId);
    const nb = nodeMap.get(bId);
    if (!na || !nb) continue;
    const sampled = sampleEdgeCurve(na, nb, aId, bId, theme, 10, wW, wH);
    const startIdx = i === 0 ? 0 : 1;
    for (let k = startIdx; k < sampled.length; k++) {
      const p = sampled[k];
      // 沿道路局部法向量散开车道，横向路与纵向路均能自然展开队形！
      const pPrev = sampled[Math.max(0, k - 1)];
      const pNext = sampled[Math.min(sampled.length - 1, k + 1)];
      const dx = pNext.x - pPrev.x;
      const dy = pNext.y - pPrev.y;
      const len = Math.max(1, Math.hypot(dx, dy));
      const nx = -dy / len;
      const ny = dx / len;
      const edgeScale = k === 0 || k === sampled.length - 1 ? 0.35 : 1.0;
      out.push({
        x: Math.max(48, Math.min(wW - 48, p.x + nx * laneOffset * edgeScale)),
        y: Math.max(58, Math.min(wH - 58, p.y + ny * laneOffset * edgeScale)),
      });
    }
  }
  return out;
}

interface RoadEdgeCache {
  edgeIndex: number;
  aId: string;
  bId: string;
  pts: RoadSamplePoint[];
  cumLen: number[];
  totalLen: number;
}

interface RoadSegmentCache {
  ax: number;
  ay: number;
  bx: number;
  by: number;
  halfWidth: number;
  edgeIndex: number;
  segIndex: number;
}

interface RoadNetworkCache {
  edges: RoadEdgeCache[];
  segments: RoadSegmentCache[];
  plazas: Array<{ id: string; x: number; y: number; r: number }>;
  clearings: RoadClearingDef[];
}

const roadNetCache = new WeakMap<MapTemplateDef, Map<Theme, RoadNetworkCache>>();

function getRoadNetwork(template: MapTemplateDef, theme: Theme): RoadNetworkCache {
  let byTheme = roadNetCache.get(template);
  if (!byTheme) {
    byTheme = new Map();
    roadNetCache.set(template, byTheme);
  }
  const hit = byTheme.get(theme);
  if (hit) return hit;

  const nodeMap = new Map(template.nodes.map((n) => [n.id, n]));
  const edges: RoadEdgeCache[] = [];
  const segments: RoadSegmentCache[] = [];

  for (let eIdx = 0; eIdx < template.edges.length; eIdx++) {
    const [aId, bId] = template.edges[eIdx];
    const a = nodeMap.get(aId);
    const b = nodeMap.get(bId);
    if (!a || !b) continue;
    const pts = sampleEdgeCurveWithWidths(
      a,
      b,
      aId,
      bId,
      theme,
      16,
      template.worldWidth,
      template.worldHeight,
      template,
    );
    const cumLen: number[] = [0];
    for (let i = 1; i < pts.length; i++) {
      cumLen.push(
        cumLen[i - 1] + Math.hypot(pts[i].x - pts[i - 1].x, pts[i].y - pts[i - 1].y),
      );
    }
    const edgeIdx = edges.length;
    edges.push({
      edgeIndex: edgeIdx,
      aId,
      bId,
      pts,
      cumLen,
      totalLen: cumLen[cumLen.length - 1] ?? 0,
    });

    for (let i = 0; i < pts.length - 1; i++) {
      segments.push({
        ax: pts[i].x,
        ay: pts[i].y,
        bx: pts[i + 1].x,
        by: pts[i + 1].y,
        halfWidth: (pts[i].halfWidth + pts[i + 1].halfWidth) * 0.5,
        edgeIndex: edgeIdx,
        segIndex: i,
      });
    }
  }

  const plazas = template.nodes
    .filter((n) => n.type !== 'tower_slot')
    .map((n) => ({
      id: n.id,
      x: n.x,
      y: n.y,
      r: n.type === 'capital' ? 52 : 42,
    }));

  const clearings = template.clearings ? [...template.clearings] : [];

  const entry: RoadNetworkCache = { edges, segments, plazas, clearings };
  byTheme.set(theme, entry);
  return entry;
}

function projectOntoEllipseRim(
  x: number,
  y: number,
  cl: RoadClearingDef,
  scale = 0.96,
): { x: number; y: number; dist: number; inside: boolean } {
  const dx = x - cl.x;
  const dy = y - cl.y;
  const rot = -(cl.rotation ?? 0);
  const cos = Math.cos(rot);
  const sin = Math.sin(rot);
  const lx = dx * cos - dy * sin;
  const ly = dx * sin + dy * cos;
  const rx = Math.max(10, cl.rx * scale);
  const ry = Math.max(10, cl.ry * scale);
  const norm = Math.hypot(lx / rx, ly / ry);
  if (norm <= 1.0) {
    return { x, y, dist: 0, inside: true };
  }
  const clx = lx / norm;
  const cly = ly / norm;
  const wx = cl.x + clx * cos + cly * sin;
  const wy = cl.y - clx * sin + cly * cos;
  return { x: wx, y: wy, dist: Math.hypot(x - wx, y - wy), inside: false };
}

/**
 * 将任意坐标约束到可通行网络内：
 * 1) 城池广场内 2) 局部空旷战区内 3) 非等宽道路的实际局部路面宽度内！
 * 若超出，则平滑投影到最近可通行边界（路面缘 / 空地缘 / 广场缘）。
 */
export function clampPointToRoadNetwork(
  template: MapTemplateDef,
  theme: Theme,
  x: number,
  y: number,
  inset = 2.5,
): { x: number; y: number; distToRoad: number } {
  const net = getRoadNetwork(template, theme);

  // 1. 城池广场内直接放行
  let bestOutDist = Infinity;
  let bestOutX = x;
  let bestOutY = y;

  for (const pl of net.plazas) {
    const d = Math.hypot(x - pl.x, y - pl.y);
    const maxR = Math.max(18, pl.r - inset);
    if (d <= maxR) {
      return { x, y, distToRoad: 0 };
    }
    const over = d - maxR;
    if (over < bestOutDist && d > 1e-4) {
      bestOutDist = over;
      bestOutX = pl.x + ((x - pl.x) / d) * maxR;
      bestOutY = pl.y + ((y - pl.y) / d) * maxR;
    }
  }

  // 2. 局部空旷战区内直接放行（士兵可在空旷地带自由列阵与周旋）
  for (const cl of net.clearings) {
    const proj = projectOntoEllipseRim(x, y, cl, 0.96);
    if (proj.inside) {
      return { x, y, distToRoad: 0 };
    }
    if (proj.dist < bestOutDist) {
      bestOutDist = proj.dist;
      bestOutX = proj.x;
      bestOutY = proj.y;
    }
  }

  // 3. 检查非等宽道路局部路面宽度
  for (const seg of net.segments) {
    const dx = seg.bx - seg.ax;
    const dy = seg.by - seg.ay;
    const lenSq = dx * dx + dy * dy;
    const t =
      lenSq < 1e-6
        ? 0
        : Math.max(0, Math.min(1, ((x - seg.ax) * dx + (y - seg.ay) * dy) / lenSq));
    const px = seg.ax + t * dx;
    const py = seg.ay + t * dy;
    const d = Math.hypot(x - px, y - py);
    const allowed = Math.max(7.5, seg.halfWidth - inset);
    if (d <= allowed) {
      return { x, y, distToRoad: d };
    }
    const over = d - allowed;
    if (over < bestOutDist && d > 1e-4) {
      bestOutDist = over;
      bestOutX = px + ((x - px) / d) * allowed;
      bestOutY = py + ((y - py) / d) * allowed;
    }
  }

  return {
    x: bestOutX,
    y: bestOutY,
    distToRoad: bestOutDist,
  };
}

export function isPointOnRoadNetwork(
  template: MapTemplateDef,
  theme: Theme,
  x: number,
  y: number,
  tolerance = 4,
): boolean {
  const net = getRoadNetwork(template, theme);
  for (const pl of net.plazas) {
    if (Math.hypot(x - pl.x, y - pl.y) <= pl.r + tolerance) return true;
  }
  for (const cl of net.clearings) {
    if (isPointInZone(x, y, cl, 1.0 + tolerance / 120)) return true;
  }
  for (const seg of net.segments) {
    if (
      pointToSegmentDist(
        { x, y },
        { x: seg.ax, y: seg.ay },
        { x: seg.bx, y: seg.by },
      ) <=
      seg.halfWidth + tolerance
    ) {
      return true;
    }
  }
  return false;
}

function findNearestRoadEdgeSpot(
  net: RoadNetworkCache,
  x: number,
  y: number,
): { edgeIndex: number; segIndex: number; proj: Point2D; dist: number } | null {
  let bestDist = Infinity;
  let best: { edgeIndex: number; segIndex: number; proj: Point2D; dist: number } | null = null;
  for (const seg of net.segments) {
    const dx = seg.bx - seg.ax;
    const dy = seg.by - seg.ay;
    const lenSq = dx * dx + dy * dy;
    const t =
      lenSq < 1e-6
        ? 0
        : Math.max(0, Math.min(1, ((x - seg.ax) * dx + (y - seg.ay) * dy) / lenSq));
    const px = seg.ax + t * dx;
    const py = seg.ay + t * dy;
    const d = Math.hypot(x - px, y - py);
    if (d < bestDist) {
      bestDist = d;
      best = {
        edgeIndex: seg.edgeIndex,
        segIndex: seg.segIndex,
        proj: { x: px, y: py },
        dist: d,
      };
    }
  }
  return best;
}

function isLineSegmentWalkable(
  template: MapTemplateDef,
  theme: Theme,
  ax: number,
  ay: number,
  bx: number,
  by: number,
  samples = 10,
): boolean {
  for (let i = 1; i < samples; i++) {
    const t = i / samples;
    if (
      !isPointOnRoadNetwork(
        template,
        theme,
        ax + (bx - ax) * t,
        ay + (by - ay) * t,
        2,
      )
    ) {
      return false;
    }
  }
  return true;
}

/**
 * 任意路网点到点寻路：支持鼠标调动部队前往任意路间点、空旷战区或城池，全程沿道路网平滑行军！
 */
export function buildRoadPathToPoint(
  template: MapTemplateDef,
  theme: Theme,
  startX: number,
  startY: number,
  targetX: number,
  targetY: number,
  laneOffset = 0,
): Point2D[] {
  const dest = clampPointToRoadNetwork(template, theme, targetX, targetY, 3);
  const directDist = Math.hypot(dest.x - startX, dest.y - startY);
  if (directDist <= 10) {
    return [{ x: dest.x, y: dest.y }];
  }

  // 短距离且整段位于同一片空旷战区/广场/宽路内：直接直线微调队形，响应丝滑
  if (
    directDist <= 280 &&
    isLineSegmentWalkable(template, theme, startX, startY, dest.x, dest.y, 10)
  ) {
    return [{ x: dest.x, y: dest.y }];
  }

  const net = getRoadNetwork(template, theme);
  const startSpot = findNearestRoadEdgeSpot(net, startX, startY);
  const destSpot = findNearestRoadEdgeSpot(net, dest.x, dest.y);
  if (!startSpot || !destSpot) {
    return [{ x: dest.x, y: dest.y }];
  }

  const dedupe = (pts: Point2D[]): Point2D[] => {
    const out: Point2D[] = [];
    for (const p of pts) {
      const prev = out[out.length - 1];
      if (!prev || Math.hypot(p.x - prev.x, p.y - prev.y) > 7) {
        out.push(p);
      }
    }
    return out.length > 0 ? out : [{ x: dest.x, y: dest.y }];
  };

  // 同属一条道路边：沿曲线采样直接推进到路间点
  if (startSpot.edgeIndex === destSpot.edgeIndex) {
    const edge = net.edges[startSpot.edgeIndex];
    const pts: Point2D[] = [];
    const sIdx = startSpot.segIndex;
    const dIdx = destSpot.segIndex;
    if (sIdx <= dIdx) {
      for (let i = sIdx + 1; i <= dIdx; i++) {
        pts.push({ x: edge.pts[i].x, y: edge.pts[i].y });
      }
    } else {
      for (let i = sIdx; i >= dIdx + 1; i--) {
        pts.push({ x: edge.pts[i].x, y: edge.pts[i].y });
      }
    }
    pts.push({ x: dest.x, y: dest.y });
    return dedupe(pts);
  }

  // 跨边寻路：在起点边两端点 × 终点边两端点（至多 4 种组合）中挑选路程最短的连通路线
  const sEdge = net.edges[startSpot.edgeIndex];
  const dEdge = net.edges[destSpot.edgeIndex];
  const nodeMap = new Map(template.nodes.map((n) => [n.id, n]));

  const startEnds: Array<{ nodeId: string; toA: boolean; dist: number }> = [
    { nodeId: sEdge.aId, toA: true, dist: sEdge.cumLen[startSpot.segIndex] },
    {
      nodeId: sEdge.bId,
      toA: false,
      dist: sEdge.totalLen - sEdge.cumLen[startSpot.segIndex],
    },
  ];
  const destEnds: Array<{ nodeId: string; fromA: boolean; dist: number }> = [
    { nodeId: dEdge.aId, fromA: true, dist: dEdge.cumLen[destSpot.segIndex] },
    {
      nodeId: dEdge.bId,
      fromA: false,
      dist: dEdge.totalLen - dEdge.cumLen[destSpot.segIndex],
    },
  ];

  let bestCost = Infinity;
  let bestChoice: {
    sEnd: (typeof startEnds)[number];
    dEnd: (typeof destEnds)[number];
    nodePath: string[];
  } | null = null;

  for (const sEnd of startEnds) {
    for (const dEnd of destEnds) {
      const nodePath = findShortestPath(template, sEnd.nodeId, dEnd.nodeId);
      if (nodePath.length === 0) continue;
      if (nodePath[nodePath.length - 1] !== dEnd.nodeId) continue;

      let midCost = 0;
      for (let i = 0; i < nodePath.length - 1; i++) {
        const na = nodeMap.get(nodePath[i]);
        const nb = nodeMap.get(nodePath[i + 1]);
        if (na && nb) midCost += Math.hypot(nb.x - na.x, nb.y - na.y);
      }
      const total = sEnd.dist + midCost + dEnd.dist;
      if (total < bestCost) {
        bestCost = total;
        bestChoice = { sEnd, dEnd, nodePath };
      }
    }
  }

  if (!bestChoice) {
    return [{ x: dest.x, y: dest.y }];
  }

  const out: Point2D[] = [];

  // 1) 起点边剩余曲线段
  if (bestChoice.sEnd.toA) {
    for (let i = startSpot.segIndex; i >= 0; i--) {
      out.push({ x: sEdge.pts[i].x, y: sEdge.pts[i].y });
    }
  } else {
    for (let i = startSpot.segIndex + 1; i < sEdge.pts.length; i++) {
      out.push({ x: sEdge.pts[i].x, y: sEdge.pts[i].y });
    }
  }

  // 2) 中间多边完整曲线
  if (bestChoice.nodePath.length >= 2) {
    const midPts = buildCurvedRoadWaypoints(
      template,
      bestChoice.nodePath,
      theme,
      laneOffset,
    );
    for (let i = 1; i < midPts.length; i++) {
      out.push(midPts[i]);
    }
  }

  // 3) 终点边前缀曲线段至目标路间点/空旷区
  if (bestChoice.dEnd.fromA) {
    for (let i = 1; i <= destSpot.segIndex; i++) {
      out.push({ x: dEdge.pts[i].x, y: dEdge.pts[i].y });
    }
  } else {
    for (let i = dEdge.pts.length - 2; i >= destSpot.segIndex + 1; i--) {
      out.push({ x: dEdge.pts[i].x, y: dEdge.pts[i].y });
    }
  }

  out.push({ x: dest.x, y: dest.y });
  return dedupe(out);
}
