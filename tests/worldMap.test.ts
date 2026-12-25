import { describe, expect, it } from 'vitest';
import { LEVELS, LEVEL_MAP } from '../src/data/levels';
import { MAP_TEMPLATE_MAP } from '../src/data/maps';
import {
  SHARED_FRONTIERS,
  WORLD_MAP_HEIGHT,
  WORLD_MAP_WIDTH,
  WORLD_PROVINCES,
  WORLD_PROVINCE_MAP,
  computeBorderExitGeometry,
  computeNeighborSupplyBonus,
  getBorderExitsForLevel,
} from '../src/data/worldMap';
import { Game } from '../src/game/Game';
import { createDefaultSave } from '../src/save';

describe('九州大舆图、跨关共址边关与邻域驰道补给', () => {
  it('16 关全部纳入九州大舆图且多边形与包络框均在画布合法范围内', () => {
    expect(WORLD_PROVINCES.length).toBe(LEVELS.length);
    for (const lv of LEVELS) {
      const prov = WORLD_PROVINCE_MAP[lv.id];
      expect(prov, `缺少疆域定义：${lv.id}`).toBeDefined();
      expect(prov.polygon.length).toBeGreaterThanOrEqual(5);
      for (const [x, y] of prov.polygon) {
        expect(x).toBeGreaterThanOrEqual(0);
        expect(x).toBeLessThanOrEqual(WORLD_MAP_WIDTH);
        expect(y).toBeGreaterThanOrEqual(0);
        expect(y).toBeLessThanOrEqual(WORLD_MAP_HEIGHT);
      }
      expect(prov.miniBounds.w).toBeGreaterThan(40);
      expect(prov.miniBounds.h).toBeGreaterThan(30);
    }
  });

  it('全部 18 处跨关共址边关（含 3 处跨势力彩蛋）节点与坐标完全有效', () => {
    expect(SHARED_FRONTIERS.length).toBe(18);
    const crossCount = SHARED_FRONTIERS.filter((f) => f.crossCampaign).length;
    expect(crossCount).toBe(3);

    for (const fr of SHARED_FRONTIERS) {
      const lvA = LEVEL_MAP[fr.levelA];
      const lvB = LEVEL_MAP[fr.levelB];
      expect(lvA, `无效 levelA: ${fr.levelA}`).toBeDefined();
      expect(lvB, `无效 levelB: ${fr.levelB}`).toBeDefined();

      const tplA = MAP_TEMPLATE_MAP[lvA.template];
      const tplB = MAP_TEMPLATE_MAP[lvB.template];
      expect(
        tplA.nodes.some((n) => n.id === fr.nodeA),
        `${fr.id} 节点 ${fr.nodeA} 不存在于模板 ${tplA.id}`,
      ).toBe(true);
      expect(
        tplB.nodes.some((n) => n.id === fr.nodeB),
        `${fr.id} 节点 ${fr.nodeB} 不存在于模板 ${tplB.id}`,
      ).toBe(true);

      expect(fr.worldPos[0]).toBeGreaterThan(0);
      expect(fr.worldPos[0]).toBeLessThan(WORLD_MAP_WIDTH);
      expect(fr.worldPos[1]).toBeGreaterThan(0);
      expect(fr.worldPos[1]).toBeLessThan(WORLD_MAP_HEIGHT);
    }
  });

  it('全部 16 关均可生成有效跨关古驿道且界碑位于画布安全区内', () => {
    for (const lv of LEVELS) {
      const exits = getBorderExitsForLevel(lv.id);
      expect(exits.length, `${lv.id} 缺少跨关出口`).toBeGreaterThanOrEqual(1);
      const tpl = MAP_TEMPLATE_MAP[lv.template];

      for (const exit of exits) {
        const node = tpl.nodes.find((n) => n.id === exit.fromNodeId);
        expect(node).toBeDefined();
        const geom = computeBorderExitGeometry(
          node!.x,
          node!.y,
          exit.dx,
          exit.dy,
          tpl.worldWidth,
          tpl.worldHeight,
        );
        expect(geom.points.length).toBeGreaterThanOrEqual(8);
        expect(geom.steleX).toBeGreaterThanOrEqual(60);
        expect(geom.steleX).toBeLessThanOrEqual(tpl.worldWidth - 60);
        expect(geom.steleY).toBeGreaterThanOrEqual(60);
        expect(geom.steleY).toBeLessThanOrEqual(tpl.worldHeight - 48);
      }
    }

    // 双向连通验证：洛阳终章应有蜀/魏/吴三路入口，涿郡应同时有桃园与新野双向出口
    const luoyangExits = getBorderExitsForLevel('true_1');
    expect(luoyangExits.map((e) => e.targetLevelId).sort()).toEqual([
      'shu_5',
      'wei_5',
      'wu_5',
    ]);
    const shu2Exits = getBorderExitsForLevel('shu_2');
    expect(shu2Exits.map((e) => e.targetLevelId).sort()).toEqual([
      'shu_1',
      'shu_3',
    ]);
  });

  it('攻克相邻关卡（含跨势力共址彩蛋）后正确激活邻域驰道补给与洛阳三路合围播报', () => {
    const save = createDefaultSave();
    // 初始无已克邻域 → 0 加成
    expect(computeNeighborSupplyBonus('shu_2', save).goldBonus).toBe(0);

    // 攻克 shu_1 → shu_2 获得 +25金 +15粮
    save.stars.shu_1 = 2;
    const b2 = computeNeighborSupplyBonus('shu_2', save);
    expect(b2.neighbors.length).toBe(1);
    expect(b2.goldBonus).toBe(25);
    expect(b2.foodBonus).toBe(15);

    // 跨势力彩蛋：攻克蜀线 shu_3（新野）→ 吴线 wu_4（荆州争夺）同样获得驰道补给！
    save.stars.shu_3 = 1;
    const crossBonus = computeNeighborSupplyBonus('wu_4', save);
    expect(crossBonus.neighbors.some((n) => n.levelId === 'shu_3' && n.crossCampaign)).toBe(true);
    expect(crossBonus.goldBonus).toBe(25);
    expect(crossBonus.foodBonus).toBe(15);

    // 终章洛阳：蜀/魏/吴三线终关全部攻克 → 三路驰道合围洛阳（+75金 +45粮 + 战中飘字播报）
    const game = new Game();
    game.save = createDefaultSave();
    game.save.stars.shu_5 = 3;
    game.save.stars.wei_5 = 3;
    game.save.stars.wu_5 = 3;
    game.startLevel('true_1', 'shu', []);

    expect(game.connectedSupplyNeighbors.length).toBe(3);
    expect(game.neighborSupplyGold).toBe(75);
    expect(game.neighborSupplyFood).toBe(45);
    expect(game.playerEco.gold).toBe(LEVEL_MAP.true_1.startGold + 75);
    expect(game.playerEco.food).toBe(LEVEL_MAP.true_1.startFood + 45);

    // 跳过开场对话并推进 0.3s → 触发三路驰道合围洛阳 Toast 与飘字
    game.screen = 'playing';
    for (let i = 0; i < 20; i++) {
      game.fixedStep(1 / 60);
    }
    expect(game.toasts.some((t) => t.title.includes('三路驰道合围洛阳'))).toBe(true);
    expect(game.floatingTexts.some((f) => f.text.includes('驰道运粮'))).toBe(true);
  });
});
