import { assets, getAssetUrl, type SpriteCategory } from '../game/AssetManager';
import type { Game } from '../game/Game';

export interface PortraitRef {
  cat: SpriteCategory;
  key: string;
}

const SPEAKER_PORTRAITS: Record<string, PortraitRef> = {
  关羽: { cat: 'heroes', key: 'guan_yu' },
  张飞: { cat: 'heroes', key: 'zhang_fei' },
  诸葛亮: { cat: 'heroes', key: 'zhuge_liang' },
  刘备: { cat: 'units', key: 'shu_unique' },
  曹操: { cat: 'heroes', key: 'cao_cao' },
  张辽: { cat: 'heroes', key: 'zhang_liao' },
  郭嘉: { cat: 'heroes', key: 'guo_jia' },
  夏侯惇: { cat: 'units', key: 'wei_cav' },
  孙策: { cat: 'heroes', key: 'sun_ce' },
  周瑜: { cat: 'heroes', key: 'zhou_yu' },
  甘宁: { cat: 'heroes', key: 'gan_ning' },
  孙权: { cat: 'units', key: 'wu_unique' },
  张角: { cat: 'heroes', key: 'zhang_jiao' },
};

export function resolveSpeakerPortrait(
  speaker: string,
  isIntro: boolean,
  campaign: 'shu' | 'wei' | 'wu' | 'true' = 'shu',
): PortraitRef | null {
  if (isIntro) {
    return {
      cat: 'buildings',
      key:
        campaign === 'true'
          ? 'citadel_huang'
          : campaign === 'wei'
            ? 'citadel_wei'
            : campaign === 'wu'
              ? 'citadel_wu'
              : 'citadel_shu',
    };
  }
  const baseName = speaker.replace(/（.*?）|\(.*?\)/g, '').trim();
  return SPEAKER_PORTRAITS[baseName] ?? null;
}

export class DialogueView {
  private lastHtml = '';

  constructor(
    private root: HTMLElement,
    private game: Game,
  ) {
    this.root.addEventListener('click', () => {
      if (this.game.screen === 'dialogue') {
        this.game.advanceDialogue();
      }
    });
  }

  private resolvePortrait(speaker: string, isIntro: boolean): PortraitRef | null {
    return resolveSpeakerPortrait(speaker, isIntro, this.game.level.campaign);
  }

  public render(): void {
    if (this.game.screen !== 'dialogue' || !this.game.dialogue) {
      if (this.lastHtml !== '') {
        this.lastHtml = '';
        this.root.innerHTML = '';
        this.root.style.display = 'none';
      }
      return;
    }

    this.root.style.display = 'flex';
    const d = this.game.dialogue;
    let speaker = '旁白';
    let body = '';

    if (d.intro) {
      speaker = `${this.game.level.name} · 战前旁白`;
      body = d.intro;
    } else {
      const raw = d.lines[d.index] ?? '';
      const sep = raw.indexOf('：');
      if (sep !== -1) {
        speaker = raw.slice(0, sep);
        body = raw.slice(sep + 1);
      } else {
        speaker = d.mode === 'mid' ? '战报' : '对话';
        body = raw;
      }
    }

    const portraitRef = this.resolvePortrait(speaker, Boolean(d.intro));
    const preloadedImg = portraitRef
      ? assets.get(portraitRef.cat, portraitRef.key)
      : null;
    const portraitStateTag = preloadedImg ? 'canvas-ready' : 'img-fallback';
    const portraitHtml = portraitRef
      ? `<div class="dialogue-portrait" data-state="${portraitStateTag}">
          ${
            preloadedImg
              ? `<canvas class="dialogue-portrait-canvas" width="220" height="220"></canvas>`
              : `<img decoding="sync" loading="eager" src="${getAssetUrl(portraitRef.cat, portraitRef.key)}" alt="${speaker}" />`
          }
        </div>`
      : '';

    const html = `
      <div class="dialogue-scroll-wrap">
        <div class="scroll-roller left"></div>
        <div class="dialogue-box">
          ${portraitHtml}
          <div class="dialogue-content">
            <div class="dialogue-speaker">${speaker}</div>
            <div class="dialogue-text">${body}</div>
            <div class="dialogue-hint">点击任意处或按空格键继续 ▶</div>
          </div>
        </div>
        <div class="scroll-roller right"></div>
      </div>
    `;

    if (html !== this.lastHtml) {
      this.lastHtml = html;
      this.root.innerHTML = html;
      if (preloadedImg) {
        const cvs = this.root.querySelector<HTMLCanvasElement>(
          '.dialogue-portrait-canvas',
        );
        const cctx = cvs?.getContext('2d');
        if (cvs && cctx) {
          cctx.clearRect(0, 0, cvs.width, cvs.height);
          const iw = preloadedImg.naturalWidth || preloadedImg.width || 1;
          const ih = preloadedImg.naturalHeight || preloadedImg.height || 1;
          const scale = Math.min((cvs.width - 12) / iw, (cvs.height - 12) / ih);
          const dw = iw * scale;
          const dh = ih * scale;
          cctx.drawImage(
            preloadedImg,
            (cvs.width - dw) * 0.5,
            (cvs.height - dh) * 0.5,
            dw,
            dh,
          );
        }
      }
    }
  }
}
