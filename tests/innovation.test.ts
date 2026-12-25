import { describe, it, expect } from 'vitest';
import {
  canUpgradeDecree,
  getAvailableDecreePoints,
  getTotalDecreePoints,
} from '../src/data/decrees';
import { MAP_TEMPLATE_MAP } from '../src/data/maps';
import { UNIT_MAP } from '../src/data/units';
import { Camera, STAGE_WIDTH, VIEW_HEIGHT } from '../src/game/Camera';
import { Game } from '../src/game/Game';
import { isPointOnRoadNetwork } from '../src/game/RoadGeometry';
import { UnitEntity } from '../src/game/Unit';
import {
  computeRigPose,
  getAttackMotionStyle,
  getUnitRigKind,
} from '../src/game/UnitPainter';

describe('骨骼分段动画、2D 自由视角、地形战术与战略奇观据点', () => {
  it('步兵行军时左右脚交替反相迈步并抬脚离地，骑兵前后马腿错相奔腾', () => {
    const foot = new UnitEntity(
      1,
      UNIT_MAP.shu_shield,
      'player',
      'shu',
      200,
      200,
      ['cap_a', 't1'],
    );
    foot.animTime = 0.25;
    const pose1 = computeRigPose(foot, true);
    // 左右脚水平位移方向严格相反
    expect(pose1.leftLimb.dx * pose1.rightLimb.dx).toBeLessThan(0);
    // 必有一只脚抬离地面 (dy < 0)，另一只脚踏地 (dy === 0)
    expect(Math.min(pose1.leftLimb.dy, pose1.rightLimb.dy)).toBeLessThan(-1);
    expect(Math.max(pose1.leftLimb.dy, pose1.rightLimb.dy)).toBe(0);

    // 推进半个步态周期后左右脚抬腿角色互换
    foot.animTime += Math.PI / 11.2;
    const pose2 = computeRigPose(foot, true);
    expect(Math.sign(pose2.leftLimb.dx)).toBe(-Math.sign(pose1.leftLimb.dx));

    const cav = new UnitEntity(2, UNIT_MAP.wei_cav, 'enemy', 'wei', 200, 200, ['cap_b']);
    expect(getUnitRigKind(cav)).toBe('cavalry');
    cav.animTime = 0.3;
    const cavPose = computeRigPose(cav, true);
    expect(cavPose.leftLimb.rot).not.toBeCloseTo(cavPose.rightLimb.rot, 2);
  });

  it('挥刀(slash)与戳击(thrust)具备明显区分的蓄力后拉与爆发前冲动作曲线', () => {
    const blade = new UnitEntity(3, UNIT_MAP.shu_shield, 'player', 'shu', 100, 100, ['cap_a']);
    expect(getAttackMotionStyle(blade)).toBe('slash');
    blade.onAttackPerformed(); // duration 0.36
    // 蓄力阶段 (p=0.18)：后拉蓄力
    blade.attackAnimTimer = blade.attackAnimDuration * (1 - 0.18);
    const slashWindup = computeRigPose(blade, false);
    // 劈斩阶段 (p=0.45)：大步前冲挥砍，上半身旋转方向反转
    blade.attackAnimTimer = blade.attackAnimDuration * (1 - 0.45);
    const slashCleave = computeRigPose(blade, false);
    expect(slashWindup.lungeWorldX).toBeLessThan(0);
    expect(slashCleave.lungeWorldX).toBeGreaterThan(5);
    expect(slashWindup.upperRot * slashCleave.upperRot).toBeLessThan(0);

    const spear = new UnitEntity(4, UNIT_MAP.shu_spear, 'player', 'shu', 100, 100, ['cap_a']);
    expect(getAttackMotionStyle(spear)).toBe('thrust');
    spear.onAttackPerformed();
    spear.attackAnimTimer = spear.attackAnimDuration * (1 - 0.2);
    const thrustCoil = computeRigPose(spear, false);
    spear.attackAnimTimer = spear.attackAnimDuration * (1 - 0.45);
    const thrustSnap = computeRigPose(spear, false);
    expect(thrustCoil.lungeWorldX).toBeLessThan(-5);
    expect(thrustSnap.lungeWorldX).toBeGreaterThan(10);
  });

  it('2D 相机支持 X/Y 双向自由平移与边界裁剪，开局自动居中非左->右主城', () => {
    const cam = new Camera();
    const tplC = MAP_TEMPLATE_MAP.C; // 1920x1060 由南向北
    cam.setWorldBounds(tplC.worldWidth, tplC.worldHeight);
    expect(cam.maxX).toBe(tplC.worldWidth - STAGE_WIDTH);
    expect(cam.maxY).toBe(tplC.worldHeight - VIEW_HEIGHT);

    const capA = tplC.nodes.find((n) => n.id === 'cap_a')!; // (960, 925)
    cam.centerOn(capA.x, capA.y);
    expect(cam.y).toBe(cam.maxY); // 贴底居中南谷主城

    cam.pan(0, -300);
    expect(cam.y).toBeLessThan(cam.maxY);
  });

  it('战略奇观据点（粮仓/铁坊/驿站/烽火台）占领后立即生效，山林提供远程 15% 掩护减伤', () => {
    const game = new Game();
    game.startLevel('shu_5', 'shu', []); // 模板 E：含铁坊(t2)、驿站(t4)、粮仓(t7)
    game.screen = 'playing';

    const baseRates = game.playerEco.computeRates(game.cities, 'player', {
      faction: 'shu',
      hasCaoCao: false,
      goldIncomeMult: 1,
      foodIncomeMult: 1,
      incomeScale: 1,
    });
    expect(game.getLandmarkBuffs('player')).toMatchObject({
      atkMult: 1,
      moveMult: 1,
      granaryCount: 0,
    });

    // 占领铁坊、驿站与粮仓
    for (const id of ['t2', 't4', 't7']) {
      const c = game.getCity(id)!;
      c.owner = 'player';
      c.isRuins = false;
    }
    const buffs = game.getLandmarkBuffs('player');
    expect(buffs.armoryCount).toBe(1);
    expect(buffs.postCount).toBe(1);
    expect(buffs.granaryCount).toBe(1);
    expect(buffs.atkMult).toBeCloseTo(1.12, 5);
    expect(buffs.moveMult).toBeCloseTo(1.12, 5);

    const boostedRates = game.playerEco.computeRates(game.cities, 'player', {
      faction: 'shu',
      hasCaoCao: false,
      goldIncomeMult: 1,
      foodIncomeMult: 1,
      incomeScale: 1,
    });
    expect(boostedRates.foodPerSec - baseRates.foodPerSec).toBeCloseTo(6, 5);

    // 验证山林(forest)掩护：同一弓箭射向林内目标比平原目标伤害低约 15%
    game.units = [];
    game.projectiles = [];
    const plainTarget = game.spawnUnitDirect(UNIT_MAP.wei_shield, 'enemy', 'wei', 1140, 540, ['cap_b'])!;
    const forestTarget = game.spawnUnitDirect(UNIT_MAP.wei_shield, 'enemy', 'wei', 620, 825, ['cap_b'])!;
    const archerPlain = game.spawnUnitDirect(UNIT_MAP.shu_bow, 'player', 'shu', 1080, 540, ['cap_a'])!;
    const archerForest = game.spawnUnitDirect(UNIT_MAP.shu_bow, 'player', 'shu', 560, 825, ['cap_a'])!;
    // 禁用普通移动仅测试弹道命中差异
    plainTarget.stunRemaining = 2;
    forestTarget.stunRemaining = 2;
    archerPlain.attackCooldown = 0;
    archerForest.attackCooldown = 0;

    for (let i = 0; i < 60; i++) {
      game.fixedStep(1 / 60);
    }
    const plainLost = plainTarget.maxHp - plainTarget.hp;
    const forestLost = forestTarget.maxHp - forestTarget.hp;
    expect(plainLost).toBeGreaterThan(0);
    expect(forestLost).toBeGreaterThan(0);
    expect(forestLost).toBeLessThan(plainLost);
  });

  it('所有兵种（含弓箭手）严格沿道路与城池广场行军作战，绝不走到草坪上', () => {
    const game = new Game();
    game.startLevel('shu_1', 'shu', []);
    game.screen = 'playing';
    game.units = [];
    game.projectiles = [];

    const capA = game.getCity('cap_a')!;
    const t1 = game.getCity('t1')!;
    const path = game.getShortestPath('cap_a', 'cap_b');

    const archer = game.spawnUnitDirect(
      UNIT_MAP.shu_bow,
      'player',
      'shu',
      capA.x,
      capA.y,
      path,
    )!;
    const shield = game.spawnUnitDirect(
      UNIT_MAP.shu_shield,
      'player',
      'shu',
      capA.x + 8,
      capA.y,
      path,
    )!;
    // 即使在路边草坪放置一个诱饵敌人，弓箭手与步兵也不得偏离路面走上草坪
    const midX = (capA.x + t1.x) * 0.5;
    const midY = (capA.y + t1.y) * 0.5;
    const lawnBait = game.spawnUnitDirect(
      UNIT_MAP.wei_shield,
      'enemy',
      'wei',
      midX,
      midY + 95,
      ['cap_b'],
    )!;
    lawnBait.stunRemaining = 5;

    for (let i = 0; i < 240; i++) {
      game.fixedStep(1 / 60);
      if (archer.isAlive) {
        expect(
          isPointOnRoadNetwork(game.template, game.level.theme, archer.x, archer.y, 5),
          `archer drifted off road to (${archer.x.toFixed(1)}, ${archer.y.toFixed(1)})`,
        ).toBe(true);
      }
      if (shield.isAlive) {
        expect(
          isPointOnRoadNetwork(game.template, game.level.theme, shield.x, shield.y, 5),
          `shield drifted off road to (${shield.x.toFixed(1)}, ${shield.y.toFixed(1)})`,
        ).toBe(true);
      }
    }
  });

  it('敌方城池开局自动驻防本势力士兵与守城武将，三国混战关卡同时驻守两座敌国主城', () => {
    const game = new Game();
    game.startLevel('shu_1', 'shu', []);
    game.screen = 'playing';

    const weiGarrison = game.units.filter(
      (u) => u.owner === 'enemy' && u.visualFaction === 'wei' && !u.isHero,
    );
    const weiHeroes = game.units.filter(
      (u) => u.owner === 'enemy' && u.isHero && u.heroId === 'zhang_liao',
    );
    // 第 1 关新手关敌主城配置精简 2 名守城士兵 + 1 守将，第 3 关起满编 4 守兵 + 守将
    expect(weiGarrison.length).toBeGreaterThanOrEqual(2);
    expect(weiHeroes.length).toBe(1);

    // 三国混战关卡（蜀第 3 关）：魏驻守 cap_b（张辽），吴驻守 cap_c（甘宁）
    game.startLevel('shu_3', 'shu', []);
    game.screen = 'playing';

    const capBGuards = game.units.filter((u) => u.owner === 'enemy' && u.visualFaction === 'wei');
    const capCGuards = game.units.filter((u) => u.owner === 'enemy2' && u.visualFaction === 'wu');
    expect(capBGuards.length).toBeGreaterThanOrEqual(5);
    expect(capCGuards.length).toBeGreaterThanOrEqual(5);
    expect(game.enemyHeroes.some((h) => h.owner === 'enemy' && h.def.id === 'zhang_liao')).toBe(true);
    expect(game.enemyHeroes.some((h) => h.owner === 'enemy2' && h.def.id === 'gan_ning')).toBe(true);
  });

  it('三国混战：除己方外其余两国互相敌对攻伐，且须攻破全部敌方主城方判胜利', () => {
    const game = new Game();
    game.startLevel('shu_3', 'shu', []);
    game.screen = 'playing';
    game.units = [];
    game.projectiles = [];

    const capB = game.getCity('cap_b')!;
    const capC = game.getCity('cap_c')!;
    expect(capB.owner).toBe('enemy');
    expect(capC.owner).toBe('enemy2');

    // 在 cap_b 广场上正面放置一名魏兵 (enemy) 与一名吴兵 (enemy2)，验证两国互相攻击
    const weiSoldier = game.spawnUnitDirect(
      UNIT_MAP.wei_shield,
      'enemy',
      'wei',
      capB.x - 10,
      capB.y,
      ['cap_b', 'cap_c'],
    )!;
    const wuSoldier = game.spawnUnitDirect(
      UNIT_MAP.wu_shield,
      'enemy2',
      'wu',
      capB.x + 14,
      capB.y,
      ['cap_c', 'cap_b'],
    )!;

    for (let i = 0; i < 120; i++) {
      game.fixedStep(1 / 60);
    }
    expect(weiSoldier.hp).toBeLessThan(weiSoldier.maxHp);
    expect(wuSoldier.hp).toBeLessThan(wuSoldier.maxHp);

    // 仅攻破魏主城 cap_b 时吴主城 cap_c 仍在，不得提前结算胜利
    capB.takeDamage(99999);
    game.fixedStep(1 / 60);
    expect(capB.isRuins).toBe(true);
    expect(game.screen).toBe('playing');

    // 再攻破吴主城 cap_c 后立即判定玩家全胜
    capC.takeDamage(99999);
    game.fixedStep(1 / 60);
    expect(game.screen).toBe('result');
    expect(game.lastResult?.victory).toBe(true);

    // 终章动态敌国校验：玩家选魏出战 true_1 时，敌二势力不得与己方同为魏
    game.startLevel('true_1', 'wei', []);
    expect(game.getEnemy2Faction()).not.toBe('wei');
    expect(game.getEnemy2Faction()).toBe('wu');
  });

  it('武将开局不自动派出，玩家可自主选择己方城池派遣且出阵后原地待命不主动乱冲', () => {
    const game = new Game();
    game.startLevel('shu_1', 'shu', ['guan_yu', 'zhang_fei']);
    game.screen = 'playing';

    // 开局玩家武将不自动出现在战场上
    expect(game.heroes.length).toBe(2);
    expect(game.heroes.every((h) => !h.deployed && !h.alive && h.unit === null)).toBe(true);
    expect(game.units.filter((u) => u.owner === 'player').length).toBe(0);

    // 占领并选中前线城镇 t1 后派遣关羽，关羽精准落于 t1 且原地待命不乱跑
    const t1 = game.getCity('t1')!;
    t1.owner = 'player';
    t1.isRuins = false;
    game.units = game.units.filter((u) => u.homeCityId !== 't1');
    game.selectCity('t1');

    expect(game.deployHero('guan_yu')).toBe(true);
    const gySlot = game.heroes.find((h) => h.def.id === 'guan_yu')!;
    expect(gySlot.deployed).toBe(true);
    expect(gySlot.alive).toBe(true);
    expect(gySlot.unit).not.toBeNull();
    expect(gySlot.unit!.manualControl).toBe(true);
    expect(gySlot.unit!.orderMode).toBe('idle');
    expect(Math.hypot(gySlot.unit!.x - t1.x, gySlot.unit!.y - t1.y)).toBeLessThan(40);

    // 推进 3 秒无鼠标调动指令，关羽保持待命驻守不主动冲向敌主城
    const startX = gySlot.unit!.x;
    const startY = gySlot.unit!.y;
    for (let i = 0; i < 180; i++) game.fixedStep(1 / 60);
    expect(Math.hypot(gySlot.unit!.x - startX, gySlot.unit!.y - startY)).toBeLessThan(12);
  });

  it('玩家招募士兵生成后原地待命，鼠标可调动至路间点/空旷战区或城池，并在警戒范围内自动迎敌与攻城', () => {
    const game = new Game();
    game.startLevel('shu_1', 'shu', []);
    game.screen = 'playing';
    game.units = [];
    game.projectiles = [];

    const capA = game.getCity('cap_a')!;
    expect(game.enqueuePlayerUnit('cap_a', 'shu_spear')).toBe(true);

    // 等待招兵完成（shu_spear buildSeconds = 3.2s）
    for (let i = 0; i < 4 * 60; i++) game.fixedStep(1 / 60);
    const spear = game.units.find((u) => u.owner === 'player' && u.def.id === 'shu_spear');
    expect(spear).toBeDefined();
    expect(spear!.manualControl).toBe(true);
    expect(spear!.orderMode).toBe('idle');

    // 未调动时再过 3 秒仍驻守主城广场不自动出击
    for (let i = 0; i < 3 * 60; i++) game.fixedStep(1 / 60);
    expect(Math.hypot(spear!.x - capA.x, spear!.y - capA.y)).toBeLessThan(55);

    // 鼠标调动该士兵前往局部空旷战区“桃源演武坪”
    const clearing = game.template.clearings![0];
    expect(game.commandUnitsToPoint([spear!.id], clearing.x, clearing.y)).toBe(true);
    expect(spear!.orderMode).toBe('move');

    for (let i = 0; i < 14 * 60; i++) {
      game.fixedStep(1 / 60);
      expect(isPointOnRoadNetwork(game.template, game.level.theme, spear!.x, spear!.y, 6)).toBe(true);
      if (spear!.orderMode === 'idle') break;
    }
    expect(spear!.orderMode).toBe('idle');
    expect(Math.hypot(spear!.x - clearing.x, spear!.y - clearing.y)).toBeLessThan(26);

    // 警戒范围内自动识别敌方单位并主动进攻（无需手动点击敌兵）
    const foe = game.spawnUnitDirect(
      UNIT_MAP.wei_shield,
      'enemy',
      'wei',
      spear!.x + 70,
      spear!.y,
      ['cap_b'],
    )!;
    foe.stunRemaining = 6;
    for (let i = 0; i < 5 * 60; i++) game.fixedStep(1 / 60);
    expect(foe.hp).toBeLessThan(foe.maxHp);

    // 警戒范围内自动识别敌方建筑并主动攻击
    game.units = [];
    game.projectiles = [];
    const capB = game.getCity('cap_b')!;
    capB.upgradeRemaining = 0;
    const capBHp0 = capB.hp;
    const archer = game.spawnUnitDirect(
      UNIT_MAP.shu_bow,
      'player',
      'shu',
      capB.x - 95,
      capB.y,
      ['cap_b'],
    )!;
    archer.setStandbyAt(archer.x, archer.y);
    for (let i = 0; i < 3 * 60; i++) game.fixedStep(1 / 60);
    expect(capB.hp).toBeLessThan(capBHp0);
  });

  it('回归测试：敌方小兵进攻中立城与行军途中绝不原地卡死踏步', () => {
    for (const lvl of ['shu_1', 'shu_2'] as const) {
      const game = new Game();
      game.startLevel(lvl, 'shu', []);
      game.screen = 'playing';

      const anchor = new Map<number, { x: number; y: number; t: number }>();
      let stuckCount = 0;
      const counted = new Set<number>();

      for (let f = 0; f < 60 * 150; f++) {
        if ((game.screen as string) === 'dialogue') game.advanceDialogue();
        if ((game.screen as string) !== 'playing') break;
        game.fixedStep(1 / 60);

        for (const u of game.units) {
          if (!u.isAlive || u.isGarrison || u.isBoss || u.manualControl) continue;
          let rec = anchor.get(u.id);
          if (!rec) {
            rec = { x: u.x, y: u.y, t: game.elapsed };
            anchor.set(u.id, rec);
          }
          if (u.inCombat || u.attackAnimTimer > 0 || Math.hypot(u.x - rec.x, u.y - rec.y) > 12) {
            rec.x = u.x;
            rec.y = u.y;
            rec.t = game.elapsed;
          } else if (game.elapsed - rec.t >= 8 && !counted.has(u.id)) {
            counted.add(u.id);
            stuckCount++;
          }
        }
      }
      expect(stuckCount, `${lvl} should have 0 stuck AI units`).toBe(0);
    }
  });

  it('底部长条征兵栏默认收起露出主城且可一键开关，第 1 关新手 5 步引导随操作自动递进', () => {
    const game = new Game();
    game.startLevel('shu_1', 'shu', []);
    game.screen = 'playing';

    // 默认收起征兵栏，左下角主城不被遮挡
    expect(game.cityPanelOpen).toBe(false);
    expect(game.getTutorialStep()).toBe(1);

    // 开关按钮正常切换显隐
    game.toggleCityPanel();
    expect(game.cityPanelOpen).toBe(true);
    game.toggleCityPanel(false);
    expect(game.cityPanelOpen).toBe(false);

    // 点击己方主城展开征兵栏，招募 2 名士兵后引导推进至步骤 2（框选部队）
    game.selectCity('cap_a');
    expect(game.cityPanelOpen).toBe(true);
    expect(game.enqueuePlayerUnit('cap_a', 'shu_shield')).toBe(true);
    expect(game.enqueuePlayerUnit('cap_a', 'shu_spear')).toBe(true);
    expect(game.getTutorialStep()).toBe(2);

    // 等士兵出城并选中 -> 步骤 3（鼠标调动）
    for (let i = 0; i < 8 * 60; i++) game.fixedStep(1 / 60);
    expect(game.selectAllPlayerUnits(false)).toBeGreaterThanOrEqual(2);
    expect(game.getTutorialStep()).toBe(3);

    // 调动出击 -> 步骤 4（占城发展）
    const t1 = game.getCity('t1')!;
    expect(game.commandSelectedUnitsToPoint(t1.x, t1.y)).toBe(true);
    expect(game.getTutorialStep()).toBe(4);

    // 占领 t1 -> 步骤 5（决胜敌城）
    t1.owner = 'player';
    t1.isRuins = false;
    expect(game.getTutorialStep()).toBe(5);

    // 关闭引导生效；第 2 关不触发新手引导且地图复杂度与难度高于第 1 关
    game.dismissTutorial();
    expect(game.getTutorialStep()).toBeNull();
    expect(MAP_TEMPLATE_MAP.A.edges.length).toBeLessThan(MAP_TEMPLATE_MAP.B.edges.length);

    game.startLevel('shu_2', 'shu', []);
    game.screen = 'playing';
    expect(game.getTutorialStep()).toBeNull();
  });

  it('军政条令科技树：星级转化令符、前置依赖、开局辎重/破限兵人口加成与洗点重置生效', () => {
    const game = new Game();
    expect(getTotalDecreePoints(game.save)).toBe(1);
    // 未点前置时无法越级点亮 2 阶条令
    expect(canUpgradeDecree(game.save, 'eco_rate')).toBe(false);

    // 通关获得 6 颗星 -> 1 + 6 = 7 令符
    game.save.stars['shu_1'] = 3;
    game.save.stars['shu_2'] = 3;
    expect(getAvailableDecreePoints(game.save)).toBe(7);

    // 沿富国线点亮：开府屯田(1) -> 商路通达(1) -> 广积军户(2)
    expect(game.upgradeDecree('eco_start')).toBe(true);
    expect(game.upgradeDecree('eco_rate')).toBe(true);
    expect(game.upgradeDecree('eco_pop')).toBe(true);
    expect(getAvailableDecreePoints(game.save)).toBe(3);

    // 第 4 关「远征限兵」（popCapDelta = -6）在广积军户 (+8) 加成下成功拉升人口上限并获开局加金
    game.startLevel('shu_4', 'shu', []);
    game.screen = 'playing';
    expect(game.playerEco.goldDisplay).toBe(game.level.startGold + 70);
    const popWithDecree = game.getPlayerPopCap();

    // 洗点重置后恢复全额令符且远征限兵人口回落
    game.resetDecrees();
    expect(getAvailableDecreePoints(game.save)).toBe(7);
    game.startLevel('shu_4', 'shu', []);
    game.screen = 'playing';
    expect(game.getPlayerPopCap()).toBe(popWithDecree - 8);
  });

  it('路旁守卫军饷宝箱：守卫存活时不可开启，清卫后靠近立即领赏且不重复触发', () => {
    const game = new Game();
    game.startLevel('shu_1', 'shu', []);
    game.screen = 'playing';

    const chest = game.treasures[0];
    expect(chest).toBeDefined();
    expect(chest.opened).toBe(false);

    // 确认宝箱旁存在看守守卫
    const guards = game.units.filter(
      (u) => u.isAlive && u.isGarrison && u.homeCityId === chest.def.id,
    );
    expect(guards.length).toBeGreaterThanOrEqual(1);

    // 守卫未清除时，玩家站在宝箱旁无法直接开启
    const gold0 = game.playerEco.gold;
    const collector = game.spawnUnitDirect(
      UNIT_MAP.shu_shield,
      'player',
      'shu',
      chest.def.x,
      chest.def.y,
      ['cap_a'],
    )!;
    collector.setStandbyAt(chest.def.x, chest.def.y);
    game.fixedStep(1 / 60);
    expect(chest.opened).toBe(false);

    // 击败宝箱守卫后立即开启并获得全额军饷奖励，且只触发一次
    for (const g of guards) g.hp = 0;
    game.fixedStep(1 / 60);
    game.fixedStep(1 / 60);
    expect(chest.opened).toBe(true);
    expect(chest.openedBy).toBe('player');
    expect(game.playerEco.gold).toBeGreaterThanOrEqual(gold0 + chest.def.amount);

    const goldAfter = game.playerEco.gold;
    game.fixedStep(1 / 60);
    expect(game.playerEco.gold - goldAfter).toBeLessThan(10);
  });

  it('远程被近身压制：敌方近战贴脸（≤ 44px）时远程输出下降 35%，且军令调动生成抛物线起点', () => {
    const game = new Game();
    game.startLevel('shu_1', 'shu', []);
    game.screen = 'playing';
    game.units = [];
    game.projectiles = [];

    // 无近战干扰时连弩兵输出基准
    const targetFree = game.spawnUnitDirect(UNIT_MAP.wei_shield, 'enemy', 'wei', 900, 445, ['cap_b'])!;
    const bowFree = game.spawnUnitDirect(UNIT_MAP.shu_bow, 'player', 'shu', 820, 445, ['cap_a'])!;
    targetFree.stunRemaining = 5;
    bowFree.setStandbyAt(bowFree.x, bowFree.y);
    for (let i = 0; i < 90; i++) game.fixedStep(1 / 60);
    const normalDmg = targetFree.maxHp - targetFree.hp;

    // 同样距离下给连弩兵贴脸放一名敌方近战（24px）触发近身压制（-35%）
    game.units = [];
    game.projectiles = [];
    const targetPressed = game.spawnUnitDirect(UNIT_MAP.wei_shield, 'enemy', 'wei', 900, 445, ['cap_b'])!;
    const bowPressed = game.spawnUnitDirect(UNIT_MAP.shu_bow, 'player', 'shu', 820, 445, ['cap_a'])!;
    const meleeDiver = game.spawnUnitDirect(UNIT_MAP.wei_shield, 'enemy', 'wei', 844, 445, ['cap_b'])!;
    targetPressed.stunRemaining = 5;
    meleeDiver.stunRemaining = 5;
    bowPressed.setStandbyAt(bowPressed.x, bowPressed.y);
    for (let i = 0; i < 90; i++) game.fixedStep(1 / 60);
    // 弓手近身压制后对目标及贴脸近战的总输出必然显著低于安全距离基准输出
    const pressedTotalDmg =
      (targetPressed.maxHp - targetPressed.hp) + (meleeDiver.maxHp - meleeDiver.hp);
    expect(normalDmg).toBeGreaterThan(0);
    expect(pressedTotalDmg).toBeLessThan(normalDmg);

    // 验证军令调动记录抛物线光弧起点 (fromX, fromY)
    game.commandUnitsToPoint([bowPressed.id], 935, 445);
    const marker = game.commandMarkers[game.commandMarkers.length - 1];
    expect(marker).toBeDefined();
    expect(marker.fromX).toBeDefined();
    expect(marker.fromY).toBeDefined();
  });
});
