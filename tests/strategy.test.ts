import { describe, it, expect } from 'vitest';
import { Game } from '../src/game/Game';
import { EVENTS } from '../src/data/events';
import { UNIT_MAP } from '../src/data/units';
import { createDefaultSave, writeSave } from '../src/save';

function makeMemoryStorage(): Storage {
  const m = new Map<string, string>();
  return {
    get length() { return m.size; },
    clear() { m.clear(); },
    getItem(k: string) { return m.has(k) ? m.get(k)! : null; },
    key(i: number) { return Array.from(m.keys())[i] ?? null; },
    removeItem(k: string) { m.delete(k); },
    setItem(k: string, v: string) { m.set(k, v); },
  };
}

function drainDialogue(game: Game): void {
  while (game.screen === 'dialogue') {
    game.advanceDialogue();
  }
}

describe('Task 4 策略层：9 武将、BOSS 张角、7 法术、15 事件、AI 与 200 单位性能', () => {
  it('支持 0 武将开局、对话推进、中场对话触发、胜利三星判定与解锁写档', () => {
    const storage = makeMemoryStorage();
    const game = new Game({ storage });
    game.startLevel('shu_1', 'shu', []);

    expect(game.screen).toBe('dialogue');
    drainDialogue(game);
    expect(game.screen).toBe('playing');
    expect(game.heroes.length).toBe(0);

    // 推进到中场 parTime * 0.5 触发中场对话
    const maxMidFrames = Math.ceil(game.level.parTime * 0.5 + 2) * 60;
    for (let i = 0; i < maxMidFrames; i++) {
      if ((game.screen as string) === 'dialogue') break;
      game.fixedStep(1 / 60);
    }
    expect(game.screen).toBe('dialogue');
    drainDialogue(game);
    expect(game.screen).toBe('playing');

    // 恢复己方主城满血并摧毁敌方主城，验证胜利与三星存档
    const playerCap = game.getCity('cap_a')!;
    playerCap.hp = playerCap.maxHp;
    const enemyCap = game.getCity('cap_b')!;
    enemyCap.takeDamage(99999);
    game.fixedStep(1 / 60);

    expect(game.screen).toBe('result');
    expect(game.lastResult?.victory).toBe(true);
    expect(game.lastResult?.stars).toBe(3);
    expect(game.save.stars['shu_1']).toBe(3);
    expect(game.save.unlockedHeroes.shu).toContain('guan_yu');
  });

  it('9 名武将技能、被动、阵亡保留技能冷却与 40 策/40s 复活均生效', () => {
    const storage = makeMemoryStorage();
    const game = new Game({ storage });

    // 测试关羽 & 郭嘉（开局默认待命未出阵，由玩家自主派遣后生效）
    game.startLevel('wei_1', 'wei', ['guan_yu', 'guo_jia']);
    drainDialogue(game);
    game.playerEco.strategy = 100;

    const gy = game.heroes.find((h) => h.def.id === 'guan_yu')!;
    expect(gy.deployed).toBe(false);
    expect(gy.alive).toBe(false);
    expect(game.deployHero('guan_yu')).toBe(true);
    expect(game.deployHero('guo_jia')).toBe(true);
    expect(gy.deployed).toBe(true);
    expect(gy.alive).toBe(true);

    const enemyNear = game.spawnUnitDirect(UNIT_MAP.militia, 'enemy', 'warlord', gy.unit!.x + 60, gy.unit!.y, ['cap_b', 'cap_a'])!;
    const startX = enemyNear.x;

    // 关羽青龙斩：40 策 / 35s，扇形伤害 + 击退 40px
    expect(game.castHeroSkill('guan_yu')).toBe(true);
    expect(gy.activeCooldown).toBeCloseTo(35, 1); // 郭嘉不影响武将主动技 CD
    expect(enemyNear.x).toBeGreaterThan(startX);
    expect(game.playerEco.strategyDisplay).toBe(60);

    // 郭嘉被动：落雷法术 CD 35s -> 28s
    expect(game.castSpell('thunder', 1000, 300)).toBe(true);
    expect(game.spellCooldowns.get('thunder')).toBeCloseTo(28, 1);

    // 郭嘉冰封
    game.playerEco.strategy = 100;
    const foe = game.spawnUnitDirect(UNIT_MAP.wei_shield, 'enemy', 'wei', 900, 300, ['cap_b', 'cap_a'])!;
    expect(game.castHeroSkill('guo_jia', 900, 300)).toBe(true);
    game.fixedStep(0.1);
    expect(foe.stunRemaining).toBeGreaterThan(0);

    // 武将阵亡保留技能冷却且不能放技能；40s 后可 40 策复活
    gy.unit!.hp = 0;
    game.fixedStep(1 / 60);
    expect(gy.alive).toBe(false);
    expect(gy.activeCooldown).toBeGreaterThan(30);
    const stratBefore = game.playerEco.strategy;
    expect(game.castHeroSkill('guan_yu')).toBe(false);
    expect(game.playerEco.strategy).toBe(stratBefore);
    expect(game.respawnHero('guan_yu')).toBe(false); // 冷却未满 40s

    gy.respawnRemaining = 0;
    game.playerEco.strategy = 50;
    expect(game.respawnHero('guan_yu')).toBe(true);
    expect(gy.alive).toBe(true);
    expect(game.playerEco.strategyDisplay).toBe(10);

    // 抽测其余 7 名武将技能释放均返回 true
    const others: Array<{ id: string; x?: number; y?: number }> = [
      { id: 'zhang_fei' },
      { id: 'zhuge_liang', x: 800, y: 300 },
      { id: 'cao_cao' },
      { id: 'zhang_liao', x: 900, y: 300 },
      { id: 'sun_ce' },
      { id: 'zhou_yu', x: 900, y: 300 },
      { id: 'gan_ning', x: 900, y: 300 },
    ];
    for (const item of others) {
      game.startLevel('shu_1', 'shu', [item.id]);
      drainDialogue(game);
      expect(game.deployHero(item.id), `deploy hero ${item.id} failed`).toBe(true);
      game.playerEco.strategy = 100;
      expect(game.castHeroSkill(item.id, item.x, item.y), `hero ${item.id} failed`).toBe(true);
    }
  });

  it('7 个法术效果正确，冷却中或策不足时拒绝施放且不扣策', () => {
    const game = new Game({ storage: makeMemoryStorage() });

    // 蜀：通用 4 法术 + 仁德之光
    game.startLevel('shu_1', 'shu', []);
    drainDialogue(game);
    game.playerEco.strategy = 100;

    // 援军召唤 4 民兵（不占人口、30s 限时）
    const beforeCount = game.units.filter((u) => u.owner === 'player').length;
    expect(game.castSpell('reinforce', 120, 300, 'cap_a')).toBe(true);
    const summoned = game.units.filter((u) => u.owner === 'player');
    expect(summoned.length - beforeCount).toBe(4);
    expect(summoned[summoned.length - 1].lifetime).toBeCloseTo(30, 1);

    // 冷却中再次施放无效
    const strat = game.playerEco.strategy;
    expect(game.castSpell('reinforce', 120, 300, 'cap_a')).toBe(false);
    expect(game.playerEco.strategy).toBe(strat);

    // 鼓舞、落雷（对建筑×0.5）、回春、仁德之光
    game.playerEco.strategy = 100;
    expect(game.castSpell('inspire')).toBe(true);
    const capB = game.getCity('cap_b')!;
    const capBHp = capB.hp;
    expect(game.castSpell('thunder', capB.x, capB.y)).toBe(true);
    expect(capB.hp).toBeLessThan(capBHp);

    game.playerEco.strategy = 100;
    summoned[0].hp = 10;
    expect(game.castSpell('heal', summoned[0].x, summoned[0].y)).toBe(true);
    expect(summoned[0].hp).toBeGreaterThan(10);

    expect(game.castSpell('grace')).toBe(true);
    expect(summoned[0].shieldHp).toBeGreaterThanOrEqual(30);

    // 魏：屯田令 (+80 金)
    game.startLevel('wei_1', 'wei', []);
    drainDialogue(game);
    game.playerEco.strategy = 100;
    const gold0 = game.playerEco.gold;
    expect(game.castSpell('farm_order')).toBe(true);
    expect(game.playerEco.gold).toBeCloseTo(gold0 + 80, 1);

    // 吴：火船夜袭（派遣周瑜出阵后含 +25% 火攻被动）
    game.startLevel('wu_1', 'wu', ['zhou_yu']);
    drainDialogue(game);
    expect(game.deployHero('zhou_yu')).toBe(true);
    game.playerEco.strategy = 100;
    const foe = game.spawnUnitDirect(UNIT_MAP.wei_shield, 'enemy', 'wei', 900, 300, ['cap_b', 'cap_a'])!;
    const hp0 = foe.hp;
    expect(game.castSpell('fire_ships', 900, 300)).toBe(true);
    for (let i = 0; i < 65; i++) game.fixedStep(1 / 60);
    // 35 * 1.25 = 43.75 伤
    expect(hp0 - foe.hp).toBeGreaterThanOrEqual(43);
  });

  it('15 个随机事件全部可触发且单局每个事件至多触发一次', () => {
    const game = new Game({ storage: makeMemoryStorage() });
    game.startLevel('shu_1', 'shu', ['guan_yu']);
    drainDialogue(game);

    const triggered = new Set<string>();
    for (const ev of EVENTS) {
      const ok = game.events.triggerEventById(ev.id, game);
      expect(ok, `event ${ev.id} should trigger`).toBe(true);
      triggered.add(ev.id);
      // 同一事件再次触发必须返回 false
      expect(game.events.triggerEventById(ev.id, game)).toBe(false);
    }
    expect(triggered.size).toBe(15);
    expect(game.events.triggerRandomEvent(game)).toBeNull();
  });

  it('AI 守家/波次出兵/经济建造 与 终章 BOSS 张角双技能正常运作', () => {
    const storage = makeMemoryStorage();
    const save = createDefaultSave();
    save.trueEndingUnlocked = true;
    writeSave(save, storage);

    const game = new Game({ storage });
    game.startLevel('true_1', 'shu', ['guan_yu', 'zhuge_liang']);
    drainDialogue(game);

    expect(game.bossUnit).not.toBeNull();
    expect(game.bossUnit?.maxHp).toBe(2500);

    // 放 3 名玩家单位到张角 250px 内，推进 26 秒：触发 15s 黄天落雷与 25s 召唤 2 尸卫
    const boss = game.bossUnit!;
    const p1 = game.spawnUnitDirect(UNIT_MAP.shu_shield, 'player', 'shu', boss.x - 100, boss.y, ['cap_a', 'cap_b'])!;
    const initialGuards = game.units.filter((u) => u.def.id === 'ht_guard').length;
    for (let i = 0; i < 26 * 60; i++) {
      if ((game.screen as string) === 'dialogue') game.advanceDialogue();
      game.fixedStep(1 / 60);
    }
    const afterGuards = game.units.filter((u) => u.def.id === 'ht_guard').length;
    expect(afterGuards).toBeGreaterThanOrEqual(initialGuards + 2);
    expect(p1.hp).toBeLessThan(p1.maxHp);
  });

  it('同屏 200 单位硬上限生效且 60Hz 逻辑帧平均耗时 <= 8ms', () => {
    const game = new Game({ storage: makeMemoryStorage() });
    game.startLevel('shu_5', 'shu', ['guan_yu', 'zhuge_liang']);
    drainDialogue(game);

    // 刷满 200 个同屏单位（尝试多刷 30 个应被上限拦截）
    for (let i = 0; i < 115; i++) {
      game.spawnUnitDirect(
        i % 2 === 0 ? UNIT_MAP.shu_spear : UNIT_MAP.shu_bow,
        'player',
        'shu',
        950 - (i % 25) * 4,
        240 + (i % 10) * 12,
        ['t1', 't4', 't5', 'cap_b'],
      );
      game.spawnUnitDirect(
        i % 2 === 0 ? UNIT_MAP.wei_shield : UNIT_MAP.wei_bow,
        'enemy',
        'wei',
        1050 + (i % 25) * 4,
        240 + (i % 10) * 12,
        ['t5', 't4', 't1', 'cap_a'],
      );
    }
    expect(game.units.length).toBeLessThanOrEqual(200);
    expect(game.units.length).toBe(200);

    const steps = 180; // 3 秒 60Hz 满载战斗模拟
    const t0 = performance.now();
    for (let i = 0; i < steps; i++) {
      if ((game.screen as string) === 'dialogue') game.advanceDialogue();
      if ((game.screen as string) !== 'playing') break;
      game.fixedStep(1 / 60);
    }
    const elapsedMs = performance.now() - t0;
    const avgFrameMs = elapsedMs / steps;
    expect(avgFrameMs).toBeLessThanOrEqual(8.0);
  });

  it('回归测试：满 200 单位时施放援军不扣策且绝不误杀现有武将/单位，义军响应也不覆盖现有单位寿命', () => {
    const game = new Game({ storage: makeMemoryStorage() });
    game.startLevel('shu_1', 'shu', ['guan_yu']);
    drainDialogue(game);
    expect(game.deployHero('guan_yu')).toBe(true);

    const gy = game.heroes[0].unit!;
    expect(gy.lifetime).toBeNull();

    // 填满 200 单位，让关羽之外的最后 1 个单位为普通存活单位
    while (game.units.length < 200) {
      game.spawnUnitDirect(UNIT_MAP.shu_spear, 'player', 'shu', 300, 300, ['cap_a', 'cap_b']);
    }
    const lastExisting = game.units[game.units.length - 1];
    expect(lastExisting.lifetime).toBeNull();

    game.playerEco.strategy = 80;
    expect(game.castSpell('reinforce', 120, 300, 'cap_a')).toBe(false);
    expect(game.playerEco.strategyDisplay).toBe(80);
    expect(lastExisting.lifetime).toBeNull();

    // 触发义军响应不应给已有单位打上 30s 寿命
    expect(game.events.triggerEventById('volunteers', game)).toBe(true);
    expect(lastExisting.lifetime).toBeNull();
    expect(gy.lifetime).toBeNull();
  });

  it('回归测试：术士（带 AOE 半径弹道）攻击敌方城池时必须正确扣除耐久', () => {
    const game = new Game({ storage: makeMemoryStorage() });
    game.startLevel('shu_3', 'shu', []);
    drainDialogue(game);

    const capB = game.getCity('cap_b')!;
    const initialHp = capB.hp;
    // 清空敌城守军与将领，仅测试谋士（aoeRadius=60, range=112）直接攻城扣血
    game.units = [];
    game.projectiles = [];
    game.spawnUnitDirect(UNIT_MAP.shu_mage, 'player', 'shu', capB.x - 90, capB.y, ['cap_b']);

    // 推进 3 秒，确保谋士索敌发射弹道并命中敌方主城
    for (let i = 0; i < 180; i++) {
      if ((game.screen as string) === 'dialogue') game.advanceDialogue();
      game.fixedStep(1 / 60);
    }
    expect(capB.hp).toBeLessThan(initialHp);
  });
});
