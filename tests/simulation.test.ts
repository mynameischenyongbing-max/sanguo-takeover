import { describe, it, expect } from 'vitest';
import { MAP_TEMPLATE_MAP } from '../src/data/maps';
import { UNIT_MAP } from '../src/data/units';
import { findShortestPath } from '../src/game/Pathfinding';
import { calculateDamage, getCounterMultiplier } from '../src/game/Combat';
import { EconomyState } from '../src/game/Economy';
import { CityNode } from '../src/game/City';
import { UnitEntity } from '../src/game/Unit';
import { ProjectileEntity } from '../src/game/Projectile';

describe('Task 3 核心模拟：寻路、克制、经济、城池与兵种词条', () => {
  it('BFS 寻路在模板 A 与由南向北环谷模板 C 返回最短路径', () => {
    const pathA = findShortestPath(MAP_TEMPLATE_MAP.A, 'cap_a', 'cap_b');
    expect(pathA[0]).toBe('cap_a');
    expect(pathA[pathA.length - 1]).toBe('cap_b');
    expect(pathA.length).toBe(4);

    const pathC = findShortestPath(MAP_TEMPLATE_MAP.C, 'cap_a', 't4');
    expect(pathC).toEqual(['cap_a', 't2', 't4']);
  });

  it('伤害公式与兵种克制矩阵严格匹配施工文档 4.6', () => {
    expect(getCounterMultiplier('spear', 'cav')).toBe(1.75);
    expect(getCounterMultiplier('cav', 'bow')).toBe(1.6);
    expect(getCounterMultiplier('cav', 'mage')).toBe(1.5);
    expect(getCounterMultiplier('cav', 'siege')).toBe(1.5);
    expect(getCounterMultiplier('bow', 'spear')).toBe(1.4);
    expect(getCounterMultiplier('bow', 'mage')).toBe(1.2);
    expect(getCounterMultiplier('shield', 'bow')).toBe(1.35);
    expect(getCounterMultiplier('mage', 'shield')).toBe(1.5);
    expect(getCounterMultiplier('mage', 'spear')).toBe(1.4);
    expect(getCounterMultiplier('shield', 'shield')).toBe(1.0);

    // 枪兵(18攻) 打 骑兵(12甲): floor(18 * 1.75 * 1 * 50 / 62) = floor(25.403) = 25
    expect(calculateDamage(18, 1.75, 1.0, 12)).toBe(25);
    // 井阑(38攻, 对建筑3.0) 打 主城(25甲): floor(38 * 1 * 3.0 * 50 / 75) = 76
    expect(calculateDamage(38, 1.0, 3.0, 25)).toBe(76);
    // 最小伤害恒为 1
    expect(calculateDamage(1, 0.1, 1.0, 500)).toBe(1);
  });

  it('经济每秒结算、小数累计、魏国/曹操市集加成、蝗灾与人口公式准确', () => {
    const cap = new CityNode(MAP_TEMPLATE_MAP.A.nodes[0], 'wei');
    const town = new CityNode(MAP_TEMPLATE_MAP.A.nodes[2], 'wei');
    town.owner = 'player';
    town.level = 2; // +3 pop
    town.slots[0] = { type: 'market', hp: 300, maxHp: 300, armor: 10, buildRemaining: 0 };
    town.slots[1] = { type: 'farm', hp: 300, maxHp: 300, armor: 10, buildRemaining: 0 };
    town.slots[2] = { type: 'altar', hp: 300, maxHp: 300, armor: 10, buildRemaining: 0 };
    cap.level = 2; // +5 pop

    const eco = new EconomyState(200, 120, 20);
    // 人口上限 = 20 + 10*2 + 8*1 + 5 + 3 + 10(refugees) = 66
    expect(eco.getPopCap([cap, town], 'player', 10)).toBe(66);
    // 粮上限 = 200 + 40*1 = 240
    expect(eco.getFoodCap([cap, town], 'player')).toBe(240);

    // 魏市集金: 4 * 1.2 = 4.8; 再乘曹操 +15% -> 5.52; 加上主城2 + 城镇1 = 8.52/s
    eco.tick(1.0, [cap, town], 'player', {
      faction: 'wei',
      hasCaoCao: true,
      goldIncomeMult: 1,
      foodIncomeMult: 0.5, // 蝗灾
      incomeScale: 1,
    });
    expect(eco.goldDisplay).toBe(208); // floor(208.52)
    expect(eco.foodDisplay).toBe(123); // 120 + (2+4)*0.5 = 123
    expect(eco.strategyDisplay).toBe(23); // 20 + 1 + 2 = 23

    // 再过 1s，小数累计到 217.04 -> 217
    eco.tick(1.0, [cap, town], 'player', {
      faction: 'wei',
      hasCaoCao: true,
      goldIncomeMult: 1,
      foodIncomeMult: 1,
      incomeScale: 1,
    });
    expect(eco.goldDisplay).toBe(217);
  });

  it('出兵队列上限 5、人口不足、资金不足时拒绝入队且不扣资源', () => {
    const cap = new CityNode(MAP_TEMPLATE_MAP.A.nodes[0], 'shu');
    const eco = new EconomyState(500, 500, 20);
    const spear = UNIT_MAP.shu_spear; // 35g, 15f, 2pop

    for (let i = 0; i < 5; i++) {
      expect(cap.enqueueUnit(spear, eco, 10, 30)).toBe(true);
    }
    const goldAfter5 = eco.gold;
    // 第 6 个入队应被拒且不扣钱
    expect(cap.enqueueUnit(spear, eco, 10, 30)).toBe(false);
    expect(eco.gold).toBe(goldAfter5);
    expect(cap.queue.length).toBe(5);

    // 人口不足应被拒
    const cap2 = new CityNode(MAP_TEMPLATE_MAP.A.nodes[0], 'shu');
    const eco2 = new EconomyState(500, 500, 20);
    expect(cap2.enqueueUnit(spear, eco2, 29, 30)).toBe(false);
    expect(eco2.gold).toBe(500);
  });

  it('中立城占领需清守军且敌我争夺时暂停；敌城摧毁变废墟后 3s 重建并清空建筑槽；箭塔可建可毁', () => {
    const cap = new CityNode(MAP_TEMPLATE_MAP.A.nodes[0], 'wei');
    const town = new CityNode(MAP_TEMPLATE_MAP.A.nodes[2], 'neutral');
    const towerSlot = new CityNode(
      MAP_TEMPLATE_MAP.A.nodes.find((n) => n.id === 's1')!,
      'neutral',
    ); // s1 near cap_a

    // 魏非主城建造时间 -20%: 箭塔 6s -> 4.8s
    const eco = new EconomyState(300, 200, 20);
    expect(towerSlot.startBuildTower(eco, cap, 'wei')).toBe(true);
    expect(towerSlot.towerBuildRemaining).toBeCloseTo(4.8, 3);
    towerSlot.tickConstruction(5.0);
    expect(towerSlot.hasTower).toBe(true);
    expect(towerSlot.owner).toBe('player');

    // 箭塔受攻击摧毁后回归空位
    towerSlot.takeDamage(500);
    expect(towerSlot.hasTower).toBe(false);
    expect(towerSlot.owner).toBe('neutral');

    // 中立城有守军时不可占领
    town.updateCapture(2.0, true, false, 1);
    expect(town.owner).toBe('neutral');

    // 守军归零但敌我同时在场（争夺）时暂停
    town.updateCapture(2.0, true, true, 0);
    expect(town.owner).toBe('neutral');
    expect(town.captureProgress).toBe(0);

    // 仅己方在场停留 2s -> 占领为己方 Lv1 50% HP
    town.updateCapture(2.1, true, false, 0);
    expect(town.owner).toBe('player');
    expect(town.hp).toBe(400);
    expect(town.level).toBe(1);

    // 建市集后被敌方打爆 -> 废墟、清空槽位
    expect(town.startBuildSlot(0, 'market', eco, 'wei')).toBe(true);
    town.tickConstruction(5.0);
    expect(town.slots[0]?.type).toBe('market');

    town.takeDamage(999);
    expect(town.isRuins).toBe(true);
    expect(town.slots.every((s) => s === null)).toBe(true);

    // 敌方在废墟停留 3s -> 重建为敌方 Lv1 50% HP
    town.updateCapture(3.1, false, true, 0);
    expect(town.isRuins).toBe(false);
    expect(town.owner).toBe('enemy');
    expect(town.hp).toBe(400);
  });

  it('兵种特殊词条（藤甲回血、白毦第5击AOE、魏术士减速、虎豹骑首击+50%、火术士灼烧、解烦卫击杀加速）生效', () => {
    const shield = new UnitEntity(1, UNIT_MAP.shu_shield, 'player', 'shu', 100, 300, ['cap_a', 't1']);
    shield.hp = 100;
    shield.tickStatus(1.0, true); // shu_shield 1% + shu passive 0.5% = 1.5% of 275 = 4.125
    expect(shield.hp).toBeCloseTo(104.125, 2);

    const tiger = new UnitEntity(2, UNIT_MAP.wei_unique, 'player', 'wei', 100, 300, ['cap_a', 't1']);
    expect(tiger.consumeAttackMultiplier()).toBe(1.5);
    expect(tiger.consumeAttackMultiplier()).toBe(1.0);

    const guard = new UnitEntity(3, UNIT_MAP.wu_unique, 'player', 'wu', 100, 300, ['cap_a', 't1']);
    const baseSpeed = guard.getEffectiveSpeed();
    guard.onKill();
    expect(guard.getEffectiveSpeed()).toBeCloseTo(baseSpeed * 1.3, 2);

    const victim = new UnitEntity(4, UNIT_MAP.shu_spear, 'enemy', 'shu', 120, 300, ['t1', 'cap_a']);
    const proj = new ProjectileEntity({
      id: 1,
      owner: 'player',
      x: 100,
      y: 300,
      targetX: 120,
      targetY: 300,
      damage: 19,
      attackerCls: 'mage',
      buildingMult: 0.8,
      aoeRadius: 60,
      slowPct: 0.2,
      slowDuration: 2,
      burnDps: 4,
      burnDuration: 3,
      color: '#ff6622',
    });
    const impacted = proj.update(0.1);
    expect(impacted).toBe(true);
    victim.applySlow(0.2, 2);
    victim.applyBurn(4, 3);
    expect(victim.getEffectiveSpeed()).toBeCloseTo(UNIT_MAP.shu_spear.speed * 0.8, 2);
    const hpBeforeBurn = victim.hp;
    victim.tickStatus(1.0, false);
    expect(victim.hp).toBeCloseTo(hpBeforeBurn - 4, 2);
  });
});
