import { describe, expect, it } from 'vitest';
import { LEVEL_STORIES } from '../src/data/story';
import { UNIT_MAP } from '../src/data/units';
import { getCityBuildPlotPos } from '../src/game/City';
import { Game } from '../src/game/Game';
import { resolveSpeakerPortrait } from '../src/ui/Dialogue';

describe('原版《城邦争霸》核心机制 ×《三国演义》同盟与终局架构', () => {
  it('孙刘同盟关卡（wu_3 赤壁火攻）：友军 AI 与玩家互不伤害、共同讨曹，攻破曹营即获胜', () => {
    const game = new Game();
    game.startLevel('wu_3', 'wu', ['zhou_yu']);
    game.screen = 'playing';

    expect(game.isHostile('player', 'enemy2')).toBe(false);
    expect(game.isHostile('enemy2', 'player')).toBe(false);
    expect(game.isHostile('player', 'enemy')).toBe(true);
    expect(game.isHostile('enemy2', 'enemy')).toBe(true);

    // 落雷轰在盟军主城 cap_c 上绝不误伤盟军主城与盟军将士
    const allyCap = game.getCity('cap_c')!;
    const allyHpBefore = allyCap.hp;
    game.playerEco.strategy = 100;
    expect(game.castSpell('thunder', allyCap.x, allyCap.y)).toBe(true);
    expect(allyCap.hp).toBe(allyHpBefore);

    // 无需摧毁盟军 cap_c，只要攻破主敌曹操 cap_b 即直接判定大获全胜！
    const enemyCap = game.getCity('cap_b')!;
    enemyCap.takeDamage(99999);
    game.fixedStep(1 / 60);
    expect(game.screen).toBe('result');
    expect(game.lastResult?.victory).toBe(true);
  });

  it('曹魏终局关卡（wei_5 中原一统）：蜀吴结成讨曹联军互不内耗，需一并击破方获全胜', () => {
    const game = new Game();
    game.startLevel('wei_5', 'wei', []);
    game.screen = 'playing';

    expect(game.isHostile('enemy', 'enemy2')).toBe(false);
    expect(game.isHostile('player', 'enemy')).toBe(true);
    expect(game.isHostile('player', 'enemy2')).toBe(true);

    const capB = game.getCity('cap_b')!;
    const capC = game.getCity('cap_c')!;
    capB.takeDamage(99999);
    game.fixedStep(1 / 60);
    expect(game.screen).toBe('playing');

    capC.takeDamage(99999);
    game.fixedStep(1 / 60);
    expect(game.screen).toBe('result');
    expect(game.lastResult?.victory).toBe(true);
  });

  it('驻城休整机制：脱战部队驻留己方受损城池旁会自动修复城墙耐久并恢复自身兵力', () => {
    const game = new Game();
    game.startLevel('shu_1', 'shu', []);
    game.screen = 'playing';

    const capA = game.getCity('cap_a')!;
    capA.hp = capA.maxHp - 200;
    const soldier = game.spawnUnitDirect(
      UNIT_MAP.shu_spear,
      'player',
      'shu',
      capA.x + 20,
      capA.y + 10,
      ['cap_a'],
    )!;
    soldier.setStandbyAt(capA.x + 20, capA.y + 10);
    soldier.hp = Math.floor(soldier.maxHp * 0.4);
    const cityHp0 = capA.hp;
    const unitHp0 = soldier.hp;

    for (let i = 0; i < 120; i++) {
      game.fixedStep(1 / 60);
    }

    expect(capA.hp).toBeGreaterThan(cityHp0 + 20);
    expect(soldier.hp).toBeGreaterThan(unitHp0 + 15);
  });

  it('奇门法坛 / 双祈禳石碑破封终极禁咒「天火陨星 (meteor)」并重创敌军与城池', () => {
    const game = new Game();
    game.startLevel('shu_3', 'shu', []); // 模板 C 含 t7 北巅烽台 (beacon)
    game.screen = 'playing';
    game.playerEco.strategy = 100;

    // 未占领法坛时禁咒处于封印态，不扣策
    expect(game.isObeliskSpellUnlocked()).toBe(false);
    expect(game.castSpell('meteor', 255, 170)).toBe(false);
    expect(game.playerEco.strategyDisplay).toBe(100);

    // 占领奇门法坛 t7 后实时破封并弹出禁咒播报
    const beaconCity = game.getCity('t7')!;
    beaconCity.owner = 'player';
    beaconCity.isRuins = false;
    game.fixedStep(1 / 60);

    expect(game.isObeliskSpellUnlocked()).toBe(true);
    expect(game.toasts.some((t) => t.title.includes('奇门禁咒破封'))).toBe(true);

    const capB = game.getCity('cap_b')!;
    const capHp0 = capB.hp;
    const foe = game.spawnUnitDirect(
      UNIT_MAP.wei_shield,
      'enemy',
      'wei',
      capB.x + 15,
      capB.y,
      ['cap_b'],
    )!;
    const foeHp0 = foe.hp;

    expect(game.castSpell('meteor', capB.x, capB.y)).toBe(true);
    expect(capB.hp).toBeLessThan(capHp0 - 80);
    expect(foe.hp).toBeLessThan(foeHp0 - 100);
    expect(foe.stunRemaining).toBeGreaterThan(0.5);
  });

  it('环城木牌建造桩点选建造 & 路旁宝箱酣睡山贼守卫靠近惊醒逻辑正常', () => {
    const game = new Game();
    game.startLevel('shu_1', 'shu', []);
    game.screen = 'playing';
    game.playerEco.gold = 500;

    // 验证宝箱守卫初始处于 Zz 酣睡态，我军逼近 96px 内立即惊醒
    const sleepingGuards = game.units.filter((u) => u.isTreasureGuard && u.isSleeping);
    expect(sleepingGuards.length).toBeGreaterThan(0);
    const g0 = sleepingGuards[0];
    game.spawnUnitDirect(
      UNIT_MAP.shu_shield,
      'player',
      'shu',
      g0.x + 50,
      g0.y,
      ['cap_a'],
    );
    game.fixedStep(1 / 60);
    expect(g0.isSleeping).toBe(false);
    expect(g0.wakeAlertTimer).toBeGreaterThan(0);

    // 验证城镇木牌桩坐标与点选建造
    const t1 = game.getCity('t1')!;
    t1.owner = 'player';
    t1.isRuins = false;
    const plotPos = getCityBuildPlotPos(
      t1,
      0,
      game.template.worldWidth,
      game.template.worldHeight,
    );
    expect(Math.hypot(plotPos.x - t1.x, plotPos.y - t1.y)).toBeGreaterThan(40);
    expect(game.selectTownBuildPlot('t1', 0)).toBe(true);
    expect(game.selectedBuildPlot).toEqual({ cityId: 't1', slotIndex: 0 });
    expect(game.buildInCitySlot('t1', 0, 'farm')).toBe(true);
    expect(game.selectedBuildPlot).toBeNull();
  });

  it('全 16 关战前与战中剧情对话角色（含盟军标注与刘备/夏侯惇/孙权）均绑定有效立绘资源', () => {
    for (const [levelId, story] of Object.entries(LEVEL_STORIES)) {
      for (const line of [...story.opening, ...story.mid]) {
        const sep = line.indexOf('：');
        if (sep !== -1) {
          const speaker = line.slice(0, sep);
          const ref = resolveSpeakerPortrait(speaker, false);
          expect(ref, `${levelId} 角色「${speaker}」缺少立绘映射`).not.toBeNull();
        }
      }
    }
    expect(resolveSpeakerPortrait('桃园起兵 · 战前旁白', true, 'shu')).toEqual({
      cat: 'buildings',
      key: 'citadel_shu',
    });
  });

  it('局内三系军械升阶（Ⅰ→Ⅱ→Ⅲ）、铁骑冲锋/长枪迎击蓄势与百战老兵金星 ★ 晋升闭环正常', () => {
    const game = new Game();
    game.startLevel('shu_2', 'shu', []); // 模板 B 含 t3 铁洲城 (armory 奇观)
    game.screen = 'playing';
    game.playerEco.gold = 900;
    game.playerEco.food = 500;

    // 1. 初始主城 Lv.1 且未占铁匠坊时，不可跨级锻造 Ⅱ 阶军械
    expect(game.canUpgradeArmory('ranged', 'player').ok).toBe(false);

    // 招募连弩兵、蜀骑兵与蜀枪兵
    const capA = game.getCity('cap_a')!;
    const bow = game.spawnUnitDirect(UNIT_MAP.shu_bow, 'player', 'shu', capA.x, capA.y, ['cap_a'])!;
    const cav = game.spawnUnitDirect(UNIT_MAP.shu_cav, 'player', 'shu', capA.x, capA.y, ['cap_a'])!;
    const spear = game.spawnUnitDirect(UNIT_MAP.shu_spear, 'player', 'shu', capA.x, capA.y, ['cap_a'])!;
    const bowBaseAtk = bow.atk;
    const cavBaseHp = cav.maxHp;

    // 2. 占领铁匠坊据点 t3 后，直接解锁 Ⅱ 阶与 Ⅲ 阶军械锻造，且场上现存部队实时换装增强！
    const armoryTown = game.getCity('t3')!;
    armoryTown.owner = 'player';
    armoryTown.isRuins = false;

    expect(game.upgradeArmory('ranged', 'player')).toBe(true);
    expect(game.getArmoryTier('player', 'ranged')).toBe(2);
    expect(bow.armoryTier).toBe(2);
    expect(bow.atk).toBeGreaterThan(bowBaseAtk);

    expect(game.upgradeArmory('ranged', 'player')).toBe(true);
    expect(game.getArmoryTier('player', 'ranged')).toBe(3);
    expect(bow.armoryTier).toBe(3);

    expect(game.upgradeArmory('cavalry', 'player')).toBe(true);
    expect(cav.maxHp).toBeGreaterThan(cavBaseHp);

    // 3. 骑兵奔袭冲锋 & 长枪迎击首刺生效，且脱战 2.2s 后自动重新蓄势
    const cavStrike1 = cav.consumeStrikeInfo();
    expect(cavStrike1.kind).toBe('charge');
    expect(cavStrike1.mult).toBeCloseTo(2.1 + 0.25, 2);
    expect(cav.consumeStrikeInfo().mult).toBe(1.0);
    cav.inCombat = false;
    cav.tickStatus(2.3, false);
    expect(cav.consumeStrikeInfo().kind).toBe('charge');

    const spearStrike = spear.consumeStrikeInfo();
    expect(spearStrike.kind).toBe('brace');
    expect(spearStrike.mult).toBeCloseTo(1.65, 2);

    // 4. 百战老兵金星 ★ 晋升：累计杀敌 2 人或造成 >= 240 伤害后自动晋升并强化属性
    const atkBeforeVet = bow.atk;
    const hpBeforeVet = bow.maxHp;
    bow.recordCombatDamage(250);
    expect(bow.isVeteran).toBe(true);
    expect(bow.atk).toBeGreaterThan(atkBeforeVet);
    expect(bow.maxHp).toBeGreaterThan(hpBeforeVet);
  });
});
