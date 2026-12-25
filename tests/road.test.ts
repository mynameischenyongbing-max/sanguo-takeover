import { describe, it, expect } from 'vitest';
import { MAP_TEMPLATE_MAP } from '../src/data/maps';
import {
  buildCurvedRoadWaypoints,
  buildRoadPathToPoint,
  findRiverBridgeSpots,
  getBiomeAt,
  isPointOnRoadNetwork,
  sampleEdgeCurve,
  sampleEdgeCurveWithWidths,
} from '../src/game/RoadGeometry';

describe('RoadGeometry 迂回曲道、多地貌查询与水陆桥梁计算', () => {
  it('相邻城池间道路呈明显迂回曲线（非直线）且往返轨迹严格对称', () => {
    const tpl = MAP_TEMPLATE_MAP.A;
    const capA = tpl.nodes.find((n) => n.id === 'cap_a')!;
    const t1 = tpl.nodes.find((n) => n.id === 't1')!;

    const forward = sampleEdgeCurve(
      capA,
      t1,
      'cap_a',
      't1',
      'plains',
      16,
      tpl.worldWidth,
      tpl.worldHeight,
    );
    const backward = sampleEdgeCurve(
      t1,
      capA,
      't1',
      'cap_a',
      'plains',
      16,
      tpl.worldWidth,
      tpl.worldHeight,
    );

    expect(forward.length).toBe(17);
    expect(forward[0]).toEqual({ x: capA.x, y: capA.y });
    expect(forward[16]).toEqual({ x: t1.x, y: t1.y });

    for (let i = 0; i < forward.length; i++) {
      expect(forward[i].x).toBeCloseTo(backward[16 - i].x, 4);
      expect(forward[i].y).toBeCloseTo(backward[16 - i].y, 4);
    }

    const dx = t1.x - capA.x;
    const dy = t1.y - capA.y;
    const len = Math.hypot(dx, dy);
    let maxDev = 0;
    for (const p of forward) {
      const dev = Math.abs((p.x - capA.x) * dy - (p.y - capA.y) * dx) / len;
      if (dev > maxDev) maxDev = dev;
    }
    expect(maxDev).toBeGreaterThan(15);
  });

  it('自定义河道与湖泊仅在真正跨水路段自动架桥，纯陆地路段不生成假桥', () => {
    const tpl = MAP_TEMPLATE_MAP.B;
    const capA = tpl.nodes.find((n) => n.id === 'cap_a')!;
    const t1 = tpl.nodes.find((n) => n.id === 't1')!;
    const t4 = tpl.nodes.find((n) => n.id === 't4')!; // t1 -> t4 跨过东北河道

    const landPts = sampleEdgeCurve(
      capA,
      t1,
      'cap_a',
      't1',
      'river',
      20,
      tpl.worldWidth,
      tpl.worldHeight,
    );
    const crossPts = sampleEdgeCurve(
      t1,
      t4,
      't1',
      't4',
      'river',
      20,
      tpl.worldWidth,
      tpl.worldHeight,
    );

    expect(findRiverBridgeSpots(landPts, tpl).length).toBe(0);
    expect(findRiverBridgeSpots(crossPts, tpl).length).toBeGreaterThanOrEqual(1);
  });

  it('多地貌地图能准确分辨平原、山林、湖泊与高地坐标', () => {
    const tplE = MAP_TEMPLATE_MAP.E;
    expect(getBiomeAt(tplE, 520, 230)).toBe('highland');
    expect(getBiomeAt(tplE, 620, 825)).toBe('forest');
    expect(getBiomeAt(tplE, 1685, 815)).toBe('lake');
    expect(getBiomeAt(tplE, 1140, 540)).toBe('plains');
  });

  it('多节点路径展开为密集平滑路点并沿法线分车道（支持纵向与横向地图）', () => {
    const pts = buildCurvedRoadWaypoints(
      MAP_TEMPLATE_MAP.C,
      ['cap_a', 't1', 't5', 'cap_b'],
      'mountain',
      10,
    );
    expect(pts.length).toBeGreaterThan(25);
  });

  it('非等宽道路宽度随地形与路段明显起伏变化，空旷战区可自由通行且支持任意路间点寻路', () => {
    const tpl = MAP_TEMPLATE_MAP.A;
    const nodeMap = new Map(tpl.nodes.map((n) => [n.id, n]));
    const allHalfWidths: number[] = [];
    for (const [aId, bId] of tpl.edges) {
      const pts = sampleEdgeCurveWithWidths(
        nodeMap.get(aId)!,
        nodeMap.get(bId)!,
        aId,
        bId,
        'plains',
        20,
        tpl.worldWidth,
        tpl.worldHeight,
        tpl,
      );
      for (const p of pts) allHalfWidths.push(p.halfWidth);
    }
    const minHw = Math.min(...allHalfWidths);
    const maxHw = Math.max(...allHalfWidths);
    // 道路存在清晰宽窄变化（非同质化等宽）
    expect(maxHw - minHw).toBeGreaterThanOrEqual(6);

    // 局部空旷战区内任意点均可通行
    const clearing = tpl.clearings![0];
    expect(isPointOnRoadNetwork(tpl, 'plains', clearing.x, clearing.y, 2)).toBe(true);
    expect(isPointOnRoadNetwork(tpl, 'plains', clearing.x + clearing.rx * 0.65, clearing.y, 2)).toBe(true);

    // 任意路间点/空旷战区点到点寻路全程落在路网内
    const capA = nodeMap.get('cap_a')!;
    const cl2 = tpl.clearings![1];
    const roadPts = buildRoadPathToPoint(tpl, 'plains', capA.x, capA.y, cl2.x, cl2.y);
    expect(roadPts.length).toBeGreaterThanOrEqual(2);
    const end = roadPts[roadPts.length - 1];
    expect(Math.hypot(end.x - cl2.x, end.y - cl2.y)).toBeLessThan(6);
    for (const p of roadPts) {
      expect(isPointOnRoadNetwork(tpl, 'plains', p.x, p.y, 8)).toBe(true);
    }
  });
});
