import { describe, it, expect } from 'vitest';
import { FACTIONS } from '../src/data/factions';
import { UNITS, UNIT_MAP, FACTION_UNITS } from '../src/data/units';
import { HEROES, HERO_MAP, BOSS_ZHANG_JIAO } from '../src/data/heroes';
import { SPELLS, SPELL_MAP, getFactionSpells } from '../src/data/spells';
import { BUILDINGS, BUILDING_MAP, CAPITAL_LEVELS, TOWN_LEVELS, TOWER_STATS } from '../src/data/buildings';
import { EVENTS, EVENT_MAP } from '../src/data/events';
import { MAP_TEMPLATES, MAP_TEMPLATE_MAP } from '../src/data/maps';
import { findShortestPath } from '../src/game/Pathfinding';
import { LEVELS, LEVEL_MAP } from '../src/data/levels';
import { CAMPAIGN_STORIES, LEVEL_STORIES, TRUE_ENDING_TEXT, TRUE_ENDING_UNLOCK_TEXT } from '../src/data/story';

describe('核心静态数据表完整性（对齐施工文档第 2–5 章）', () => {
  it('包含 4 个势力及其主色、主城配置', () => {
    expect(FACTIONS.shu.color).toBe('#3A9D5D');
    expect(FACTIONS.shu.capitalName).toBe('成都');
    expect(FACTIONS.wei.color).toBe('#2F5DA8');
    expect(FACTIONS.wei.capitalName).toBe('许昌');
    expect(FACTIONS.wu.color).toBe('#C0392B');
    expect(FACTIONS.wu.capitalName).toBe('建业');
    expect(FACTIONS.huang.color).toBe('#7B4FA0');
    expect(FACTIONS.huang.playable).toBe(false);
  });

  it('包含 26 个兵种且血量/伤害梯队对齐原版《城邦争霸》双榜单设计（盾械厚血低单发、弓谋脆皮高爆发、骑枪冲锋迎击）', () => {
    expect(UNITS.length).toBe(26);
    expect(FACTION_UNITS.shu.length).toBe(7);
    expect(FACTION_UNITS.wei.length).toBe(7);
    expect(FACTION_UNITS.wu.length).toBe(7);

    expect(UNIT_MAP.shu_shield).toMatchObject({
      name: '藤甲盾卫',
      cls: 'shield',
      costGold: 45,
      costFood: 25,
      pop: 2,
      hp: 410,
      atk: 15,
      atkMin: 13,
      atkMax: 17,
      armor: 38,
      buildingMult: 1.0,
    });
    expect(UNIT_MAP.wei_unique).toMatchObject({
      name: '虎豹骑',
      cls: 'unique',
      pop: 4,
      hp: 365,
      atk: 31,
      chargeMult: 2.25,
      armor: 22,
      buildingMult: 1.2,
    });
    expect(UNIT_MAP.wu_siege).toMatchObject({
      name: '投石车',
      cls: 'siege',
      pop: 4,
      hp: 450,
      atk: 30,
      buildingMult: 4.5,
    });
    expect(UNIT_MAP.ht_mage).toMatchObject({
      name: '妖术师',
      hp: 200,
      atk: 35,
      aoeRadius: 70,
    });

    // 验证全阵营无血量/伤害倒挂：重盾与攻城车血量显著高于弓兵，弓兵与谋士基础单发显著高于重盾
    for (const fac of ['shu', 'wei', 'wu'] as const) {
      const shield = UNIT_MAP[`${fac}_shield`];
      const bow = UNIT_MAP[`${fac}_bow`];
      const mage = UNIT_MAP[`${fac}_mage`];
      const siege = UNIT_MAP[`${fac}_siege`];
      expect(shield.hp).toBeGreaterThan(bow.hp * 2.4);
      expect(siege.hp).toBeGreaterThan(bow.hp * 3.0);
      expect(bow.atk).toBeGreaterThan(shield.atk * 1.5);
      expect(mage.atk).toBeGreaterThan(shield.atk * 1.8);
      expect(siege.buildingMult).toBeGreaterThanOrEqual(4.0);
    }
  });

  it('包含 9 名可招募武将与终章 BOSS 张角', () => {
    expect(HEROES.length).toBe(9);
    expect(Object.keys(HERO_MAP)).toHaveLength(9);
    expect(HERO_MAP.guan_yu).toMatchObject({ hp: 720, atk: 38, armor: 28 });
    expect(HERO_MAP.guo_jia.active).toMatchObject({ cost: 40, cooldown: 45, target: 'point', radius: 180 });
    expect(HERO_MAP.gan_ning).toMatchObject({ hp: 580, speed: 47, armor: 18 });
    expect(BOSS_ZHANG_JIAO).toMatchObject({
      id: 'zhang_jiao',
      hp: 2500,
      atk: 50,
      attackSpeed: 0.85,
      range: 122,
      speed: 27,
      armor: 30,
      buildingMult: 1.2,
    });
  });

  it('包含 7 个法术与 4 类建筑及主城/城镇升级参数', () => {
    expect(SPELLS.length).toBe(7);
    expect(getFactionSpells('shu').map((s) => s.id)).toEqual([
      'reinforce',
      'inspire',
      'thunder',
      'heal',
      'grace',
    ]);
    expect(getFactionSpells('wei').map((s) => s.id)).toContain('farm_order');
    expect(getFactionSpells('wu').map((s) => s.id)).toContain('fire_ships');
    expect(SPELL_MAP.thunder).toMatchObject({ cost: 40, cooldown: 35, radius: 120 });

    expect(BUILDINGS.length).toBe(4);
    expect(BUILDING_MAP.market).toMatchObject({ costGold: 60, buildSeconds: 5, hp: 300, armor: 10 });
    expect(BUILDING_MAP.farm).toMatchObject({ costGold: 50, buildSeconds: 5 });
    expect(BUILDING_MAP.altar).toMatchObject({ costGold: 70, buildSeconds: 5 });
    expect(BUILDING_MAP.tower).toMatchObject({ costGold: 50, buildSeconds: 6, hp: 350, armor: 10 });
    expect(CAPITAL_LEVELS[3].hp).toBe(6000);
    expect(TOWN_LEVELS[3].hp).toBe(1600);
    expect(TOWER_STATS).toMatchObject({ atk: 16, attackSpeed: 1.0, range: 145 });
  });

  it('包含 15 个随机事件且权重与持续时间非负', () => {
    expect(EVENTS.length).toBe(15);
    expect(Object.keys(EVENT_MAP)).toHaveLength(15);
    expect(EVENT_MAP.locust).toMatchObject({ weight: 8, duration: 30 });
    expect(EVENT_MAP.divine_weapon).toMatchObject({ weight: 3 });
  });

  it('包含 7 套渐进复杂复合大地图模板，方向多样、路线四通八达且连通间距全部有效', () => {
    expect(MAP_TEMPLATES.length).toBe(7);
    // 随关卡模板复杂度递进（A 较简洁，E/F/G 四通八达路线显著增多）
    expect(MAP_TEMPLATE_MAP.A.edges.length).toBeLessThan(MAP_TEMPLATE_MAP.C.edges.length);
    expect(MAP_TEMPLATE_MAP.C.edges.length).toBeLessThan(MAP_TEMPLATE_MAP.E.edges.length);
    expect(MAP_TEMPLATE_MAP.G.edges.length).toBeGreaterThanOrEqual(18);

    // 验证多方向推进（非单一左->右）：C 由南向北、D 由东向西、F 由北向南
    const capOf = (id: string, nid: string) =>
      MAP_TEMPLATE_MAP[id].nodes.find((n) => n.id === nid)!;
    expect(capOf('C', 'cap_a').y).toBeGreaterThan(capOf('C', 'cap_b').y + 500);
    expect(capOf('D', 'cap_a').x).toBeGreaterThan(capOf('D', 'cap_b').x + 1200);
    expect(capOf('F', 'cap_a').y).toBeLessThan(capOf('F', 'cap_b').y - 500);

    for (const tpl of MAP_TEMPLATES) {
      expect(tpl.worldWidth).toBeGreaterThanOrEqual(1900);
      expect(tpl.worldHeight).toBeGreaterThanOrEqual(720);
      expect(tpl.zones.length).toBeGreaterThanOrEqual(4);
      expect(tpl.clearings && tpl.clearings.length).toBeGreaterThanOrEqual(3);
      expect(tpl.treasures && tpl.treasures.length).toBeGreaterThanOrEqual(3);

      const nodeIds = new Set(tpl.nodes.map((n) => n.id));
      for (const [a, b] of tpl.edges) {
        expect(nodeIds.has(a)).toBe(true);
        expect(nodeIds.has(b)).toBe(true);
      }
      // 校验主城与全部城镇连通且互不重叠
      const cities = tpl.nodes.filter((n) => n.type !== 'tower_slot');
      for (const c of cities) {
        if (c.id !== 'cap_a') {
          expect(findShortestPath(tpl, 'cap_a', c.id).length).toBeGreaterThanOrEqual(2);
        }
      }
      for (let i = 0; i < cities.length; i++) {
        for (let j = i + 1; j < cities.length; j++) {
          const dist = Math.hypot(cities[i].x - cities[j].x, cities[i].y - cities[j].y);
          expect(dist, `${tpl.id}: ${cities[i].id} too close to ${cities[j].id}`).toBeGreaterThanOrEqual(190);
        }
      }
      for (const n of tpl.nodes) {
        if (n.type === 'tower_slot') {
          expect(n.near && nodeIds.has(n.near)).toBe(true);
        }
      }
    }
  });

  it('包含 16 个关卡且所有引用（模板、敌方兵种、解锁武将/兵种、剧情）均完整无悬空', () => {
    expect(LEVELS.length).toBe(16);
    expect(LEVEL_MAP.true_1).toMatchObject({
      template: 'G',
      theme: 'ruins',
      enemyFaction: 'huang',
      enemyCapitalLevel: 3,
      difficulty: 1.3,
      parTime: 560,
      enemyBoss: 'zhang_jiao',
    });

    let threeWayCount = 0;
    for (const lv of LEVELS) {
      expect(MAP_TEMPLATE_MAP[lv.template]).toBeDefined();
      expect(lv.enemyFaction).not.toBe('warlord');
      if (lv.campaign !== 'true') {
        expect(lv.enemyFaction).not.toBe(lv.campaign);
      }
      expect(lv.enemyRoster.length).toBeGreaterThan(0);
      for (const uid of lv.enemyRoster) {
        expect(UNIT_MAP[uid], `${lv.id} missing unit ${uid}`).toBeDefined();
      }
      if (lv.enemyHeroes) {
        for (const hid of lv.enemyHeroes) {
          expect(HERO_MAP[hid], `${lv.id} missing enemy hero ${hid}`).toBeDefined();
        }
      }
      if (lv.threeWay) {
        threeWayCount++;
        expect(lv.enemyFaction2, `${lv.id} missing enemyFaction2`).toBeDefined();
        expect(lv.enemyFaction2).not.toBe(lv.enemyFaction);
        if (lv.campaign !== 'true') {
          expect(lv.enemyFaction2).not.toBe(lv.campaign);
        }
        expect(lv.enemyRoster2 && lv.enemyRoster2.length).toBeGreaterThan(0);
        for (const uid of lv.enemyRoster2 ?? []) {
          expect(UNIT_MAP[uid], `${lv.id} missing enemy2 unit ${uid}`).toBeDefined();
        }
        for (const hid of lv.enemyHeroes2 ?? []) {
          expect(HERO_MAP[hid], `${lv.id} missing enemy2 hero ${hid}`).toBeDefined();
        }
        const tpl = MAP_TEMPLATE_MAP[lv.template];
        expect(
          tpl.nodes.some((n) => n.id === 'cap_c' && n.owner === 'enemy2'),
          `${lv.id} template ${lv.template} missing cap_c`,
        ).toBe(true);
      }
      if (lv.unlockHero) {
        expect(HERO_MAP[lv.unlockHero], `${lv.id} missing hero ${lv.unlockHero}`).toBeDefined();
      }
      if (lv.unlockUnits) {
        for (const uid of lv.unlockUnits) {
          expect(UNIT_MAP[uid], `${lv.id} missing unlock unit ${uid}`).toBeDefined();
        }
      }
      const story = LEVEL_STORIES[lv.id];
      expect(story, `missing story for ${lv.id}`).toBeDefined();
      expect(story.intro.length).toBeGreaterThan(0);
      expect(story.opening.length).toBeGreaterThan(0);
      expect(story.mid.length).toBeGreaterThan(0);
      expect(story.win.length).toBeGreaterThan(0);
      expect(story.lose.length).toBeGreaterThan(0);
    }
    expect(threeWayCount).toBeGreaterThanOrEqual(10);

    expect(CAMPAIGN_STORIES.shu.ending.length).toBeGreaterThan(0);
    expect(CAMPAIGN_STORIES.wei.ending.length).toBeGreaterThan(0);
    expect(CAMPAIGN_STORIES.wu.ending.length).toBeGreaterThan(0);
    expect(TRUE_ENDING_UNLOCK_TEXT.length).toBeGreaterThan(0);
    expect(TRUE_ENDING_TEXT.length).toBeGreaterThan(0);
  });
});
