import { describe, it, expect } from 'vitest';
import {
  SAVE_KEY,
  createDefaultSave,
  loadSave,
  writeSave,
  recordLevelVictory,
  isLevelUnlocked,
} from '../src/save';
import type { LevelDef } from '../src/types';

function createMemoryStorage(): Storage {
  const store = new Map<string, string>();
  return {
    get length() {
      return store.size;
    },
    clear() {
      store.clear();
    },
    getItem(key: string) {
      return store.has(key) ? store.get(key)! : null;
    },
    key(index: number) {
      return Array.from(store.keys())[index] ?? null;
    },
    removeItem(key: string) {
      store.delete(key);
    },
    setItem(key: string, value: string) {
      store.set(key, value);
    },
  };
}

function makeSampleLevels(): LevelDef[] {
  const campaigns: Array<'shu' | 'wei' | 'wu'> = ['shu', 'wei', 'wu'];
  const list: LevelDef[] = [];
  for (const c of campaigns) {
    for (let i = 1; i <= 5; i++) {
      list.push({
        id: `${c}_${i}`,
        campaign: c,
        index: i,
        name: `${c}-${i}`,
        template: 'A',
        theme: 'plains',
        enemyFaction: c,
        enemyRoster: ['militia'],
        difficulty: 1,
        firstWave: 60,
        waveInterval: 30,
        waveSize: 5,
        startGold: 200,
        startFood: 120,
        startStrategy: 20,
        enemyCapitalLevel: 1,
        parTime: 180,
        unlockHero: i === 1 ? `${c}_hero1` : undefined,
        unlockUnits: i === 2 ? [`${c}_cav`] : undefined,
      });
    }
  }
  list.push({
    id: 'true_1',
    campaign: 'true',
    index: 1,
    name: '黄天余烬',
    template: 'C',
    theme: 'ruins',
    enemyFaction: 'huang',
    enemyRoster: ['ht_guard'],
    difficulty: 1.3,
    firstWave: 40,
    waveInterval: 20,
    waveSize: 8,
    startGold: 200,
    startFood: 120,
    startStrategy: 20,
    enemyCapitalLevel: 3,
    parTime: 420,
    enemyBoss: 'zhang_jiao',
  });
  return list;
}

describe('SaveData 存档与解锁系统', () => {
  it('创建默认存档时应初始化三势力基础兵种与设置', () => {
    const def = createDefaultSave();
    expect(def.version).toBe(1);
    expect(def.unlockedUnits.shu).toEqual(['shu_shield', 'shu_spear', 'shu_bow']);
    expect(def.unlockedUnits.wei).toEqual(['wei_shield', 'wei_spear', 'wei_bow']);
    expect(def.unlockedUnits.wu).toEqual(['wu_shield', 'wu_spear', 'wu_bow']);
    expect(def.unlockedHeroes).toEqual({ shu: [], wei: [], wu: [] });
    expect(def.trueEndingUnlocked).toBe(false);
    expect(def.settings).toEqual({ speed: 1, muted: false });
  });

  it('损坏 JSON 或版本号不匹配时应安全丢弃并回退默认存档', () => {
    const storage = createMemoryStorage();
    storage.setItem(SAVE_KEY, '{invalid-json');
    expect(loadSave(storage)).toEqual(createDefaultSave());

    storage.setItem(SAVE_KEY, JSON.stringify({ version: 2, stars: { shu_1: 3 } }));
    expect(loadSave(storage)).toEqual(createDefaultSave());
  });

  it('写入并读取存档应保持数据一致', () => {
    const storage = createMemoryStorage();
    const save = createDefaultSave();
    save.stars['shu_1'] = 2;
    save.settings.speed = 3;
    save.settings.muted = true;
    writeSave(save, storage);

    const loaded = loadSave(storage);
    expect(loaded.stars['shu_1']).toBe(2);
    expect(loaded.settings).toEqual({ speed: 3, muted: true });
  });

  it('关卡结算应取最高星级、解锁武将与兵种，并在 15 关全通后解锁终章', () => {
    const levels = makeSampleLevels();
    let save = createDefaultSave();

    const shu1 = levels.find((l) => l.id === 'shu_1')!;
    const shu2 = levels.find((l) => l.id === 'shu_2')!;
    const true1 = levels.find((l) => l.id === 'true_1')!;

    expect(isLevelUnlocked(save, shu1, levels)).toBe(true);
    expect(isLevelUnlocked(save, shu2, levels)).toBe(false);
    expect(isLevelUnlocked(save, true1, levels)).toBe(false);

    save = recordLevelVictory(save, shu1, 3, levels);
    expect(save.stars['shu_1']).toBe(3);
    expect(save.unlockedHeroes.shu).toContain('shu_hero1');
    expect(isLevelUnlocked(save, shu2, levels)).toBe(true);

    // 较低星级不覆盖更高星级
    save = recordLevelVictory(save, shu1, 1, levels);
    expect(save.stars['shu_1']).toBe(3);

    // 解锁全部 15 个普通关卡
    for (const lv of levels.filter((l) => l.campaign !== 'true')) {
      save = recordLevelVictory(save, lv, 2, levels);
    }
    expect(save.unlockedUnits.shu).toContain('shu_cav');
    expect(save.trueEndingUnlocked).toBe(true);
    expect(isLevelUnlocked(save, true1, levels)).toBe(true);
  });

  it('开启开发者模式（devMode）可无损自由解锁全 16 关与终章，关闭后立即恢复真实存档锁定状态', () => {
    const levels = makeSampleLevels();
    const storage = createMemoryStorage();
    const save = createDefaultSave();

    const shu5 = levels.find((l) => l.id === 'shu_5')!;
    const true1 = levels.find((l) => l.id === 'true_1')!;
    expect(isLevelUnlocked(save, shu5, levels)).toBe(false);
    expect(isLevelUnlocked(save, true1, levels)).toBe(false);

    // 开启开发者模式：无需前置通关即可任选第 5 关与终章，且可持久化保存
    save.settings.devMode = true;
    writeSave(save, storage);
    const loadedDev = loadSave(storage);
    expect(loadedDev.settings.devMode).toBe(true);
    expect(isLevelUnlocked(loadedDev, shu5, levels)).toBe(true);
    expect(isLevelUnlocked(loadedDev, true1, levels)).toBe(true);

    // 关闭开发者模式：不污染原存档 stars，立即恢复真实进度锁定
    delete loadedDev.settings.devMode;
    writeSave(loadedDev, storage);
    const restored = loadSave(storage);
    expect(restored.settings.devMode).toBeUndefined();
    expect(isLevelUnlocked(restored, shu5, levels)).toBe(false);
    expect(isLevelUnlocked(restored, true1, levels)).toBe(false);
  });
});
