import { describe, it, expect } from 'vitest';
import { BOSS_ZHANG_JIAO, HEROES } from '../src/data/heroes';
import { MAP_TEMPLATE_MAP } from '../src/data/maps';
import { RIG_ATLAS_MANIFEST } from '../src/data/rigAtlasMeta';
import { UNITS, UNIT_MAP } from '../src/data/units';
import {
  computeMultiJointPose,
  resolveCharacterSpec,
} from '../src/game/CharacterRigPainter';
import { Game } from '../src/game/Game';
import { createHeroUnit } from '../src/game/Hero';
import {
  findRiverBridgeSpots,
  sampleEdgeCurveWithWidths,
} from '../src/game/RoadGeometry';
import { UnitEntity } from '../src/game/Unit';
import { computeRigPose, getAttackMotionStyle } from '../src/game/UnitPainter';

describe('草图参考多关节骨骼建模、武将零倒走保证与 2.5D 拱桥跨度', () => {
  it('全部 10 位名将与 26 种兵种均拥有贴合草图 (1)(3)(4) 的独立服化道与兵器配置', () => {
    const heroSpecs = [...HEROES, BOSS_ZHANG_JIAO].map((h) => {
      const u = createHeroUnit(900, h, 'player', h.faction, 200, 200, ['cap_a']);
      if (h.id === 'zhang_jiao') u.isBoss = true;
      return [h.id, resolveCharacterSpec(u)] as const;
    });
    const byHero = Object.fromEntries(heroSpecs);

    // 草图 1 标志性服化道核验
    expect(byHero.guan_yu.skin).toBe('#C83E2E');
    expect(byHero.guan_yu.weapon).toBe('green_dragon_glaive');
    expect(byHero.guan_yu.beardStyle).toBe('long_flow');
    expect(byHero.zhang_fei.weapon).toBe('serpent_spear');
    expect(byHero.zhuge_liang.headgear).toBe('lun_jin');
    expect(byHero.zhuge_liang.weapon).toBe('feather_fan');
    expect(byHero.cao_cao.weapon).toBe('royal_sword');
    expect(byHero.guo_jia.offhand).toBe('wine_gourd');
    expect(byHero.gan_ning.bareChest).toBe(true);
    expect(byHero.gan_ning.chestBells).toBe(true);
    expect(byHero.gan_ning.weapon).toBe('iron_chain');
    expect(byHero.zhang_jiao.weapon).toBe('nine_node_staff');

    // 草图 3 三阵营差异化盾牌、弓弩、战马毛色与投石车轮辐弹药核验
    const makeUnit = (id: string) => {
      const def = UNIT_MAP[id];
      const vis = def.faction === 'militia' ? 'shu' : def.faction;
      return new UnitEntity(1, def, 'player', vis, 100, 100, ['cap_a']);
    };

    expect(resolveCharacterSpec(makeUnit('shu_shield')).offhand).toBe('round_iron_shield');
    expect(resolveCharacterSpec(makeUnit('wei_shield')).offhand).toBe('kite_tower_shield');
    expect(resolveCharacterSpec(makeUnit('wu_shield')).offhand).toBe('bronze_beast_shield');

    expect(resolveCharacterSpec(makeUnit('shu_bow')).weapon).toBe('repeat_crossbow');
    expect(resolveCharacterSpec(makeUnit('wei_bow')).weapon).toBe('crossbow');
    expect(resolveCharacterSpec(makeUnit('wu_bow')).weapon).toBe('recurve_bow');

    expect(resolveCharacterSpec(makeUnit('shu_cav')).horseCoat).toBe('white');
    expect(resolveCharacterSpec(makeUnit('wei_cav')).horseCoat).toBe('bay');
    expect(resolveCharacterSpec(makeUnit('wu_cav')).horseCoat).toBe('chestnut');
    expect(resolveCharacterSpec(makeUnit('wei_unique')).horseCoat).toBe('armored_bay');

    expect(resolveCharacterSpec(makeUnit('shu_siege')).siegePayload).toBe('stone');
    expect(resolveCharacterSpec(makeUnit('wei_siege')).siegePayload).toBe('fireball');
    expect(resolveCharacterSpec(makeUnit('ht_guard')).skeletalFace).toBe(true);
    expect(UNITS.length).toBe(26);

    // 校验所有武将与兵种在 4 张手绘骨骼图集中均具备完整无缺的真实部件坐标（零漏件、零空矩形）
    const allSpecs = [
      ...heroSpecs.map(([, s]) => s),
      ...UNITS.map((u) => resolveCharacterSpec(makeUnit(u.id))),
    ];
    for (const sp of allSpecs) {
      const hm = RIG_ATLAS_MANIFEST.humanoids[sp.humanoidId];
      expect(hm).toBeDefined();
      const bag = RIG_ATLAS_MANIFEST.atlases[hm.atlas] as Record<
        string,
        { w: number; h: number }
      >;
      for (const bone of ['head', 'torso', 'mainArm', 'leadArm', 'leftLeg', 'rightLeg']) {
        const rect = bag[`${hm.prefix}.${bone}`];
        expect(rect, `${hm.prefix}.${bone}`).toBeDefined();
        expect(rect.w).toBeGreaterThan(8);
        expect(rect.h).toBeGreaterThan(8);
      }
      if (sp.weaponAtlasKey) {
        const wRect = RIG_ATLAS_MANIFEST.atlases.weapons[sp.weaponAtlasKey];
        expect(wRect).toBeDefined();
        expect(wRect.w).toBeGreaterThan(20);
      }
      if (sp.offhandAtlasKey) {
        const oRect = RIG_ATLAS_MANIFEST.atlases.weapons[sp.offhandAtlasKey];
        expect(oRect).toBeDefined();
        expect(oRect.w).toBeGreaterThan(20);
      }
      if (sp.horseCoat) {
        for (const hbone of ['barrel', 'neckHead', 'tail', 'hindFar', 'foreFar', 'hindNear', 'foreNear']) {
          const hRect = (RIG_ATLAS_MANIFEST.atlases.mounts as Record<string, { w: number; h: number }>)[
            `horse_${sp.horseCoat}.${hbone}`
          ];
          expect(hRect, `horse_${sp.horseCoat}.${hbone}`).toBeDefined();
          expect(hRect.w).toBeGreaterThan(10);
        }
      }
    }
  });

  it('人形/骑兵/攻城车具备完整多关节运动学：膝盖自然向后屈伸、肩肘腕联动、满弓拉弦、四蹄错相与车轮滚动', () => {
    // 1. 步兵髋+膝+双臂反相行军
    const spear = new UnitEntity(11, UNIT_MAP.shu_spear, 'player', 'shu', 200, 200, ['cap_a']);
    spear.animTime = 0.22;
    const walk = computeRigPose(spear, true).joints;
    expect(walk.leftLeg.hipOrShoulderRot * walk.rightLeg.hipOrShoulderRot).toBeLessThan(0);
    // 人类膝关节在规范 +X 朝向下恒 >= 0（向后屈小腿，绝不反向折腿）
    expect(walk.leftLeg.kneeOrElbowRot).toBeGreaterThan(0);
    expect(walk.rightLeg.kneeOrElbowRot).toBeGreaterThan(0);

    // 2. 挥刀三节臂（蓄力高举过顶 -> 爆发劈落）
    const guan = createHeroUnit(12, HEROES[0], 'player', 'shu', 200, 200, ['cap_a']);
    guan.onAttackPerformed();
    guan.attackAnimTimer = guan.attackAnimDuration * (1 - 0.26);
    const windup = computeRigPose(guan, false).joints;
    guan.attackAnimTimer = guan.attackAnimDuration * (1 - 0.52);
    const cleave = computeRigPose(guan, false).joints;
    expect(windup.mainArm.hipOrShoulderRot).toBeLessThan(-1.1);
    expect(cleave.mainArm.hipOrShoulderRot).toBeGreaterThan(windup.mainArm.hipOrShoulderRot + 0.8);

    // 3. 反曲弓拉弦 -> 撒放归零
    const archer = new UnitEntity(13, UNIT_MAP.wu_bow, 'player', 'wu', 200, 200, ['cap_a']);
    archer.onAttackPerformed();
    archer.attackAnimTimer = archer.attackAnimDuration * (1 - 0.36);
    const drawn = computeMultiJointPose(archer, false, getAttackMotionStyle(archer));
    archer.attackAnimTimer = archer.attackAnimDuration * (1 - 0.58);
    const released = computeMultiJointPose(archer, false, getAttackMotionStyle(archer));
    expect(drawn.bowDraw).toBeGreaterThan(0.7);
    expect(released.bowDraw).toBe(0);

    // 4. 骑兵四腿错相 + 冲锋平端骑枪
    const cav = new UnitEntity(14, UNIT_MAP.wei_unique, 'player', 'wei', 200, 200, ['cap_a']);
    cav.animTime = 0.25;
    cav.outOfCombatTime = 3.0;
    const gallop = computeRigPose(cav, true).joints;
    expect(gallop.horseLegs[0].hipOrShoulderRot).not.toBeCloseTo(
      gallop.horseLegs[2].hipOrShoulderRot,
      2,
    );
    expect(gallop.horseLegs[0].hipOrShoulderRot * gallop.horseLegs[2].hipOrShoulderRot).toBeLessThan(0);
    expect(gallop.riderTorsoRot).toBeGreaterThan(0.12);

    // 5. 投石车轮滚动与抛石臂甩动脱弹
    const siege = new UnitEntity(15, UNIT_MAP.wei_siege, 'player', 'wei', 200, 200, ['cap_a']);
    siege.travelDist = 48;
    siege.onAttackPerformed();
    siege.attackAnimTimer = siege.attackAnimDuration * (1 - 0.22);
    const siegeWinch = computeRigPose(siege, false).joints;
    siege.attackAnimTimer = siege.attackAnimDuration * (1 - 0.54);
    const siegeLaunch = computeRigPose(siege, false).joints;
    expect(siegeWinch.wheelRot).toBeCloseTo(48 * 0.125, 4);
    expect(siegeWinch.projectileLoaded).toBe(true);
    expect(siegeLaunch.throwArmRot).toBeGreaterThan(siegeWinch.throwArmRot + 1.4);
    expect(siegeLaunch.projectileLoaded).toBe(false);
  });

  it('武将与士兵向任意方向行军（即使身后射程外存在敌军）均严格朝向真实前进方向，绝不倒着走路', () => {
    const game = new Game();
    game.startLevel('shu_1', 'shu', ['zhuge_liang']);
    game.screen = 'playing';
    // 清空干扰守军，专门验证调遣名将向右进军与向左回撤的全程朝向
    game.units = [];
    const deployed = game.deployHero('zhuge_liang');
    expect(deployed).toBe(true);

    const hero = game.units.find((u) => u.isHero)!;
    expect(hero).toBeDefined();

    // 在诸葛亮左侧（身后射程外 155px 处，射程 118 < 155 <= 索敌半径 200）放置一名敌军干扰源
    const behindEnemy = game.spawnUnitDirect(
      UNIT_MAP.wei_shield,
      'enemy',
      'wei',
      Math.max(30, hero.x - 155),
      hero.y,
      ['cap_a'],
    )!;
    behindEnemy.speed = 0;

    // 下令诸葛亮向右侧镇池 t2 进军：即便身后有射程外敌军，行军途中 facing 必须全程为 +1（朝右前进，绝不倒退走！）
    const t2 = game.getCity('t2')!;
    expect(game.commandUnitsToPoint([hero.id], t2.x, t2.y)).toBe(true);

    let movedRightFrames = 0;
    for (let step = 0; step < 120; step++) {
      const prevX = hero.x;
      game.fixedStep(1 / 60);
      const dx = hero.x - prevX;
      if (dx > 0.15) {
        expect(hero.facing).toBe(1);
        movedRightFrames++;
      }
    }
    expect(movedRightFrames).toBeGreaterThan(20);

    // 再下令向左回撤回主城 cap_a：向右转左后 facing 必须立即切为 -1（朝左前进，绝不倒退走！）
    const capA = game.getCity('cap_a')!;
    behindEnemy.hp = 0;
    expect(game.commandUnitsToPoint([hero.id], capA.x, capA.y)).toBe(true);

    let movedLeftFrames = 0;
    for (let step = 0; step < 120; step++) {
      const prevX = hero.x;
      game.fixedStep(1 / 60);
      const dx = hero.x - prevX;
      if (dx < -0.15) {
        expect(hero.facing).toBe(-1);
        movedLeftFrames++;
      }
    }
    expect(movedLeftFrames).toBeGreaterThan(20);
  });

  it('跨河拱桥自动计算斜交跨水净距与桥面路宽，完整覆盖河面不留断截土路', () => {
    const tpl = MAP_TEMPLATE_MAP.A;
    const nodeMap = new Map(tpl.nodes.map((n) => [n.id, n]));
    const pts = sampleEdgeCurveWithWidths(
      nodeMap.get('t2')!,
      nodeMap.get('t3')!,
      't2',
      't3',
      'plains',
      26,
      tpl.worldWidth,
      tpl.worldHeight,
      tpl,
    );
    const bridges = findRiverBridgeSpots(pts, tpl);
    expect(bridges.length).toBeGreaterThanOrEqual(1);
    for (const br of bridges) {
      expect(br.span).toBeGreaterThanOrEqual(tpl.rivers![0].width + 24);
      expect(br.halfWidth).toBeGreaterThanOrEqual(17);
    }
  });
});
