import type { LevelDef, PlayableFactionId } from '../types';
import { FACTIONS } from '../data/factions';
import {
  DECREES,
  canUpgradeDecree,
  getAvailableDecreePoints,
  getSpentDecreePoints,
  getTotalDecreePoints,
} from '../data/decrees';
import { HEROES, HERO_MAP } from '../data/heroes';
import { LEVELS, LEVEL_MAP } from '../data/levels';
import { MAP_TEMPLATE_MAP } from '../data/maps';
import { UNIT_MAP } from '../data/units';
import {
  SHARED_FRONTIERS,
  WORLD_MAP_HEIGHT,
  WORLD_MAP_WIDTH,
  WORLD_PROVINCES,
  WORLD_PROVINCE_MAP,
  computeBorderExitGeometry,
  computeNeighborSupplyBonus,
  getBorderExitsForLevel,
} from '../data/worldMap';
import { sampleEdgeCurve } from '../game/RoadGeometry';
import {
  CAMPAIGN_STORIES,
  LEVEL_STORIES,
  TRUE_ENDING_UNLOCK_TEXT,
  WORLD_INTRO,
} from '../data/story';
import { getAssetUrl } from '../game/AssetManager';
import { createDefaultSave, isLevelUnlocked } from '../save';
import type { Game } from '../game/Game';

const CAMPAIGN_LEADER_KEYS: Record<
  'shu' | 'wei' | 'wu' | 'true',
  { cat: 'heroes' | 'buildings'; key: string; numeral: string; subTitle: string }
> = {
  shu: { cat: 'heroes', key: 'zhuge_liang', numeral: '壹', subTitle: '匡扶汉室 · 仁德王师' },
  wei: { cat: 'heroes', key: 'cao_cao', numeral: '贰', subTitle: '挟天子令 · 枭雄霸业' },
  wu: { cat: 'heroes', key: 'zhou_yu', numeral: '叁', subTitle: '火烧赤壁 · 孙刘同盟' },
  true: { cat: 'buildings', key: 'citadel_huang', numeral: '终', subTitle: '三路合围 · 洛阳决战' },
};

export class MenusView {
  private lastHtml = '';
  private selectedLevelId = 'shu_1';
  private pickedHeroes: string[] = [];
  private truePrimaryFaction: PlayableFactionId = 'shu';
  private confirmReset = false;
  private showGuide = false;
  private showDecrees = false;
  private showAtlas = false;
  private atlasMode: 'scenic' | 'xray' = 'scenic';
  private atlasSelectedLevelId = 'shu_1';
  private atlasSelectedFrontierId: string | null = null;

  constructor(
    private root: HTMLElement,
    private game: Game,
    private onResetCamera: () => void,
  ) {
    this.root.addEventListener('click', (e) => {
      const btn = (e.target as HTMLElement).closest<HTMLElement>('[data-action]');
      if (!btn) return;
      const action = btn.dataset.action;

      switch (action) {
        case 'go-campaigns':
          this.confirmReset = false;
          this.showGuide = false;
          this.showDecrees = false;
          this.showAtlas = false;
          this.game.emitSound('click');
          this.game.setScreen('campaign_select');
          break;
        case 'go-menu':
          this.confirmReset = false;
          this.showGuide = false;
          this.showDecrees = false;
          this.showAtlas = false;
          this.game.emitSound('click');
          this.game.setScreen('menu');
          break;
        case 'open-atlas': {
          const focusId = btn.dataset.levelId || this.selectedLevelId || 'shu_1';
          const mode = btn.dataset.atlasMode as 'scenic' | 'xray' | undefined;
          this.showAtlas = true;
          this.showDecrees = false;
          this.showGuide = false;
          this.atlasSelectedLevelId = WORLD_PROVINCE_MAP[focusId] ? focusId : 'shu_1';
          this.atlasSelectedFrontierId = null;
          if (mode === 'scenic' || mode === 'xray') {
            this.atlasMode = mode;
          }
          this.game.emitSound('click');
          this.render();
          break;
        }
        case 'close-atlas':
          this.showAtlas = false;
          this.atlasSelectedFrontierId = null;
          this.game.emitSound('click');
          this.render();
          break;
        case 'set-atlas-mode': {
          const m = btn.dataset.mode as 'scenic' | 'xray';
          if (m === 'scenic' || m === 'xray') {
            this.atlasMode = m;
            if (m === 'scenic') this.atlasSelectedFrontierId = null;
            this.game.emitSound('click');
            this.render();
          }
          break;
        }
        case 'atlas-select-province': {
          const lid = btn.dataset.levelId;
          if (lid && WORLD_PROVINCE_MAP[lid]) {
            this.atlasSelectedLevelId = lid;
            this.atlasSelectedFrontierId = null;
            this.game.emitSound('click');
            this.render();
          }
          break;
        }
        case 'atlas-select-frontier': {
          const fid = btn.dataset.frontierId;
          if (fid) {
            this.atlasSelectedFrontierId = fid;
            this.game.emitSound('click');
            this.render();
          }
          break;
        }
        case 'atlas-go-level': {
          const lid = btn.dataset.levelId;
          const lv = lid ? LEVEL_MAP[lid] : undefined;
          if (!lv || !this.game.isLevelAvailable(lv.id)) return;
          this.showAtlas = false;
          this.atlasSelectedFrontierId = null;
          this.game.openCampaign(lv.campaign);
          this.syncCampaignSelection(lv.campaign);
          this.selectedLevelId = lv.id;
          this.render();
          break;
        }
        case 'open-guide':
          this.showGuide = true;
          this.showDecrees = false;
          this.game.emitSound('click');
          this.render();
          break;
        case 'close-guide':
          this.showGuide = false;
          this.game.emitSound('click');
          this.render();
          break;
        case 'open-decrees':
          this.showDecrees = true;
          this.showGuide = false;
          this.game.emitSound('click');
          this.render();
          break;
        case 'close-decrees':
          this.showDecrees = false;
          this.game.emitSound('click');
          this.render();
          break;
        case 'upgrade-decree': {
          const did = btn.dataset.decreeId!;
          if (this.game.upgradeDecree(did)) {
            this.render();
          }
          break;
        }
        case 'reset-decrees':
          this.game.resetDecrees();
          this.render();
          break;
        case 'ask-reset':
          this.confirmReset = true;
          this.render();
          break;
        case 'cancel-reset':
          this.confirmReset = false;
          this.render();
          break;
        case 'confirm-reset':
          this.game.save = createDefaultSave();
          this.game.persistSave();
          this.game.speed = 1;
          this.pickedHeroes = [];
          this.confirmReset = false;
          this.game.emitSound('click');
          this.render();
          break;
        case 'pick-campaign': {
          const camp = btn.dataset.campaign as 'shu' | 'wei' | 'wu' | 'true';
          if (
            camp === 'true' &&
            !this.game.save.trueEndingUnlocked &&
            !this.game.isDevMode
          ) {
            return;
          }
          this.game.openCampaign(camp);
          this.syncCampaignSelection(camp);
          this.render();
          break;
        }
        case 'toggle-dev-mode': {
          this.game.toggleDevMode();
          this.syncHeroPool(this.game.selectedCampaign);
          this.render();
          break;
        }
        case 'dev-jump-level': {
          const lid = btn.dataset.levelId;
          const lv = lid ? LEVEL_MAP[lid] : undefined;
          if (!lv) return;
          if (!this.game.isDevMode) {
            this.game.toggleDevMode(true);
          }
          this.showAtlas = false;
          this.showDecrees = false;
          this.showGuide = false;
          this.game.openCampaign(lv.campaign);
          this.selectedLevelId = lv.id;
          this.syncHeroPool(lv.campaign);
          this.render();
          break;
        }
        case 'select-level': {
          const lid = btn.dataset.levelId!;
          if (!this.game.isLevelAvailable(lid)) return;
          this.selectedLevelId = lid;
          this.game.emitSound('click');
          this.render();
          break;
        }
        case 'toggle-hero': {
          const hid = btn.dataset.heroId!;
          const idx = this.pickedHeroes.indexOf(hid);
          if (idx >= 0) {
            this.pickedHeroes.splice(idx, 1);
          } else if (this.pickedHeroes.length < 2) {
            this.pickedHeroes.push(hid);
          } else {
            this.pickedHeroes.shift();
            this.pickedHeroes.push(hid);
          }
          this.game.emitSound('click');
          this.render();
          break;
        }
        case 'pick-true-faction': {
          this.truePrimaryFaction = btn.dataset.faction as PlayableFactionId;
          this.game.emitSound('click');
          this.render();
          break;
        }
        case 'launch-battle': {
          const lv = LEVEL_MAP[this.selectedLevelId];
          if (!lv || !this.game.isLevelAvailable(lv.id)) return;
          const faction: PlayableFactionId =
            lv.campaign === 'true' ? this.truePrimaryFaction : lv.campaign;
          this.onResetCamera();
          this.game.startLevel(lv.id, faction, [...this.pickedHeroes]);
          break;
        }
        case 'resume':
          this.game.togglePause();
          break;
        case 'restart':
          this.onResetCamera();
          this.game.restartLevel();
          break;
        case 'back-level-select':
          this.syncCampaignSelection(this.game.selectedCampaign);
          this.game.setScreen('level_select');
          break;
        case 'next-level': {
          const cur = this.game.level;
          const next = LEVELS.find(
            (l) => l.campaign === cur.campaign && l.index === cur.index + 1,
          );
          if (next && this.game.isLevelAvailable(next.id)) {
            this.selectedLevelId = next.id;
            this.syncHeroPool(cur.campaign);
            this.onResetCamera();
            this.game.startLevel(
              next.id,
              cur.campaign === 'true' ? this.truePrimaryFaction : cur.campaign,
              [...this.pickedHeroes],
            );
          }
          break;
        }
        case 'view-ending': {
          this.game.endingCampaign =
            (btn.dataset.campaign as 'shu' | 'wei' | 'wu' | 'true') ??
            this.game.level.campaign;
          this.game.emitSound('click');
          this.game.setScreen('ending');
          break;
        }
        default:
          break;
      }
    });
  }

  private syncCampaignSelection(camp: 'shu' | 'wei' | 'wu' | 'true'): void {
    const campLevels = LEVELS.filter((l) => l.campaign === camp);
    if (this.game.isDevMode) {
      const firstUncleared =
        campLevels.find((l) => (this.game.save.stars[l.id] ?? 0) === 0) ??
        campLevels[0];
      if (firstUncleared) {
        this.selectedLevelId = firstUncleared.id;
      }
    } else {
      const unlocked = campLevels.filter((l) =>
        isLevelUnlocked(this.game.save, l, LEVELS),
      );
      const latest = unlocked[unlocked.length - 1] ?? campLevels[0];
      if (latest) {
        this.selectedLevelId = latest.id;
      }
    }
    this.syncHeroPool(camp);
  }

  private syncHeroPool(camp: 'shu' | 'wei' | 'wu' | 'true'): void {
    const allowed = this.getSelectableHeroIds(camp);
    this.pickedHeroes = this.pickedHeroes.filter((id) => allowed.includes(id));
    if (this.pickedHeroes.length === 0 && allowed.length > 0) {
      this.pickedHeroes = allowed.slice(0, 2);
    }
  }

  private getSelectableHeroIds(camp: 'shu' | 'wei' | 'wu' | 'true'): string[] {
    if (camp === 'true') {
      return HEROES.map((h) => h.id);
    }
    if (this.game.isDevMode) {
      return HEROES.filter((h) => h.faction === camp).map((h) => h.id);
    }
    return this.game.save.unlockedHeroes[camp] ?? [];
  }

  public render(): void {
    const screen = this.game.screen;
    if (screen === 'playing' || screen === 'dialogue') {
      if (this.lastHtml !== '') {
        this.lastHtml = '';
        this.root.innerHTML = '';
        this.root.style.display = 'none';
      }
      return;
    }

    this.root.style.display = 'flex';
    let html = '';

    if (this.showAtlas && (screen === 'campaign_select' || screen === 'level_select')) {
      html = this.renderWorldAtlasModal();
    } else if (this.showDecrees && (screen === 'campaign_select' || screen === 'level_select')) {
      html = this.renderDecreeModal();
    } else if (this.showGuide && (screen === 'menu' || screen === 'paused')) {
      html = this.renderGuideModal(screen === 'paused');
    } else if (screen === 'menu') {
      html = this.renderTitle();
    } else if (screen === 'campaign_select') {
      html = this.renderCampaignSelect();
    } else if (screen === 'level_select') {
      html = this.renderLevelSelect();
    } else if (screen === 'paused') {
      html = this.renderPause();
    } else if (screen === 'result') {
      html = this.renderResult();
    } else if (screen === 'ending') {
      html = this.renderEnding();
    }

    if (html !== this.lastHtml) {
      this.lastHtml = html;
      this.root.innerHTML = html;
    }
  }

  private renderTitle(): string {
    const totalStars = Object.values(this.game.save.stars).reduce(
      (a, b) => a + b,
      0,
    );
    const clearedNormal = LEVELS.filter(
      (l) => l.campaign !== 'true' && (this.game.save.stars[l.id] ?? 0) >= 1,
    ).length;
    const totalHeroes =
      (this.game.save.unlockedHeroes.shu?.length ?? 0) +
      (this.game.save.unlockedHeroes.wei?.length ?? 0) +
      (this.game.save.unlockedHeroes.wu?.length ?? 0);

    return `
      <div class="scroll-panel-wrap">
        <div class="scroll-roller left"></div>
        <div class="menu-panel title-card">
          <div class="title-seal">汉末群雄 · 占城实时攻防</div>
          <h1 class="game-title">三国·城邦争霸</h1>
          <div class="title-showcase">
            <img src="${getAssetUrl('heroes', 'guan_yu')}" alt="关羽" />
            <img src="${getAssetUrl('heroes', 'zhuge_liang')}" alt="诸葛亮" />
            <img src="${getAssetUrl('heroes', 'cao_cao')}" alt="曹操" />
            <img src="${getAssetUrl('heroes', 'sun_ce')}" alt="孙策" />
            <img src="${getAssetUrl('heroes', 'zhou_yu')}" alt="周瑜" />
          </div>
          <p class="world-intro">${WORLD_INTRO}</p>
          <div class="title-stats">
            <span>★ 总星级：<b>${totalStars} / 48</b></span>
            <span>⚑ 普通关卡：<b>${clearedNormal} / 15</b></span>
            <span>⚔ 已解锁名将：<b>${totalHeroes} / 9</b></span>
          </div>
          <div class="title-actions">
            <button class="primary-btn big-btn" data-action="go-campaigns">进入战役征伐</button>
            <div class="title-sub-actions">
              <button class="secondary-btn guide-btn" data-action="open-guide">📖 玩法指南</button>
              <button class="secondary-btn dev-mode-btn ${this.game.isDevMode ? 'active' : ''}" data-action="toggle-dev-mode" title="开启后可自由选择全部 4 条战役、16 个关卡、全名将与全兵种（关闭即恢复原存档进度）">
                🛠 开发者模式：${this.game.isDevMode ? '已开启' : '关'}
              </button>
              ${
                this.confirmReset
                  ? `<div class="reset-confirm">
                      <span>确定清空全部存档？</span>
                      <button class="danger-btn" data-action="confirm-reset">确认清空</button>
                      <button class="secondary-btn" data-action="cancel-reset">取消</button>
                    </div>`
                  : `<button class="secondary-btn" data-action="ask-reset">重置本地存档</button>`
              }
            </div>
          </div>
        </div>
        <div class="scroll-roller right"></div>
      </div>
    `;
  }

  private renderGuideModal(fromPause: boolean): string {
    return `
      <div class="scroll-panel-wrap">
        <div class="scroll-roller left"></div>
        <div class="menu-panel guide-modal-panel">
          <div class="panel-top">
            <h2>📖 三国·城邦争霸 · 统帅兵法指南</h2>
            <button class="secondary-btn" data-action="close-guide">${fromPause ? '返回暂停' : '返回主界面'}</button>
          </div>
          <div class="guide-grid">
            <div class="guide-card">
              <div class="guide-card-title">🏹 一、拖拽拱弧大箭头调兵 & 中途改道</div>
              <p>直接用<b>鼠标左键按住【己方城池】或任意部队头顶的【白边圆形兵章】向外拖拽</b>，即可拉出立体渐变大箭头派遣部队（行军途中也可随时拖拽圆章<b>即时改道</b>！）。空地左键拖拽依然支持<b>框选多支军团</b>，右键点击任意城池或道路亦可进军。</p>
            </div>
            <div class="guide-card">
              <div class="guide-card-title">⚒ 二、城周木牌基建 & 驻城修整补员</div>
              <p>占领中立城镇后，直接点击城池周围插着的橙色<b>「⚒ 木牌建造桩」</b>，即可实地兴建<b>屯田农庄（+8人口/+粮）</b>、<b>铸币矿坊（+金）</b>或<b>祈禳石碑（+策）</b>。让受伤部队驻留在己方城池旁脱战休整，会<b>自动修复城墙耐久并恢复士兵生命</b>！</p>
            </div>
            <div class="guide-card">
              <div class="guide-card-title">☄ 三、奇门法坛禁咒 & 路旁酣睡山贼</div>
              <p>左下角为<b>圆形法术与名将勋章栏</b>：夺取场上的<b>「🔥 奇门法坛/烽火台」</b>或建成 2 座<b>「🗿 祈禳石碑」</b>，即可当场破封第 6 枚终极禁咒<b>「☄ 天火陨星 (G)」</b>！击败路旁冒 <b>Zz</b> 气泡的酣睡巨汉并走近宝箱可缴获巨额军饷。</p>
            </div>
            <div class="guide-card">
              <div class="guide-card-title">🤝 四、三国混战与孙刘同盟</div>
              <p>三线战役遵循《三国演义》各自走向不同终局：既有三方混战、曹魏独战天下联军，也有<b>赤壁/长坂「孙刘同盟」友军 AI 城池与你并肩发兵夹击强敌</b>！通关高星可获取令符升级局外<b>「📜 军政条令」</b>。</p>
            </div>
            <div class="guide-card full">
              <div class="guide-card-title">⌨ 五、军械升阶、老兵金星 ★ 与全套键位</div>
              <p><b>军械与晋升：</b>城池升 Lv.2/Lv.3 或占领【⚒铁匠坊】后，按 <b>8 / 9 / 0</b> 可将<b>步兵甲刃 / 弓谋奇械 / 铁骑鞍铠</b>锻造至 Ⅱ / Ⅲ 阶；部队杀敌建功会自动晋升<b>「★ 百战精锐」</b>点亮圆章大金星！<br/><b>快捷指令：</b><b>B</b> 轮换城池 ｜ <b>1–7</b> 征兵 ｜ <b>C</b> 升城 ｜ <b>Z/X/V</b> 农庄/矿坊/石碑 ｜ <b>F</b> 建箭楼 ｜ <b>Q–T / G</b> 法术与禁咒 ｜ <b>Y/U</b> 名将 ｜ <b>F1/F2/F3</b> 选军 ｜ <b>H/S</b> 驻守修整 ｜ <b>Tab</b> 倍速</p>
            </div>
          </div>
          <div class="guide-footer">
            <button class="primary-btn big-btn" data-action="close-guide">${fromPause ? '披甲返阵' : '领命返回'}</button>
          </div>
        </div>
        <div class="scroll-roller right"></div>
      </div>
    `;
  }

  private renderCampaignSelect(): string {
    const clearedNormal = LEVELS.filter(
      (l) => l.campaign !== 'true' && (this.game.save.stars[l.id] ?? 0) >= 1,
    ).length;
    const anyCampaignCleared = (['shu', 'wei', 'wu'] as const).some(
      (c) => (this.game.save.stars[`${c}_5`] ?? 0) >= 1,
    );

    const makeHangingBanner = (
      camp: 'shu' | 'wei' | 'wu' | 'true',
      color: string,
      locked: boolean,
    ) => {
      const story = CAMPAIGN_STORIES[camp];
      const meta = CAMPAIGN_LEADER_KEYS[camp];
      const campLevels = LEVELS.filter((l) => l.campaign === camp);
      const cleared = campLevels.filter(
        (l) => (this.game.save.stars[l.id] ?? 0) >= 1,
      ).length;
      const stars = campLevels.reduce(
        (sum, l) => sum + (this.game.save.stars[l.id] ?? 0),
        0,
      );
      const maxStars = campLevels.length * 3;
      const fac = camp === 'true' ? FACTIONS.huang : FACTIONS[camp];
      const rankNum =
        stars >= maxStars ? 'Ⅰ' : stars >= campLevels.length * 2 ? 'Ⅱ' : cleared > 0 ? 'Ⅲ' : '—';

      return `
        <div class="hanging-banner-card ${camp} ${locked ? 'locked' : ''}" style="--banner-color:${color}" ${locked ? '' : `data-action="pick-campaign" data-campaign="${camp}"`}>
          <div class="banner-loops"><span></span><span></span><span></span></div>
          <div class="banner-cloth">
            <div class="banner-head-row">
              <span class="banner-numeral">${meta.numeral}</span>
              <div class="banner-titles">
                <strong>${story.title}</strong>
                <small>${meta.subTitle}</small>
              </div>
            </div>
            <div class="banner-rank-strip">
              <div class="rank-laurel" title="战役星级评定">
                <small>评级</small>
                <b>${rankNum}</b>
              </div>
              <div class="progress-readout">
                <b>${cleared}/${campLevels.length}</b>
                <small>★ ${stars}/${maxStars}</small>
              </div>
            </div>
            <div class="banner-cta-ribbon">
              ${locked ? `🔒 需通15关 (${clearedNormal}/15)` : cleared > 0 ? '▶ 点击继续征战' : '▶ 点击挥师起兵'}
            </div>
            <div class="banner-portrait-stage">
              <img src="${getAssetUrl(meta.cat, meta.key)}" alt="${story.title}" />
            </div>
            <p class="banner-lore">${story.summary}</p>
            <div class="banner-passive-pill">${fac.passiveName}：${fac.passiveDesc}</div>
          </div>
        </div>
      `;
    };

    const hintBanner = this.game.save.trueEndingUnlocked
      ? `<div class="true-banner unlocked">✦ ${TRUE_ENDING_UNLOCK_TEXT} 终章「黄天余烬」战旗已解封！</div>`
      : anyCampaignCleared
        ? `<div class="true-banner">❖ 洛阳观星台异动频生——通关蜀、魏、吴全部 15 关（当前 ${clearedNormal}/15）即可解封第四面「黄天余烬」终极战旗。</div>`
        : '';

    const devQuickBarHtml = this.game.isDevMode
      ? `<div class="dev-quick-jump-bar">
          <span class="dev-tag">🛠 开发者全关直选：</span>
          ${LEVELS.map((lv) => {
            const label =
              lv.campaign === 'true'
                ? '终·洛阳'
                : `${lv.campaign === 'shu' ? '蜀' : lv.campaign === 'wei' ? '魏' : '吴'}${lv.index}`;
            return `<button class="dev-stage-chip ${lv.campaign}" data-action="dev-jump-level" data-level-id="${lv.id}" title="直达【${lv.name}】">${label}</button>`;
          }).join('')}
        </div>`
      : '';

    const availPts = getAvailableDecreePoints(this.game.save);
    const totalConquered = WORLD_PROVINCES.filter(
      (p) => (this.game.save.stars[p.levelId] ?? 0) >= 1,
    ).length;
    return `
      <div class="menu-panel wide-panel campaign-banners-panel scroll-ornate">
        <div class="panel-top">
          <h2>天下三分 · 选择演义征伐路线</h2>
          <div class="panel-top-actions">
            <button class="secondary-btn dev-mode-btn ${this.game.isDevMode ? 'active' : ''}" data-action="toggle-dev-mode" title="自由解锁全四线战役、16 关、全名将与全兵种（无损切换）">🛠 开发者选关：${this.game.isDevMode ? '开' : '关'}</button>
            <button class="secondary-btn atlas-entry-btn" data-action="open-atlas">🗺 九州全图（已克 ${totalConquered}/16）</button>
            <button class="primary-btn decree-entry-btn" data-action="open-decrees">📜 军政条令${availPts > 0 ? `（可用 ${availPts} 令）` : ''}</button>
            <button class="secondary-btn" data-action="go-menu">返回标题</button>
          </div>
        </div>
        ${devQuickBarHtml || hintBanner}
        <div class="spear-crossbar">
          <span class="spear-finial left">◆</span>
          <div class="spear-shaft"></div>
          <span class="spear-finial right">▶</span>
        </div>
        <div class="hanging-banners-grid">
          ${makeHangingBanner('shu', FACTIONS.shu.color, false)}
          ${makeHangingBanner('wei', FACTIONS.wei.color, false)}
          ${makeHangingBanner('wu', FACTIONS.wu.color, false)}
          ${makeHangingBanner('true', FACTIONS.huang.color, !this.game.save.trueEndingUnlocked && !this.game.isDevMode)}
        </div>
      </div>
    `;
  }

  private renderLevelSelect(): string {
    const camp = this.game.selectedCampaign;
    const campLevels = LEVELS.filter((l) => l.campaign === camp);
    if (!campLevels.some((l) => l.id === this.selectedLevelId)) {
      this.syncCampaignSelection(camp);
    }
    const activeLv = LEVEL_MAP[this.selectedLevelId] ?? campLevels[0];
    const selectableHeroes = this.getSelectableHeroIds(camp);
    const story = CAMPAIGN_STORIES[camp];
    const playerFac: PlayableFactionId =
      camp === 'true' ? this.truePrimaryFaction : camp;

    // 底部快捷关卡旗标切换条（与上方浮空九州大陆插旗双向联动）
    const stagePillsHtml = campLevels
      .map((lv) => {
        const unlocked = isLevelUnlocked(this.game.save, lv, LEVELS);
        const stars = this.game.save.stars[lv.id] ?? 0;
        const rating =
          stars === 3 ? '★★★' : stars === 2 ? '★★☆' : stars === 1 ? '★☆☆' : '';
        return `
          <button class="continent-stage-pill ${lv.id === activeLv.id ? 'selected' : ''} ${unlocked ? '' : 'locked'}" ${unlocked ? '' : 'disabled'} data-action="select-level" data-level-id="${lv.id}">
            <span class="pill-idx">${lv.campaign === 'true' ? '终' : lv.index}</span>
            <b>${lv.name}</b>
            <small>${unlocked ? rating || '待克' : '🔒'}</small>
          </button>
        `;
      })
      .join('');

    const trueFactionHtml =
      camp === 'true'
        ? `<div class="true-faction-box compact">
            <div class="true-faction-row">
              ${(['shu', 'wei', 'wu'] as PlayableFactionId[])
                .map(
                  (f) =>
                    `<button class="tab-btn ${this.truePrimaryFaction === f ? 'active' : ''}" style="border-color:${FACTIONS[f].color}" data-action="pick-true-faction" data-faction="${f}">${FACTIONS[f].name}·${FACTIONS[f].passiveName}</button>`,
                )
                .join('')}
            </div>
          </div>`
        : '';

    const heroCardsHtml =
      selectableHeroes.length === 0
        ? `<div class="empty-hero-box compact">首关尚无名将，直接挥师出战即可；通关第 1/2/3 关依次收揽本国名将！</div>`
        : `<div class="hero-pick-grid compact">
            ${selectableHeroes
              .map((hid) => {
                const h = HERO_MAP[hid];
                const picked = this.pickedHeroes.includes(hid);
                return `
                  <button class="hero-pick-card compact ${picked ? 'picked' : ''}" data-action="toggle-hero" data-hero-id="${hid}" title="被动：${h.passive}｜主动：${h.active.name}（${h.active.cost}策）— ${h.active.effect}">
                    <img class="hero-pick-img" src="${getAssetUrl('heroes', hid)}" alt="${h.name}" />
                    <div class="hero-pick-info">
                      <b>${h.name}</b>
                      <small>${h.active.name}(${h.active.cost}策)</small>
                    </div>
                  </button>
                `;
              })
              .join('')}
          </div>`;

    const availPts = getAvailableDecreePoints(this.game.save);
    const previewSvg = this.renderMapPreviewSvg(activeLv);
    const supplyInfo = computeNeighborSupplyBonus(activeLv.id, this.game.save);
    const supplyBadgeHtml =
      supplyInfo.neighbors.length > 0
        ? `<div class="supply-link-badge">🐎 邻域驰道贯通（${supplyInfo.neighbors.slice(0, 3).map((n) => n.levelName).join('、')}）：开局运粮 <b>+${supplyInfo.goldBonus}金 +${supplyInfo.foodBonus}粮</b></div>`
        : '';

    const rewardParts: string[] = [];
    if (activeLv.unlockHero) {
      rewardParts.push(`名将【${HERO_MAP[activeLv.unlockHero]?.name}】`);
    }
    if (activeLv.unlockUnits?.length) {
      rewardParts.push(
        `精锐【${activeLv.unlockUnits.map((u) => UNIT_MAP[u]?.name).join('/')}】`,
      );
    }

    // 原版《城邦争霸》风格对阵盾徽（我方盾牌 [+ 盟军盾牌] VS 敌方盾牌）+ 主将半身立绘
    const commanderHeroId =
      this.pickedHeroes[0] ??
      (playerFac === 'shu'
        ? 'guan_yu'
        : playerFac === 'wei'
          ? 'cao_cao'
          : 'zhou_yu');
    const enemy1Fac = FACTIONS[activeLv.enemyFaction];
    const enemy2Fac = activeLv.enemyFaction2 ? FACTIONS[activeLv.enemyFaction2] : null;
    const vsShieldsHtml = `
      <div class="takeover-vs-bar">
        <div class="vs-shield" style="background:${FACTIONS[playerFac].color}">${FACTIONS[playerFac].name}</div>
        ${
          activeLv.allySide2 && enemy2Fac
            ? `<span class="vs-plus">+</span><div class="vs-shield ally" style="background:${enemy2Fac.color}" title="孙刘同盟友军并肩参战">盟·${enemy2Fac.name}</div>`
            : ''
        }
        <span class="vs-sword-cross">⚔ VS ⚔</span>
        <div class="vs-shield foe" style="background:${enemy1Fac.color}">${enemy1Fac.name}</div>
        ${
          !activeLv.allySide2 && enemy2Fac
            ? `<span class="vs-plus">${activeLv.coalitionVsPlayer ? '+' : '⚡'}</span><div class="vs-shield foe" style="background:${enemy2Fac.color}">${enemy2Fac.name}</div>`
            : ''
        }
      </div>
    `;

    const embeddedContinentHtml = this.renderEmbeddedContinentLevelMap(
      camp,
      activeLv.id,
    );

    return `
      <div class="menu-panel wide-panel takeover-level-screen scroll-ornate">
        <div class="panel-top">
          <h2>${story.title} · 浮空九州征伐图</h2>
          <div class="panel-top-actions">
            <button class="secondary-btn dev-mode-btn ${this.game.isDevMode ? 'active' : ''}" data-action="toggle-dev-mode" title="开启后可直接点击九州大陆任意疆域城堡（含跨阵营与终章）自由选关">🛠 开发者选关：${this.game.isDevMode ? '开' : '关'}</button>
            <button class="secondary-btn atlas-entry-btn" data-action="open-atlas" data-level-id="${activeLv.id}" data-atlas-mode="xray">🔍 透视十六关共址脉络</button>
            <button class="primary-btn decree-entry-btn" data-action="open-decrees">📜 军政条令${availPts > 0 ? `（可用 ${availPts} 令）` : ''}</button>
            <button class="secondary-btn" data-action="go-campaigns">返回旌旗阵营</button>
          </div>
        </div>
        <div class="continent-select-layout">
          <div class="continent-map-col">
            <div class="continent-svg-frame">
              ${embeddedContinentHtml}
            </div>
            <div class="continent-stage-strip">
              ${stagePillsHtml}
            </div>
          </div>
          <div class="takeover-briefing-col">
            <div class="briefing-hero-banner" style="--brief-accent:${FACTIONS[playerFac].color}">
              <div class="briefing-vs-left">
                <div class="briefing-stage-kicker">${activeLv.campaign === 'true' ? '终极决战' : `第 ${activeLv.index} 战`} · ${WORLD_PROVINCE_MAP[activeLv.id]?.regionName ?? ''}</div>
                <h3>${activeLv.name}</h3>
                ${vsShieldsHtml}
              </div>
              <div class="briefing-commander-bust">
                <img src="${getAssetUrl('heroes', commanderHeroId)}" alt="主将" />
              </div>
            </div>
            ${
              activeLv.tacticalTag
                ? `<div class="tactical-rule-box"><span class="tactical-chip">⚑ ${activeLv.tacticalTag}</span> ${activeLv.tacticalRule ?? ''}</div>`
                : ''
            }
            ${supplyBadgeHtml}
            <div class="briefing-mid-split">
              <div class="briefing-story-text">
                <p>${LEVEL_STORIES[activeLv.id]?.intro[0] ?? ''}</p>
                ${rewardParts.length ? `<div class="brief-reward-line">✦ 首通犒赏：${rewardParts.join('、')}</div>` : ''}
              </div>
              <div class="map-preview-box mini" data-action="open-atlas" data-level-id="${activeLv.id}" data-atlas-mode="xray" title="点击透视本关与相邻疆域的共址边关！">
                ${previewSvg}
              </div>
            </div>
            ${trueFactionHtml}
            <div class="sub-title">点将出征（已选 ${this.pickedHeroes.length}/2，战中点击左下圆章派遣）</div>
            ${heroCardsHtml}
            <div class="launch-row takeover-launch">
              <button class="primary-btn go-battle-btn" data-action="launch-battle">⚔ 去战斗 ▶</button>
            </div>
          </div>
        </div>
      </div>
    `;
  }

  /**
   * 选关页主舞台：原版《城邦争霸》2.5D 浮空大陆插旗选关图（直接点击疆域城堡与星级绶带选关！）
   */
  private renderEmbeddedContinentLevelMap(
    camp: 'shu' | 'wei' | 'wu' | 'true',
    activeLevelId: string,
  ): string {
    const save = this.game.save;
    const polyStr = (pts: Array<[number, number]>, dy = 0) =>
      pts.map(([x, y]) => `${x},${y + dy}`).join(' ');

    const shadows = WORLD_PROVINCES.map(
      (p) =>
        `<polygon points="${polyStr(p.polygon, 22)}" fill="rgba(42,30,20,0.2)" />`,
    ).join('');
    const cliffs = WORLD_PROVINCES.map(
      (p) =>
        `<polygon points="${polyStr(p.polygon, 14)}" fill="${p.biome === 'ruins' ? '#36233d' : '#6c4d33'}" stroke="#3e2817" stroke-width="1.4" />`,
    ).join('');

    const provinces = WORLD_PROVINCES.map((p) => {
      const lv = LEVEL_MAP[p.levelId];
      if (!lv) return '';
      const inThisCamp = p.campaign === camp;
      const unlocked = isLevelUnlocked(save, lv, LEVELS);
      const stars = save.stars[p.levelId] ?? 0;
      const conquered = stars >= 1;
      const isActive = p.levelId === activeLevelId;

      const fill = conquered
        ? p.campaign === 'shu'
          ? '#65ae50'
          : p.campaign === 'wei'
            ? '#5c84bf'
            : p.campaign === 'wu'
              ? '#cf6a42'
              : '#d4a644'
        : inThisCamp
          ? unlocked
            ? p.biome === 'snow'
              ? '#dfeaf4'
              : p.biome === 'river'
                ? '#86bb98'
                : '#b8a06a'
            : '#8d8373'
          : p.biome === 'ruins'
            ? '#473357'
            : '#9e9584';

      const [cx, cy] = p.center;
      const actionAttr =
        inThisCamp && unlocked
          ? `data-action="select-level" data-level-id="${p.levelId}"`
          : !inThisCamp && unlocked
            ? `data-action="atlas-go-level" data-level-id="${p.levelId}"`
            : '';

      // 本战役所属关卡：渲染原版《城邦争霸》立体小城堡 + 编号军旗 + PERFECT/GREAT 星级金绶带！
      let castleMarker = '';
      if (inThisCamp) {
        const facCol =
          camp === 'true' ? FACTIONS.huang.color : FACTIONS[camp].color;
        const ribbonText =
          stars === 3
            ? 'PERFECT'
            : stars === 2
              ? 'GREAT'
              : stars === 1
                ? 'CLEAR'
                : unlocked
                  ? '出征'
                  : '未开';
        castleMarker = `
          <g transform="translate(${cx},${cy})">
            ${isActive ? `<ellipse cx="0" cy="4" rx="34" ry="18" fill="rgba(255,230,96,0.34)" stroke="#ffe869" stroke-width="2.4" />` : ''}
            <!-- 微缩城塞底座 -->
            <rect x="-15" y="-11" width="30" height="17" rx="3" fill="${unlocked ? '#e7d5b3' : '#9c9387'}" stroke="#2b190c" stroke-width="1.6" />
            <rect x="-17" y="-15" width="7" height="7" fill="${unlocked ? '#d4be96' : '#8d8479'}" stroke="#2b190c" stroke-width="1.2" />
            <rect x="10" y="-15" width="7" height="7" fill="${unlocked ? '#d4be96' : '#8d8479'}" stroke="#2b190c" stroke-width="1.2" />
            <rect x="-4" y="-3" width="8" height="9" rx="3" fill="#472a14" />
            <!-- 城头编号战旗 -->
            <line x1="0" y1="-11" x2="0" y2="-32" stroke="#241307" stroke-width="2.2" />
            <path d="M0,-32 L20,-26 L0,-19 Z" fill="${unlocked ? facCol : '#6e655c'}" stroke="#fff5d4" stroke-width="1.1" />
            <text x="7.5" y="-23" font-size="9.5" font-weight="900" fill="#fff" text-anchor="middle">${lv.campaign === 'true' ? '终' : lv.index}</text>
            <!-- 原版星级金绶带 -->
            <rect x="-26" y="7" width="52" height="13" rx="5" fill="${conquered ? '#d99818' : unlocked ? '#8f261b' : '#574e45'}" stroke="#261408" stroke-width="1.2" />
            <text x="0" y="16.5" font-size="8" font-weight="900" fill="#fff8dc" text-anchor="middle">${conquered ? '★'.repeat(stars) + ' ' + ribbonText : ribbonText}</text>
          </g>
        `;
      } else {
        castleMarker = `
          <text x="${cx}" y="${cy + 3}" font-size="9.5" font-weight="700" fill="rgba(255,250,238,0.75)" stroke="rgba(34,20,10,0.75)" stroke-width="2.2" paint-order="stroke" text-anchor="middle">${p.title}${conquered ? ' ★' : ''}</text>
        `;
      }

      return `
        <g class="continent-prov ${inThisCamp ? 'focus-camp' : 'other-camp'} ${unlocked ? 'unlocked' : 'locked'} ${isActive ? 'active' : ''}" ${actionAttr}>
          <polygon points="${polyStr(p.polygon)}" fill="${fill}" fill-opacity="${inThisCamp ? '0.98' : '0.58'}" stroke="${isActive ? '#ffe96b' : inThisCamp ? '#3e2613' : 'rgba(72,52,34,0.55)'}" stroke-width="${isActive ? 3.4 : inThisCamp ? 2 : 1.1}" />
          ${castleMarker}
        </g>
      `;
    }).join('');

    // 战役行军虚线脉络
    const campChain = WORLD_PROVINCES.filter((p) => p.campaign === camp);
    let chainLine = '';
    if (campChain.length >= 2) {
      const d = campChain
        .map((p, idx) => `${idx === 0 ? 'M' : 'L'}${p.center[0]},${p.center[1]}`)
        .join(' ');
      chainLine = `<path d="${d}" fill="none" stroke="#ffe578" stroke-width="3" stroke-dasharray="7 5" pointer-events="none" />`;
    }

    return `
      <svg viewBox="0 0 ${WORLD_MAP_WIDTH} ${WORLD_MAP_HEIGHT}" class="embedded-continent-svg">
        <defs>
          <linearGradient id="camp-map-sky" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stop-color="#dceaf2" />
            <stop offset="58%" stop-color="#e9e2ce" />
            <stop offset="100%" stop-color="#d4c6a6" />
          </linearGradient>
        </defs>
        <rect x="0" y="0" width="${WORLD_MAP_WIDTH}" height="${WORLD_MAP_HEIGHT}" rx="10" fill="url(#camp-map-sky)" />
        <g opacity="0.55" pointer-events="none">
          <ellipse cx="95" cy="66" rx="70" ry="18" fill="#fff" />
          <ellipse cx="760" cy="74" rx="82" ry="20" fill="#fff" />
          <ellipse cx="750" cy="418" rx="88" ry="22" fill="#fff" />
          <ellipse cx="255" cy="434" rx="84" ry="18" fill="#fff" />
        </g>
        ${shadows}
        ${cliffs}
        ${provinces}
        <g transform="translate(164,308) rotate(-20)" pointer-events="none">
          <rect x="-10" y="-4.5" width="20" height="9" rx="2" fill="#c78b4b" stroke="#3a210f" stroke-width="1.4" />
        </g>
        ${chainLine}
      </svg>
    `;
  }

  private renderDecreeModal(): string {
    const save = this.game.save;
    const total = getTotalDecreePoints(save);
    const spent = getSpentDecreePoints(save);
    const avail = getAvailableDecreePoints(save);

    const branches: Array<{ id: 'military' | 'economy' | 'tactics'; title: string; color: string; sub: string }> = [
      { id: 'military', title: '⚔ 强军之令', color: '#b53629', sub: '血量 · 移速 · 攻击与战损回收' },
      { id: 'economy', title: '🏯 富国之令', color: '#c48a18', sub: '开局辎重 · 产速 · 破限兵人口' },
      { id: 'tactics', title: '✨ 鬼谋之令', color: '#5c3fa8', sub: '减冷却 · 聚策 · 势力终极奥义' },
    ];

    const colsHtml = branches
      .map((br) => {
        const list = DECREES.filter((d) => d.branch === br.id).sort((a, b) => a.tier - b.tier);
        const nodesHtml = list
          .map((d, idx) => {
            const rank = save.decrees?.[d.id] ?? 0;
            const maxed = rank >= d.maxRank;
            const unlocked = !d.requires || (save.decrees?.[d.requires] ?? 0) >= 1;
            const canBuy = canUpgradeDecree(save, d.id);
            const arrow = idx > 0 ? `<div class="decree-arrow ${unlocked ? 'lit' : ''}">▼</div>` : '';
            const romanPips = Array.from({ length: d.maxRank }, (_, i) => {
              const lit = rank > i;
              const num = i === 0 ? 'Ⅰ' : i === 1 ? 'Ⅱ' : 'Ⅲ';
              return `<span class="decree-roman-pip ${lit ? 'lit' : ''}">${num}</span>`;
            }).join('');
            return `
              ${arrow}
              <button class="decree-node ${maxed ? 'maxed' : canBuy ? 'buyable' : unlocked ? 'open' : 'locked'}" ${canBuy ? '' : 'disabled'} data-action="upgrade-decree" data-decree-id="${d.id}" title="${d.desc}">
                <div class="decree-node-head">
                  <span class="decree-icon">${d.icon}</span>
                  <b>${d.name}</b>
                  <span class="decree-pips">${romanPips}</span>
                </div>
                <div class="decree-desc">${d.rankSummary[Math.min(rank, d.rankSummary.length - 1)]}</div>
                <div class="decree-foot">${maxed ? '✦ 已修满三阶' : unlocked ? `消耗 ${d.costPerRank} 令晋升` : '需先点亮前置条令'}</div>
              </button>
            `;
          })
          .join('');
        return `
          <div class="decree-col">
            <div class="decree-col-head" style="border-bottom:3px solid ${br.color}">
              <strong>${br.title}</strong>
              <small>${br.sub}</small>
            </div>
            <div class="decree-tree-stack">${nodesHtml}</div>
          </div>
        `;
      })
      .join('');

    return `
      <div class="menu-panel wide-panel decree-modal scroll-ornate">
        <div class="panel-top">
          <h2>📜 军政条令 · 兵法科技树</h2>
          <div class="panel-top-actions">
            <span class="decree-points-pill">可用令符：<b>${avail}</b> / 总计 ${total}（1 初始 + 星级转化，已用 ${spent}）</span>
            <button class="secondary-btn" data-action="reset-decrees" ${spent === 0 ? 'disabled' : ''}>🔄 一键洗点重置</button>
            <button class="primary-btn" data-action="close-decrees">保存并返回</button>
          </div>
        </div>
        <p class="decree-intro">通关高星可源源不断获得「军略令符」，随时免费洗点切换配装——面对「远征限兵」可点亮富国线扩人口，面对「三国混战」可点亮强军或鬼谋奥义破局！</p>
        <div class="decree-grid">${colsHtml}</div>
      </div>
    `;
  }

  private renderMapPreviewSvg(lv: LevelDef): string {
    const tpl = MAP_TEMPLATE_MAP[lv.template];
    if (!tpl) return '';
    const W = tpl.worldWidth;
    const H = tpl.worldHeight;
    const vw = 230;
    const vh = 122;
    const sx = (x: number) => ((x / W) * vw).toFixed(1);
    const sy = (y: number) => ((y / H) * vh).toFixed(1);
    const nodeMap = new Map(tpl.nodes.map((n) => [n.id, n]));

    const zones = tpl.zones
      .map((z) => {
        const fill =
          z.type === 'lake'
            ? tpl.theme === 'ruins'
              ? 'rgba(130,68,200,0.55)'
              : 'rgba(72,168,224,0.62)'
            : z.type === 'forest'
              ? 'rgba(54,128,58,0.45)'
              : z.type === 'highland'
                ? 'rgba(196,158,96,0.5)'
                : 'rgba(164,204,108,0.3)';
        return `<ellipse cx="${sx(z.x)}" cy="${sy(z.y)}" rx="${((z.rx / W) * vw).toFixed(1)}" ry="${((z.ry / H) * vh).toFixed(1)}" fill="${fill}" />`;
      })
      .join('');

    const edges = tpl.edges
      .map(([aId, bId]) => {
        const a = nodeMap.get(aId);
        const b = nodeMap.get(bId);
        if (!a || !b) return '';
        const pts = sampleEdgeCurve(a, b, aId, bId, lv.theme, 8, W, H);
        const d = pts
          .map((p, i) => `${i === 0 ? 'M' : 'L'}${sx(p.x)} ${sy(p.y)}`)
          .join(' ');
        return `<path d="${d}" fill="none" stroke="rgba(246,228,184,0.72)" stroke-width="2" stroke-linecap="round" />`;
      })
      .join('');

    const treasures = (tpl.treasures ?? [])
      .map(
        (t) =>
          `<rect x="${(Number(sx(t.x)) - 2.5).toFixed(1)}" y="${(Number(sy(t.y)) - 2.5).toFixed(1)}" width="5" height="5" transform="rotate(45 ${sx(t.x)} ${sy(t.y)})" fill="#ffe156" stroke="#5c3108" stroke-width="0.8" />`,
      )
      .join('');

    const playerFac = lv.campaign === 'true' ? this.truePrimaryFaction : lv.campaign;
    const cities = tpl.nodes
      .filter((n) => n.type !== 'tower_slot')
      .map((n) => {
        const r = n.type === 'capital' ? 5.2 : 3.2;
        const fill =
          n.owner === 'player'
            ? FACTIONS[playerFac].color
            : n.owner === 'enemy'
              ? FACTIONS[lv.enemyFaction].color
              : n.owner === 'enemy2' && lv.enemyFaction2
                ? FACTIONS[lv.enemyFaction2].color
                : '#dfd5c0';
        return `<circle cx="${sx(n.x)}" cy="${sy(n.y)}" r="${r}" fill="${fill}" stroke="#1c120a" stroke-width="1.2" />`;
      })
      .join('');

    const borderStubs = getBorderExitsForLevel(lv.id)
      .map((exit) => {
        const node = nodeMap.get(exit.fromNodeId);
        if (!node) return '';
        const geom = computeBorderExitGeometry(node.x, node.y, exit.dx, exit.dy, W, H);
        const conquered = (this.game.save.stars[exit.targetLevelId] ?? 0) >= 1;
        return `<line x1="${sx(node.x)}" y1="${sy(node.y)}" x2="${sx(geom.edgeX)}" y2="${sy(geom.edgeY)}" stroke="${conquered ? '#ffe066' : 'rgba(246,228,184,0.55)'}" stroke-width="${conquered ? '2.2' : '1.4'}" stroke-dasharray="4 2.5" />`;
      })
      .join('');

    const bg = tpl.theme === 'ruins' ? '#2c1f38' : '#537345';
    return `
      <svg viewBox="0 0 ${vw} ${vh}" width="${vw}" height="${vh}" class="map-preview-svg">
        <rect x="0" y="0" width="${vw}" height="${vh}" rx="6" fill="${bg}" />
        ${zones}
        ${borderStubs}
        ${edges}
        ${treasures}
        ${cities}
      </svg>
      <div class="map-preview-legend"><span>●城 ◆箱×${tpl.treasures?.length ?? 0}</span><span class="preview-atlas-link">🗺 九州共址 ↗</span></div>
    `;
  }

  /**
   * 交互式 2.5D 浮空手绘「九州大舆图」弹窗
   * - 疆域实景模式：16 关无缝拼合大陆 + 动态征服地貌演变（战火灰暗 → 势力绿洲插旗）+ 中央洛阳环形皇城
   * - 透视驰道脉络模式（致敬原版隐藏彩蛋）：每块疆域内嵌真实微型战场路网，脉冲金红圈标出 18 处跨关共址边关！
   */
  private renderWorldAtlasModal(): string {
    const save = this.game.save;
    const isXray = this.atlasMode === 'xray';
    const selProv =
      WORLD_PROVINCE_MAP[this.atlasSelectedLevelId] ?? WORLD_PROVINCES[0];
    const selFrontier = this.atlasSelectedFrontierId
      ? SHARED_FRONTIERS.find((f) => f.id === this.atlasSelectedFrontierId) ?? null
      : null;

    const totalConquered = WORLD_PROVINCES.filter(
      (p) => (save.stars[p.levelId] ?? 0) >= 1,
    ).length;
    const litFrontiers = SHARED_FRONTIERS.filter(
      (f) => (save.stars[f.levelA] ?? 0) >= 1 || (save.stars[f.levelB] ?? 0) >= 1,
    ).length;

    const polyStr = (pts: Array<[number, number]>, dy = 0) =>
      pts.map(([x, y]) => `${x},${y + dy}`).join(' ');

    const getProvinceFill = (
      p: (typeof WORLD_PROVINCES)[number],
      conquered: boolean,
      unlocked: boolean,
    ): string => {
      if (conquered) {
        if (p.campaign === 'shu') return '#66ad52';
        if (p.campaign === 'wei') return '#5c84bf';
        if (p.campaign === 'wu') return '#cf6a42';
        return '#d4a644';
      }
      if (!unlocked) {
        return p.biome === 'ruins'
          ? '#3b2b48'
          : p.biome === 'snow'
            ? '#b7c7d4'
            : '#8d8373';
      }
      if (p.biome === 'ruins') return '#513763';
      if (p.biome === 'snow') return '#dce8f2';
      if (p.biome === 'river') return '#84b996';
      if (p.biome === 'highland') return '#cca362';
      if (p.biome === 'mountain') return '#a99364';
      if (p.biome === 'forest') return '#6fa15b';
      return '#98be65';
    };

    // 1. 浮空大陆 2.5D 岩壁阴影与崖壁厚度层
    const dropShadowsSvg = WORLD_PROVINCES.map(
      (p) =>
        `<polygon points="${polyStr(p.polygon, 26)}" fill="rgba(42,32,24,0.22)" />`,
    ).join('');
    const cliffWallsSvg = WORLD_PROVINCES.map(
      (p) =>
        `<polygon points="${polyStr(p.polygon, 16)}" fill="${p.biome === 'ruins' ? '#36233d' : '#6b4c32'}" stroke="#3e2817" stroke-width="1.5" />`,
    ).join('');

    // 2. 16 块无缝接壤疆域多边形（含剪裁区、地貌小品、动态征服插旗或 X-Ray 微型战场）
    const clipDefs: string[] = [];
    const provincesSvg = WORLD_PROVINCES.map((p) => {
      const lv = LEVEL_MAP[p.levelId];
      const stars = save.stars[p.levelId] ?? 0;
      const conquered = stars >= 1;
      const unlocked = lv ? isLevelUnlocked(save, lv, LEVELS) : false;
      const isSelected =
        selFrontier !== null
          ? selFrontier.levelA === p.levelId || selFrontier.levelB === p.levelId
          : selProv.levelId === p.levelId;
      const fill = getProvinceFill(p, conquered, unlocked);
      const pts = polyStr(p.polygon);
      const clipId = `atlas-clip-${p.levelId}`;
      clipDefs.push(`<clipPath id="${clipId}"><polygon points="${pts}" /></clipPath>`);

      // 实景装饰：山林点、雪峰、湖泊、中央洛阳环形城墙
      let innerArt = '';
      const [cx, cy] = p.center;
      if (!isXray) {
        if (p.levelId === 'true_1') {
          innerArt = `
            <ellipse cx="${cx}" cy="${cy}" rx="44" ry="34" fill="none" stroke="${conquered ? '#f6d86b' : '#b894d8'}" stroke-width="4.5" stroke-dasharray="10 4" opacity="0.88" />
            <ellipse cx="${cx}" cy="${cy}" rx="34" ry="26" fill="${conquered ? 'rgba(246,210,104,0.28)' : 'rgba(130,62,188,0.34)'}" />
            <circle cx="${cx}" cy="${cy - 4}" r="9" fill="${conquered ? '#ffe478' : '#7a3ab8'}" stroke="#24152e" stroke-width="1.6" />
          `;
        } else if (p.biome === 'snow') {
          innerArt = `
            <polygon points="${cx - 38},${cy + 8} ${cx - 22},${cy - 22} ${cx - 6},${cy + 8}" fill="#f6fbff" stroke="#708ca6" stroke-width="1.2" />
            <polygon points="${cx + 10},${cy + 6} ${cx + 28},${cy - 26} ${cx + 46},${cy + 6}" fill="#eef7ff" stroke="#708ca6" stroke-width="1.2" />
          `;
        } else if (p.biome === 'river') {
          innerArt = `
            <ellipse cx="${cx - 12}" cy="${cy + 6}" rx="26" ry="12" fill="rgba(70,164,218,0.58)" stroke="rgba(218,244,255,0.65)" stroke-width="1" />
          `;
        } else if (p.biome === 'mountain' || p.biome === 'highland') {
          innerArt = `
            <path d="M${cx - 26},${cy + 10} L${cx - 12},${cy - 12} L${cx + 2},${cy + 10} M${cx + 4},${cy + 12} L${cx + 18},${cy - 10} L${cx + 32},${cy + 12}" fill="rgba(120,86,48,0.34)" stroke="rgba(76,52,28,0.5)" stroke-width="1.2" />
          `;
        } else {
          innerArt = `
            <circle cx="${cx - 24}" cy="${cy - 6}" r="7" fill="rgba(46,118,48,0.42)" />
            <circle cx="${cx + 24}" cy="${cy + 8}" r="6.5" fill="rgba(46,118,48,0.42)" />
          `;
        }
      } else if (lv) {
        // X-Ray 透视模式：在每块疆域内部直接绘制该关卡的真实道路网与城池分布！
        const tpl = MAP_TEMPLATE_MAP[lv.template];
        if (tpl) {
          const mb = p.miniBounds;
          const mx = (wx: number) => (mb.x + (wx / tpl.worldWidth) * mb.w).toFixed(1);
          const my = (wy: number) => (mb.y + (wy / tpl.worldHeight) * mb.h).toFixed(1);
          const nMap = new Map(tpl.nodes.map((n) => [n.id, n]));
          const miniEdges = tpl.edges
            .map(([aId, bId]) => {
              const a = nMap.get(aId);
              const b = nMap.get(bId);
              if (!a || !b) return '';
              const pts2 = sampleEdgeCurve(
                a,
                b,
                aId,
                bId,
                lv.theme,
                5,
                tpl.worldWidth,
                tpl.worldHeight,
              );
              const d = pts2
                .map((pt, i) => `${i === 0 ? 'M' : 'L'}${mx(pt.x)} ${my(pt.y)}`)
                .join(' ');
              return `<path d="${d}" fill="none" stroke="rgba(255,244,205,0.86)" stroke-width="1.5" stroke-linecap="round" />`;
            })
            .join('');
          const miniCities = tpl.nodes
            .filter((n) => n.type !== 'tower_slot')
            .map((n) => {
              const col =
                n.owner === 'player'
                  ? '#5ff29b'
                  : n.owner === 'enemy'
                    ? '#ff6b57'
                    : n.owner === 'enemy2'
                      ? '#6db3ff'
                      : '#f7ead0';
              return `<circle cx="${mx(n.x)}" cy="${my(n.y)}" r="${n.type === 'capital' ? 3.2 : 1.9}" fill="${col}" stroke="#1c120a" stroke-width="0.8" />`;
            })
            .join('');
          innerArt = `<g clip-path="url(#${clipId})">${miniEdges}${miniCities}</g>`;
        }
      }

      const facColor =
        p.campaign === 'true' ? FACTIONS.huang.color : FACTIONS[p.campaign].color;
      const facShort = p.campaign === 'true' ? '终' : FACTIONS[p.campaign].name;
      const flagSvg = conquered
        ? `<g transform="translate(${cx + 18},${cy - 24})">
             <line x1="0" y1="12" x2="0" y2="-4" stroke="#261507" stroke-width="2" />
             <path d="M0,-4 L16,0 L0,6 Z" fill="${facColor}" stroke="#fff4cc" stroke-width="0.9" />
             <text x="5.5" y="3" font-size="6.5" font-weight="900" fill="#fff" text-anchor="middle">${facShort}</text>
           </g>`
        : unlocked
          ? `<circle cx="${cx}" cy="${cy - 16}" r="6.2" fill="#8f2419" stroke="#ffe074" stroke-width="1.2" /><text x="${cx}" y="${cy - 13.5}" font-size="7.5" fill="#fff3c4" text-anchor="middle">⚔</text>`
          : `<text x="${cx}" y="${cy - 14}" font-size="9" text-anchor="middle" opacity="0.82">🔒</text>`;

      const starsBadge = conquered
        ? `<text x="${cx}" y="${cy + 17}" font-size="9.5" fill="#ffe259" stroke="#2c1908" stroke-width="2.2" paint-order="stroke" text-anchor="middle">${'★'.repeat(stars)}${'☆'.repeat(3 - stars)}</text>`
        : '';

      return `
        <g class="atlas-province ${isSelected ? 'selected' : ''} ${conquered ? 'conquered' : unlocked ? 'unlocked' : 'locked'}" data-action="atlas-select-province" data-level-id="${p.levelId}">
          <polygon points="${pts}" fill="${fill}" fill-opacity="${isXray ? '0.82' : '0.96'}" stroke="${isSelected ? '#ffe970' : conquered ? '#f3d474' : '#4a3420'}" stroke-width="${isSelected ? 3.2 : 1.6}" />
          ${innerArt}
          ${flagSvg}
          <text x="${cx}" y="${cy + 3}" font-size="${p.levelId === 'true_1' ? '12.5' : '10.5'}" font-weight="800" fill="${p.levelId === 'true_1' ? '#ffe9ff' : '#fffaf0'}" stroke="#231409" stroke-width="2.8" paint-order="stroke" text-anchor="middle">${p.title}</text>
          ${starsBadge}
        </g>
      `;
    }).join('');

    // 3. 贯穿九州大舆图的黄河与长江水脉（仅在实景下淡雅叠加）
    const riversSvg = !isXray
      ? `
        <path d="M196,120 Q320,104 420,126 T610,140" fill="none" stroke="rgba(72,162,218,0.52)" stroke-width="6.5" stroke-linecap="round" pointer-events="none" />
        <path d="M136,262 Q272,226 392,318 T658,312 T764,228" fill="none" stroke="rgba(72,168,224,0.58)" stroke-width="7.5" stroke-linecap="round" pointer-events="none" />
      `
      : '';

    // 4. 桃园碧岛 ↔ 涿郡镜湖 跨海石桥
    const straitBridgeSvg = `
      <g transform="translate(164,308) rotate(-20)" pointer-events="none">
        <rect x="-11" y="-5" width="22" height="10" rx="2" fill="#c78b4b" stroke="#3a210f" stroke-width="1.6" />
        <line x1="-11" y1="-4" x2="11" y2="-4" stroke="#b53322" stroke-width="2" />
        <line x1="-11" y1="4" x2="11" y2="4" stroke="#b53322" stroke-width="2" />
      </g>
    `;

    // 5. 跨关贯通驰道线 + 共址边关脉冲光环（X-Ray 模式下全部凸显，实景模式下仅显示已点亮通道）
    const frontiersSvg = SHARED_FRONTIERS.map((fr) => {
      const pA = WORLD_PROVINCE_MAP[fr.levelA];
      const pB = WORLD_PROVINCE_MAP[fr.levelB];
      if (!pA || !pB) return '';
      const lit =
        (save.stars[fr.levelA] ?? 0) >= 1 || (save.stars[fr.levelB] ?? 0) >= 1;
      const [jx, jy] = fr.worldPos;
      const isActiveFr = selFrontier?.id === fr.id;

      const roadLine = isXray
        ? `<path d="M${pA.center[0]},${pA.center[1]} Q${jx},${jy} ${pB.center[0]},${pB.center[1]}" fill="none" stroke="${fr.crossCampaign ? '#5ef2ff' : lit ? '#ffe261' : 'rgba(255,224,158,0.52)'}" stroke-width="${isActiveFr ? 3.2 : fr.crossCampaign ? 2.2 : 1.8}" stroke-dasharray="${fr.crossCampaign ? '5 3' : '4 3'}" pointer-events="none" />`
        : lit
          ? `<path d="M${pA.center[0]},${pA.center[1]} Q${jx},${jy} ${pB.center[0]},${pB.center[1]}" fill="none" stroke="rgba(255,232,124,0.58)" stroke-width="2.2" stroke-dasharray="5 4" pointer-events="none" />`
          : '';

      const ringSvg = isXray
        ? `<g class="atlas-frontier-pin ${isActiveFr ? 'active' : ''} ${fr.crossCampaign ? 'cross' : ''}" data-action="atlas-select-frontier" data-frontier-id="${fr.id}">
             <circle cx="${jx}" cy="${jy}" r="${isActiveFr ? 14 : 11}" fill="rgba(255,68,54,0.16)" stroke="${fr.crossCampaign ? '#5ef2ff' : '#ff4d3b'}" stroke-width="${isActiveFr ? 2.8 : 2}" />
             <circle cx="${jx}" cy="${jy}" r="3.6" fill="${fr.crossCampaign ? '#9efaff' : '#ffe366'}" stroke="#291208" stroke-width="1" />
           </g>`
        : '';

      return `${roadLine}${ringSvg}`;
    }).join('');

    // 6. 右侧「九州地理志 / 共址边关考」详情卡
    let inspectorHtml = '';
    if (selFrontier) {
      const lvA = LEVEL_MAP[selFrontier.levelA];
      const lvB = LEVEL_MAP[selFrontier.levelB];
      const stA = save.stars[selFrontier.levelA] ?? 0;
      const stB = save.stars[selFrontier.levelB] ?? 0;
      inspectorHtml = `
        <div class="atlas-card-badge ${selFrontier.crossCampaign ? 'cross' : ''}">${selFrontier.crossCampaign ? '✦ 跨势力地理共址彩蛋' : '🔗 跨关边关共址考'}</div>
        <h3 class="atlas-card-title">${selFrontier.roadName}</h3>
        <div class="atlas-link-box">
          <div class="atlas-link-end">
            <b>${lvA?.name ?? selFrontier.levelA}</b>
            <small>${selFrontier.strongholdA}</small>
            <span class="atlas-mini-status ${stA >= 1 ? 'done' : ''}">${stA >= 1 ? `★${stA} 已收复` : '未收复'}</span>
          </div>
          <div class="atlas-link-mid">⇄</div>
          <div class="atlas-link-end">
            <b>${lvB?.name ?? selFrontier.levelB}</b>
            <small>${selFrontier.strongholdB}</small>
            <span class="atlas-mini-status ${stB >= 1 ? 'done' : ''}">${stB >= 1 ? `★${stB} 已收复` : '未收复'}</span>
          </div>
        </div>
        <p class="atlas-card-lore">${selFrontier.lore}</p>
        <div class="atlas-tip-box">💡 攻克其中任意一关后，另一关开局即会激活<b>「邻域驰道补给」(+25金 +15粮)</b>，并在战场边界插起己方驿旗与运粮光流！</div>
        <div class="atlas-card-actions">
          <button class="secondary-btn" data-action="atlas-select-province" data-level-id="${selFrontier.levelA}">查看 ${lvA?.name}</button>
          <button class="secondary-btn" data-action="atlas-select-province" data-level-id="${selFrontier.levelB}">查看 ${lvB?.name}</button>
        </div>
      `;
    } else {
      const lv = LEVEL_MAP[selProv.levelId];
      const unlocked = lv ? isLevelUnlocked(save, lv, LEVELS) : false;
      const stars = save.stars[selProv.levelId] ?? 0;
      const facColor =
        selProv.campaign === 'true'
          ? FACTIONS.huang.color
          : FACTIONS[selProv.campaign].color;
      const facName =
        selProv.campaign === 'true'
          ? '终章'
          : FACTIONS[selProv.campaign].name;
      const supply = computeNeighborSupplyBonus(selProv.levelId, save);
      const relatedFrontiers = SHARED_FRONTIERS.filter(
        (f) => f.levelA === selProv.levelId || f.levelB === selProv.levelId,
      );

      const neighborsListHtml = relatedFrontiers
        .map((fr) => {
          const otherId =
            fr.levelA === selProv.levelId ? fr.levelB : fr.levelA;
          const otherLv = LEVEL_MAP[otherId];
          const otherHold =
            fr.levelA === selProv.levelId ? fr.strongholdB : fr.strongholdA;
          const otherDone = (save.stars[otherId] ?? 0) >= 1;
          return `
            <button class="atlas-neighbor-row ${otherDone ? 'done' : ''}" data-action="atlas-select-frontier" data-frontier-id="${fr.id}">
              <span>${otherDone ? '✓' : '⚔'} <b>${otherLv?.name ?? otherId}</b>（${otherHold}）${fr.crossCampaign ? ' ✦' : ''}</span>
              <small>${fr.roadName}</small>
            </button>
          `;
        })
        .join('');

      inspectorHtml = `
        <div class="atlas-prov-head">
          <span class="camp-badge" style="background:${facColor}">${facName}</span>
          <span class="atlas-region-tag">${selProv.regionName}</span>
          <span class="atlas-stars-inline">${stars > 0 ? '★'.repeat(stars) : unlocked ? '可出征' : '🔒 未解锁'}</span>
        </div>
        <h3 class="atlas-card-title">${selProv.title}</h3>
        <p class="atlas-card-lore">${selProv.lore}</p>
        ${
          lv?.tacticalTag
            ? `<div class="tactical-rule-box"><span class="tactical-chip">⚑ ${lv.tacticalTag}</span> ${lv.tacticalRule ?? ''}</div>`
            : ''
        }
        <div class="atlas-supply-summary ${supply.neighbors.length > 0 ? 'active' : ''}">
          ${
            supply.neighbors.length > 0
              ? `🐎 已连通 <b>${supply.neighbors.length}</b> 条邻域驰道 → 开局自动运粮 <b>+${supply.goldBonus}金 +${supply.foodBonus}粮</b>`
              : '🛣 攻克任意相连邻域后，本关开局自动获得驰道粮饷补给（每路 +25金 +15粮）'
          }
        </div>
        <div class="atlas-sub-head">接壤疆域与边关共址（点击考据）：</div>
        <div class="atlas-neighbor-list">${neighborsListHtml}</div>
        <div class="atlas-card-actions">
          <button class="primary-btn ${unlocked ? '' : 'disabled'}" ${unlocked ? '' : 'disabled'} data-action="atlas-go-level" data-level-id="${selProv.levelId}">
            ${unlocked ? '⚔ 前往此关备战' : selProv.campaign === 'true' ? '需全通 15 关解锁' : '需先通关前置关卡'}
          </button>
        </div>
      `;
    }

    return `
      <div class="menu-panel wide-panel atlas-modal scroll-ornate">
        <div class="panel-top">
          <div class="atlas-title-group">
            <h2>🗺 九州大舆图 · 有机互联疆域</h2>
            <span class="atlas-progress-chip">已收复 ${totalConquered}/16 疆域 ｜ 已点亮 ${litFrontiers}/${SHARED_FRONTIERS.length} 驰道</span>
          </div>
          <div class="panel-top-actions">
            <div class="atlas-mode-switch">
              <button class="atlas-mode-btn ${!isXray ? 'active' : ''}" data-action="set-atlas-mode" data-mode="scenic">🏔 疆域实景</button>
              <button class="atlas-mode-btn ${isXray ? 'active' : ''}" data-action="set-atlas-mode" data-mode="xray">🔍 透视驰道脉络</button>
            </div>
            <button class="secondary-btn" data-action="close-atlas">返回</button>
          </div>
        </div>
        <div class="atlas-body">
          <div class="atlas-canvas-wrap">
            <svg viewBox="0 0 ${WORLD_MAP_WIDTH} ${WORLD_MAP_HEIGHT}" class="atlas-svg">
              <defs>
                <linearGradient id="atlas-sky" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stop-color="#dfecf2" />
                  <stop offset="55%" stop-color="#e9e4d2" />
                  <stop offset="100%" stop-color="#d7ccb0" />
                </linearGradient>
                ${clipDefs.join('')}
              </defs>
              <rect x="0" y="0" width="${WORLD_MAP_WIDTH}" height="${WORLD_MAP_HEIGHT}" rx="10" fill="url(#atlas-sky)" />
              <!-- 云海祥岚 -->
              <g class="atlas-clouds" opacity="0.58" pointer-events="none">
                <ellipse cx="105" cy="72" rx="76" ry="20" fill="#ffffff" />
                <ellipse cx="145" cy="64" rx="48" ry="16" fill="#ffffff" />
                <ellipse cx="755" cy="76" rx="84" ry="22" fill="#ffffff" />
                <ellipse cx="760" cy="412" rx="92" ry="24" fill="#ffffff" />
                <ellipse cx="265" cy="434" rx="88" ry="20" fill="#ffffff" />
                <ellipse cx="52" cy="296" rx="46" ry="15" fill="#ffffff" />
              </g>
              <!-- 浮空大陆阴影与 2.5D 崖壁 -->
              ${dropShadowsSvg}
              ${cliffWallsSvg}
              <!-- 16 关无缝拼接疆域 -->
              ${provincesSvg}
              ${riversSvg}
              ${straitBridgeSvg}
              <!-- 跨关驰道与共址红金圆环 -->
              ${frontiersSvg}
              <!-- 左上水墨印章 & 左下罗盘 -->
              <g transform="translate(22,22)" pointer-events="none">
                <rect x="0" y="0" width="66" height="24" rx="4" fill="#8f2419" stroke="#f5d47a" stroke-width="1.2" />
                <text x="33" y="16" font-size="11.5" font-weight="900" fill="#fff2cc" text-anchor="middle">九州一脉</text>
              </g>
              <g transform="translate(808,424)" pointer-events="none" opacity="0.72">
                <circle cx="0" cy="0" r="22" fill="rgba(46,30,16,0.12)" stroke="#5c4228" stroke-width="1.2" />
                <text x="0" y="-10" font-size="8.5" font-weight="800" fill="#4b321a" text-anchor="middle">北</text>
                <text x="0" y="17" font-size="8.5" font-weight="800" fill="#4b321a" text-anchor="middle">南</text>
                <text x="-13" y="3" font-size="8.5" font-weight="800" fill="#4b321a" text-anchor="middle">西</text>
                <text x="13" y="3" font-size="8.5" font-weight="800" fill="#4b321a" text-anchor="middle">东</text>
                <polygon points="0,-7 2.5,0 0,7 -2.5,0" fill="#8f2419" />
              </g>
            </svg>
            <div class="atlas-canvas-foot">
              ${
                isXray
                  ? '🔍 <b>透视模式已开启：</b>红金脉冲圈 = 战役边界共址据点 ｜ 青金脉冲圈 = <b>跨势力隐藏共址彩蛋</b>，点击任意圆圈或疆域即可考据！'
                  : '🏔 <b>疆域实景模式：</b>每攻克一关，对应疆域立即变色插旗并点亮贯通驰道；切换右上角「🔍 透视驰道脉络」可揭秘十六关共址细节！'
              }
            </div>
          </div>
          <div class="atlas-inspector">
            ${inspectorHtml}
          </div>
        </div>
      </div>
    `;
  }

  private renderPause(): string {
    return `
      <div class="menu-panel modal-card scroll-ornate">
        <h2>战局暂停</h2>
        <p class="modal-sub">${this.game.level.name} ｜ 已用时 ${Math.floor(this.game.elapsed)} 秒</p>
        <div class="modal-btn-col">
          <button class="primary-btn" data-action="resume">继续战斗</button>
          <button class="secondary-btn" data-action="open-guide">📖 玩法指南</button>
          <button class="secondary-btn dev-mode-btn ${this.game.isDevMode ? 'active' : ''}" data-action="toggle-dev-mode">🛠 开发者选关：${this.game.isDevMode ? '已开启' : '关'}</button>
          <button class="secondary-btn" data-action="restart">重开本关</button>
          <button class="secondary-btn" data-action="back-level-select">返回关卡选择</button>
          <button class="secondary-btn" data-action="go-campaigns">返回战役选择</button>
        </div>
      </div>
    `;
  }

  private renderResult(): string {
    const r = this.game.lastResult;
    if (!r) return '';
    const story = LEVEL_STORIES[r.levelId];
    const nextLv = LEVELS.find(
      (l) =>
        l.campaign === this.game.level.campaign &&
        l.index === this.game.level.index + 1,
    );
    const starsHtml = [1, 2, 3]
      .map(
        (i) =>
          `<span class="big-star ${r.stars >= i ? 'star-on' : 'star-off'}">★</span>`,
      )
      .join('');

    const unlocks: string[] = [];
    if (r.newlyUnlockedHero) {
      unlocks.push(`解锁武将：${HERO_MAP[r.newlyUnlockedHero]?.name}`);
    }
    if (r.newlyUnlockedUnits.length > 0) {
      unlocks.push(
        `解锁兵种：${r.newlyUnlockedUnits.map((u) => UNIT_MAP[u]?.name).join('、')}`,
      );
    }
    if (r.trueEndingJustUnlocked) {
      unlocks.push('已解锁隐藏终章：黄天余烬！');
    }

    return `
      <div class="menu-panel modal-card result-card scroll-ornate">
        <h2 class="${r.victory ? 'win-title' : 'lose-title'}">${r.victory ? '大获全胜' : '败退整军'}</h2>
        ${r.victory ? `<div class="stars-display">${starsHtml}</div>` : ''}
        <p class="result-narration">${r.victory ? story?.win : story?.lose}</p>
        ${
          r.victory
            ? `<div class="star-criteria">
                <div class="crit ok">✓ 摧毁敌方主城（★1）</div>
                <div class="crit ${r.elapsed <= r.parTime ? 'ok' : ''}">${r.elapsed <= r.parTime ? '✓' : '✗'} 用时 ${Math.floor(r.elapsed)}s ≤ 标准 ${r.parTime}s（★2）</div>
                <div class="crit ${r.capitalHpRatio >= 0.8 ? 'ok' : ''}">${r.capitalHpRatio >= 0.8 ? '✓' : '✗'} 主城耐久 ${Math.round(r.capitalHpRatio * 100)}% ≥ 80%（★3）</div>
              </div>`
            : ''
        }
        ${unlocks.length > 0 ? `<div class="unlock-box">${unlocks.map((u) => `<div>✦ ${u}</div>`).join('')}</div>` : ''}
        <div class="result-actions">
          ${r.victory && r.campaignCompleted ? `<button class="primary-btn" data-action="view-ending" data-campaign="${r.campaignCompleted}">${r.campaignCompleted === 'true' ? '观看真结局' : '观看战役结局'}</button>` : ''}
          ${r.victory && nextLv ? `<button class="primary-btn" data-action="next-level">下一关：${nextLv.name}</button>` : ''}
          <button class="${r.victory ? 'secondary-btn' : 'primary-btn'}" data-action="restart">再战一局</button>
          <button class="secondary-btn" data-action="back-level-select">返回关卡选择</button>
        </div>
      </div>
    `;
  }

  private renderEnding(): string {
    const camp = this.game.endingCampaign;
    const story = CAMPAIGN_STORIES[camp];
    const isTrue = camp === 'true';

    return `
      <div class="scroll-panel-wrap">
        <div class="scroll-roller left"></div>
        <div class="menu-panel ending-card ${isTrue ? 'true-ending' : ''}">
          <div class="title-seal">${isTrue ? '真结局 · 黄天余烬' : `${story.title} · 战役终幕`}</div>
          <h2>${isTrue ? '黄天已散，人间正好' : story.title}</h2>
          <p class="ending-text">${story.ending}</p>
          ${
            !isTrue && this.game.save.trueEndingUnlocked
              ? `<div class="unlock-box">✦ ${TRUE_ENDING_UNLOCK_TEXT} 终章「黄天余烬」现已在战役选择中开启！</div>`
              : !isTrue
                ? `<p class="ending-hint">通关蜀、魏、吴全部 15 关后，将揭开洛阳观星台地底的隐藏终章。</p>`
                : ''
          }
          <button class="primary-btn big-btn" data-action="go-campaigns">返回战役选择</button>
        </div>
        <div class="scroll-roller right"></div>
      </div>
    `;
  }
}
