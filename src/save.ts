import type { LevelDef, SaveData } from './types';

export const SAVE_KEY = 'sanguo_cbzb_save_v1';

export function createDefaultSave(): SaveData {
  return {
    version: 1,
    stars: {},
    unlockedUnits: {
      shu: ['shu_shield', 'shu_spear', 'shu_bow'],
      wei: ['wei_shield', 'wei_spear', 'wei_bow'],
      wu: ['wu_shield', 'wu_spear', 'wu_bow'],
    },
    unlockedHeroes: {
      shu: [],
      wei: [],
      wu: [],
    },
    trueEndingUnlocked: false,
    decrees: {},
    settings: {
      speed: 1,
      muted: false,
    },
  };
}

function resolveStorage(storage?: Storage): Storage | null {
  if (storage) return storage;
  if (typeof globalThis !== 'undefined' && 'localStorage' in globalThis) {
    try {
      return globalThis.localStorage;
    } catch {
      return null;
    }
  }
  return null;
}

export function loadSave(storage?: Storage): SaveData {
  const store = resolveStorage(storage);
  const fallback = createDefaultSave();
  if (!store) return fallback;

  try {
    const raw = store.getItem(SAVE_KEY);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw) as Partial<SaveData> | null;
    if (!parsed || typeof parsed !== 'object' || parsed.version !== 1) {
      return fallback;
    }

    const stars: Record<string, number> = {};
    if (parsed.stars && typeof parsed.stars === 'object') {
      for (const [k, v] of Object.entries(parsed.stars)) {
        if (typeof v === 'number' && Number.isFinite(v)) {
          stars[k] = Math.max(0, Math.min(3, Math.floor(v)));
        }
      }
    }

    const mergeList = (defaults: string[], saved?: unknown): string[] => {
      const set = new Set<string>(defaults);
      if (Array.isArray(saved)) {
        for (const item of saved) {
          if (typeof item === 'string') set.add(item);
        }
      }
      return Array.from(set);
    };

    const rawUnits =
      parsed.unlockedUnits && typeof parsed.unlockedUnits === 'object'
        ? parsed.unlockedUnits
        : {};
    const rawHeroes =
      parsed.unlockedHeroes && typeof parsed.unlockedHeroes === 'object'
        ? parsed.unlockedHeroes
        : {};

    const speedCandidate = parsed.settings?.speed;
    const speed: 1 | 2 | 3 =
      speedCandidate === 2 || speedCandidate === 3 ? speedCandidate : 1;

    const decrees: Record<string, number> = {};
    if (parsed.decrees && typeof parsed.decrees === 'object') {
      for (const [k, v] of Object.entries(parsed.decrees)) {
        if (typeof v === 'number' && Number.isFinite(v) && v > 0) {
          decrees[k] = Math.min(3, Math.floor(v));
        }
      }
    }

    return {
      version: 1,
      stars,
      unlockedUnits: {
        shu: mergeList(fallback.unlockedUnits.shu, rawUnits.shu),
        wei: mergeList(fallback.unlockedUnits.wei, rawUnits.wei),
        wu: mergeList(fallback.unlockedUnits.wu, rawUnits.wu),
      },
      unlockedHeroes: {
        shu: mergeList([], rawHeroes.shu),
        wei: mergeList([], rawHeroes.wei),
        wu: mergeList([], rawHeroes.wu),
      },
      trueEndingUnlocked: Boolean(parsed.trueEndingUnlocked),
      decrees,
      settings: {
        speed,
        muted: Boolean(parsed.settings?.muted),
        ...(parsed.settings?.devMode ? { devMode: true } : {}),
      },
    };
  } catch {
    return fallback;
  }
}

export function writeSave(data: SaveData, storage?: Storage): void {
  const store = resolveStorage(storage);
  if (!store) return;
  try {
    store.setItem(SAVE_KEY, JSON.stringify(data));
  } catch {
    // 忽略浏览器隐私模式配额错误
  }
}

export function cloneSave(data: SaveData): SaveData {
  return {
    version: 1,
    stars: { ...data.stars },
    unlockedUnits: {
      shu: [...(data.unlockedUnits.shu ?? ['shu_shield', 'shu_spear', 'shu_bow'])],
      wei: [...(data.unlockedUnits.wei ?? ['wei_shield', 'wei_spear', 'wei_bow'])],
      wu: [...(data.unlockedUnits.wu ?? ['wu_shield', 'wu_spear', 'wu_bow'])],
    },
    unlockedHeroes: {
      shu: [...(data.unlockedHeroes.shu ?? [])],
      wei: [...(data.unlockedHeroes.wei ?? [])],
      wu: [...(data.unlockedHeroes.wu ?? [])],
    },
    trueEndingUnlocked: data.trueEndingUnlocked,
    decrees: { ...(data.decrees ?? {}) },
    settings: { ...data.settings },
  };
}

export function recordLevelVictory(
  save: SaveData,
  level: LevelDef,
  starsEarned: number,
  allLevels: LevelDef[],
): SaveData {
  const next = cloneSave(save);
  const clamped = Math.max(1, Math.min(3, Math.floor(starsEarned)));
  next.stars[level.id] = Math.max(next.stars[level.id] ?? 0, clamped);

  if (level.campaign !== 'true') {
    if (level.unlockHero) {
      const list = next.unlockedHeroes[level.campaign] ?? [];
      if (!list.includes(level.unlockHero)) {
        list.push(level.unlockHero);
      }
      next.unlockedHeroes[level.campaign] = list;
    }
    if (level.unlockUnits) {
      const list = next.unlockedUnits[level.campaign] ?? [];
      for (const uid of level.unlockUnits) {
        if (!list.includes(uid)) list.push(uid);
      }
      next.unlockedUnits[level.campaign] = list;
    }
  }

  const normalLevels = allLevels.filter((l) => l.campaign !== 'true');
  if (
    normalLevels.length >= 15 &&
    normalLevels.every((l) => (next.stars[l.id] ?? 0) >= 1)
  ) {
    next.trueEndingUnlocked = true;
  }

  return next;
}

export function isLevelUnlocked(
  save: SaveData,
  level: LevelDef,
  allLevels: LevelDef[],
): boolean {
  if (save.settings?.devMode) {
    return true;
  }
  if (level.campaign === 'true') {
    return save.trueEndingUnlocked;
  }
  if (level.index <= 1) {
    return true;
  }
  const prev = allLevels.find(
    (l) => l.campaign === level.campaign && l.index === level.index - 1,
  );
  if (!prev) return true;
  return (save.stars[prev.id] ?? 0) >= 1;
}
