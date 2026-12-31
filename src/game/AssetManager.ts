// 高清手绘精灵资源加载、受击白闪与自动骨骼分段（上下身/左右脚/马腿/车轮）缓存管理器

export type SpriteCategory = 'heroes' | 'units' | 'buildings' | 'rigs';
export type RigKind = 'humanoid' | 'cavalry' | 'siege';

export interface SpriteRig {
  kind: RigKind;
  width: number;
  height: number;
  /** 像素坐标系下的腰/胯切分高度（占 height 比例） */
  legSplitRatio: number;
  /** 像素坐标系下的左右脚/前后蹄中线位置（占 width 比例） */
  footMidRatio: number;
  upper: HTMLCanvasElement;
  leftLimb: HTMLCanvasElement;
  rightLimb: HTMLCanvasElement;
  upperFlash: HTMLCanvasElement;
  leftLimbFlash: HTMLCanvasElement;
  rightLimbFlash: HTMLCanvasElement;
}

const HERO_KEYS = [
  'guan_yu',
  'zhang_fei',
  'zhuge_liang',
  'cao_cao',
  'zhang_liao',
  'guo_jia',
  'sun_ce',
  'zhou_yu',
  'gan_ning',
  'zhang_jiao',
] as const;

const UNIT_KEYS = [
  'shu_shield',
  'shu_spear',
  'shu_bow',
  'shu_cav',
  'shu_mage',
  'shu_siege',
  'shu_unique',
  'wei_shield',
  'wei_spear',
  'wei_bow',
  'wei_cav',
  'wei_mage',
  'wei_siege',
  'wei_unique',
  'wu_shield',
  'wu_spear',
  'wu_bow',
  'wu_cav',
  'wu_mage',
  'wu_siege',
  'wu_unique',
  'militia',
  'ht_guard',
  'ht_archer',
  'ht_mage',
  'ht_siege',
] as const;

const BUILDING_KEYS = [
  'city_lv1',
  'city_lv2',
  'city_lv3',
  'city_ruins',
  'tower_watch',
  'tower_wood_arrow',
  'tower_ballista',
  'tower_catapult',
  'slot_market',
  'slot_farm',
  'slot_altar',
  'citadel_shu',
  'citadel_wei',
  'citadel_wu',
  'citadel_huang',
] as const;

const RIG_ATLAS_KEYS = [
  'atlas_heroes',
  'atlas_soldiers',
  'atlas_mounts_siege',
  'atlas_weapons',
] as const;

export function getAssetUrl(category: SpriteCategory, key: string): string {
  return `./assets/${category}/${key}.png`;
}

function makeFlashCopy(src: HTMLCanvasElement): HTMLCanvasElement {
  const off = document.createElement('canvas');
  off.width = src.width;
  off.height = src.height;
  const c = off.getContext('2d');
  if (c) {
    c.drawImage(src, 0, 0);
    c.globalCompositeOperation = 'source-in';
    c.fillStyle = '#fff9e6';
    c.fillRect(0, 0, off.width, off.height);
  }
  return off;
}

function createSlicedPart(
  img: HTMLImageElement,
  w: number,
  h: number,
  clipFn: (x: number, y: number) => number,
): HTMLCanvasElement {
  const off = document.createElement('canvas');
  off.width = w;
  off.height = h;
  const c = off.getContext('2d');
  if (!c) return off;
  c.drawImage(img, 0, 0, w, h);
  const id = c.getImageData(0, 0, w, h);
  const d = id.data;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const idx = (y * w + x) * 4 + 3;
      const a = d[idx];
      if (a === 0) continue;
      const mult = clipFn(x, y);
      if (mult <= 0) {
        d[idx] = 0;
      } else if (mult < 1) {
        d[idx] = Math.round(a * mult);
      }
    }
  }
  c.putImageData(id, 0, 0);
  return off;
}

export class AssetManager {
  private images = new Map<string, HTMLImageElement>();
  private loaded = new Set<string>();
  private flashCache = new Map<string, HTMLCanvasElement>();
  private rigCache = new Map<string, SpriteRig>();
  private started = false;

  public preloadAll(onProgress?: () => void): void {
    if (this.started || typeof Image === 'undefined') return;
    this.started = true;

    const loadBatch = (cat: SpriteCategory, keys: readonly string[]) => {
      for (const key of keys) {
        const fullKey = `${cat}/${key}`;
        const img = new Image();
        img.decoding = 'async';
        img.onload = () => {
          this.loaded.add(fullKey);
          img.decode?.().catch(() => {});
          onProgress?.();
        };
        img.src = getAssetUrl(cat, key);
        this.images.set(fullKey, img);
      }
    };

    loadBatch('rigs', RIG_ATLAS_KEYS);
    loadBatch('heroes', HERO_KEYS);
    loadBatch('units', UNIT_KEYS);
    loadBatch('buildings', BUILDING_KEYS);
  }

  public areRigAtlasesReady(): boolean {
    return RIG_ATLAS_KEYS.every((k) => this.loaded.has(`rigs/${k}`));
  }

  public get(category: SpriteCategory, key: string): HTMLImageElement | null {
    const fullKey = `${category}/${key}`;
    if (!this.loaded.has(fullKey)) return null;
    return this.images.get(fullKey) ?? null;
  }

  public getFlashSilhouette(
    category: SpriteCategory,
    key: string,
  ): HTMLCanvasElement | null {
    const fullKey = `${category}/${key}`;
    const existing = this.flashCache.get(fullKey);
    if (existing) return existing;

    const img = this.get(category, key);
    if (!img || typeof document === 'undefined') return null;

    const off = document.createElement('canvas');
    off.width = img.naturalWidth || img.width;
    off.height = img.naturalHeight || img.height;
    const c = off.getContext('2d');
    if (!c) return null;

    c.drawImage(img, 0, 0);
    c.globalCompositeOperation = 'source-in';
    c.fillStyle = '#fff9e6';
    c.fillRect(0, 0, off.width, off.height);
    this.flashCache.set(fullKey, off);
    return off;
  }

  /**
   * 为武将/兵种自动生成分段骨骼离屏缓存（上身 + 左腿/前蹄 + 右腿/后蹄 + 配套受击白闪），
   * 自动探测脚间透明低谷作为左右脚分界线，不裁断鞋靴、马腹或盾牌。
   */
  public getRig(
    category: SpriteCategory,
    key: string,
    kind: RigKind,
  ): SpriteRig | null {
    const cacheKey = `${category}/${key}:${kind}`;
    const existing = this.rigCache.get(cacheKey);
    if (existing) return existing;

    const img = this.get(category, key);
    if (!img || typeof document === 'undefined') return null;

    const w = img.naturalWidth || img.width;
    const h = img.naturalHeight || img.height;
    if (w < 8 || h < 8) return null;

    // 探测底部脚/蹄水平透明度分布以寻找双脚自然缝隙
    const probe = document.createElement('canvas');
    probe.width = w;
    probe.height = h;
    const pctx = probe.getContext('2d');
    if (!pctx) return null;
    pctx.drawImage(img, 0, 0, w, h);
    const data = pctx.getImageData(0, 0, w, h).data;

    const legSplitRatio =
      kind === 'cavalry' ? 0.69 : kind === 'siege' ? 0.72 : 0.77;
    const scanY0 = Math.floor(h * (kind === 'cavalry' ? 0.74 : 0.83));
    const scanX0 = Math.floor(w * (kind === 'cavalry' ? 0.14 : 0.2));
    const scanX1 = Math.ceil(w * (kind === 'cavalry' ? 0.88 : 0.88));

    const colAlpha = new Float32Array(w);
    let sumA = 0;
    let sumXA = 0;
    for (let x = scanX0; x < scanX1; x++) {
      let col = 0;
      for (let y = scanY0; y < h; y++) {
        col += data[(y * w + x) * 4 + 3];
      }
      colAlpha[x] = col;
      sumA += col;
      sumXA += x * col;
    }

    let splitX = Math.round(sumA > 0 ? sumXA / sumA : w * 0.52);
    if (kind !== 'siege' && sumA > 0) {
      // 在重心附近寻找两脚/前后蹄之间的最小不透明度低谷
      const searchMin = Math.max(
        scanX0 + 4,
        Math.round(splitX - w * (kind === 'cavalry' ? 0.18 : 0.13)),
      );
      const searchMax = Math.min(
        scanX1 - 4,
        Math.round(splitX + w * (kind === 'cavalry' ? 0.18 : 0.13)),
      );
      let bestX = splitX;
      let bestScore = Infinity;
      for (let x = searchMin; x <= searchMax; x++) {
        // 3px 滑动均值抗单像素噪点，微弱倾向靠近几何重心
        const smooth = (colAlpha[x - 1] + colAlpha[x] + colAlpha[x + 1]) / 3;
        const centerBias = Math.abs(x - splitX) * 6;
        const score = smooth + centerBias;
        if (score < bestScore) {
          bestScore = score;
          bestX = x;
        }
      }
      splitX = bestX;
    } else if (kind === 'siege') {
      splitX = Math.round(w * 0.5);
    }

    const splitY = h * legSplitRatio;
    const overlap = Math.max(3, h * 0.045);
    const fadeH = Math.max(3, h * 0.04);

    // 上半身（下摆柔和羽化覆盖大腿顶部，摆动无接缝裂口）
    const upper = createSlicedPart(img, w, h, (_x, y) => {
      if (y <= splitY) return 1;
      if (y >= splitY + overlap) return 0;
      return 1 - (y - splitY) / overlap;
    });

    // 左脚 / 前马腿 / 前轮组
    const limbTop = splitY - fadeH * 0.6;
    const leftLimb = createSlicedPart(img, w, h, (x, y) => {
      if (y < limbTop || x > splitX + 1) return 0;
      let m = y < limbTop + fadeH ? (y - limbTop) / fadeH : 1;
      if (x >= splitX - 1) m *= 1 - (x - (splitX - 1)) / 2;
      return Math.max(0, Math.min(1, m));
    });

    // 右脚 / 后马腿 / 后轮组
    const rightLimb = createSlicedPart(img, w, h, (x, y) => {
      if (y < limbTop || x < splitX - 1) return 0;
      let m = y < limbTop + fadeH ? (y - limbTop) / fadeH : 1;
      if (x <= splitX + 1) m *= (x - (splitX - 1)) / 2;
      return Math.max(0, Math.min(1, m));
    });

    const rig: SpriteRig = {
      kind,
      width: w,
      height: h,
      legSplitRatio,
      footMidRatio: splitX / w,
      upper,
      leftLimb,
      rightLimb,
      upperFlash: makeFlashCopy(upper),
      leftLimbFlash: makeFlashCopy(leftLimb),
      rightLimbFlash: makeFlashCopy(rightLimb),
    };
    this.rigCache.set(cacheKey, rig);
    return rig;
  }
}

export const assets = new AssetManager();
