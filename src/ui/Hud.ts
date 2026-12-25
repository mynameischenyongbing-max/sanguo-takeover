import { FACTIONS } from '../data/factions';
import { getAssetUrl } from '../game/AssetManager';
import type { Game } from '../game/Game';

export class HudView {
  private lastHtml = '';

  constructor(
    private root: HTMLElement,
    private game: Game,
  ) {
    this.root.addEventListener('click', (e) => {
      const btn = (e.target as HTMLElement).closest<HTMLElement>('[data-action]');
      if (!btn) return;
      const action = btn.dataset.action;
      if (action === 'cycle-speed') {
        this.game.cycleSpeed();
      } else if (action === 'speed') {
        const spd = Number(btn.dataset.speed) as 1 | 2 | 3;
        this.game.setSpeed(spd);
      } else if (action === 'mute') {
        this.game.toggleMute();
      } else if (action === 'pause') {
        this.game.togglePause();
      } else if (action === 'toggle-console') {
        this.game.toggleCityPanel();
      } else if (action === 'dismiss-tutorial') {
        this.game.dismissTutorial();
      }
    });
  }

  public render(): void {
    const visible =
      this.game.screen === 'playing' ||
      this.game.screen === 'paused' ||
      this.game.screen === 'dialogue';
    if (!visible) {
      if (this.lastHtml !== '') {
        this.lastHtml = '';
        this.root.innerHTML = '';
        this.root.style.display = 'none';
      }
      return;
    }

    this.root.style.display = 'flex';
    const g = this.game;
    const fac = FACTIONS[g.playerFaction];
    const rates = g.playerEco.computeRates(g.cities, 'player', {
      faction: g.playerFaction,
      hasCaoCao: g.hasAliveHero('cao_cao'),
      goldIncomeMult:
        (g.events.farmOrderRemaining > 0 ? 1.3 : 1.0) * g.decreeBonuses.goldRateMult,
      foodIncomeMult:
        (g.events.locustRemaining > 0 ? 0.5 : 1.0) * g.decreeBonuses.foodRateMult,
      incomeScale: 1.0,
    });
    const effStratPerSec = rates.strategyPerSec * g.decreeBonuses.strategyRateMult;
    const usedPop = g.getPlayerUsedPop();
    const popCap = g.getPlayerPopCap();

    const mins = Math.floor(g.elapsed / 60);
    const secs = Math.floor(g.elapsed % 60);
    const timeStr = `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
    const capA = g.getCity('cap_a');
    const hpOk = !capA || capA.hp / Math.max(1, capA.maxHp) >= 0.8;
    const timeOk = g.elapsed <= g.level.parTime;
    const ratingLabel =
      timeOk && hpOk ? '★★★ 完美' : timeOk || hpOk ? '★★ 优良' : '★ 鏖战';

    const buffs: string[] = [];
    if (g.level.tacticalTag) {
      buffs.push(`⚑ ${g.level.tacticalTag}`);
    }
    if (g.level.allySide2) {
      buffs.push('🤝 孙刘同盟助战');
    }
    const openChests = g.treasures.filter((t) => !t.opened).length;
    if (openChests > 0) {
      buffs.push(`💰 宝箱×${openChests}`);
    }
    const lmBuffs = g.getLandmarkBuffs('player');
    if (lmBuffs.armoryCount > 0) buffs.push(`⚒铁坊 +${lmBuffs.armoryCount * 12}%攻`);
    if (lmBuffs.postCount > 0) buffs.push(`🐎驿站 +${lmBuffs.postCount * 12}%速`);
    if (lmBuffs.granaryCount > 0) buffs.push(`🌾粮仓 +${lmBuffs.granaryCount * 6}粮`);
    if (lmBuffs.beaconCount > 0) buffs.push(`☄奇门法坛已占`);
    if (g.events.inspireRemaining > 0) buffs.push(`鼓舞 ${Math.ceil(g.events.inspireRemaining)}s`);
    if (g.events.drumsRemaining > 0) buffs.push(`战鼓 ${Math.ceil(g.events.drumsRemaining)}s`);
    if (g.events.weiWhipRemaining > 0) buffs.push(`挥鞭 ${Math.ceil(g.events.weiWhipRemaining)}s`);
    if (g.events.farmOrderRemaining > 0) buffs.push(`屯田 ${Math.ceil(g.events.farmOrderRemaining)}s`);
    if (g.events.locustRemaining > 0) buffs.push(`蝗灾 ${Math.ceil(g.events.locustRemaining)}s`);
    if (g.events.fogRemaining > 0) buffs.push(`大雾 ${Math.ceil(g.events.fogRemaining)}s`);
    if (g.events.plagueRemaining > 0) buffs.push(`瘟疫 ${Math.ceil(g.events.plagueRemaining)}s`);

    const tutStep = g.getTutorialStep();
    const tutorialTexts: Record<1 | 2 | 3 | 4 | 5, { title: string; body: string }> = {
      1: {
        title: '军师指引 1/5 · 城池征兵',
        body: '主公！点击左下【己方主城】打开底部弧形兵牌，征召 2 队将士（快捷键 1–3）。',
      },
      2: {
        title: '军师指引 2/5 · 拖拽大箭头出兵',
        body: '直接从【己方主城】或士兵头顶【圆形兵章】按住左键拖出彩虹大箭头指向前方城镇！（也可框选调动）',
      },
      3: {
        title: '军师指引 3/5 · 挥师夺城',
        body: '将箭头拖到前方【竹林坞】或【南溪粮屯】松开，部队即沿古道进军，途中可随时拖拽圆章改道！',
      },
      4: {
        title: '军师指引 4/5 · 木牌基建与驻城修整',
        body: '占城后点击城旁橙色【⚒ 木牌桩】兴建农庄(+人口)/矿坊(+金)！伤兵驻留城旁会自动修城回血。',
      },
      5: {
        title: '军师指引 5/5 · 奇门法术破敌',
        body: '善用左下圆形法术（Q–T，夺取法坛或建2座石碑解锁 G 键天火陨星），攻破右上敌方主城即大获全胜！',
      },
    };
    const advisorHero =
      g.playerFaction === 'wei'
        ? 'guo_jia'
        : g.playerFaction === 'wu'
          ? 'zhou_yu'
          : 'zhuge_liang';
    const tutorialHtml =
      tutStep !== null
        ? `<div class="tutorial-guide-card takeover-advisor">
            <div class="advisor-avatar-ring" style="border-color:${fac.color}">
              <img src="${getAssetUrl('heroes', advisorHero)}" alt="军师" />
            </div>
            <div class="advisor-scroll-body">
              <div class="tutorial-guide-head">
                <b>${tutorialTexts[tutStep].title}</b>
                <button class="tutorial-skip-btn" data-action="dismiss-tutorial">隐藏</button>
              </div>
              <div class="tutorial-guide-body">${tutorialTexts[tutStep].body}</div>
            </div>
          </div>`
        : '';

    const html = `
      <div class="hud-top-left">
        <div class="takeover-stage-pill" style="border-color:${fac.color}" title="三星条件：${g.level.parTime}秒内获胜且主城耐久≥80%">
          <span class="stage-crest" style="background:${fac.color}">${fac.name}</span>
          <b>${g.level.name}</b>
          <span class="stage-clock">${timeStr}</span>
          <span class="stage-rating">${ratingLabel}</span>
        </div>
        <div class="res-group">
          <div class="wood-plaque" title="黄金：用于招募军团、兴建木牌基建与升级城防"><span class="res-icon gold">金</span><b>${g.playerEco.goldDisplay}</b><small>+${rates.goldPerSec.toFixed(1)}</small></div>
          <div class="wood-plaque" title="粮草：招募精锐兵种所需军粮"><span class="res-icon food">粮</span><b>${g.playerEco.foodDisplay}</b><small>+${rates.foodPerSec.toFixed(1)}</small></div>
          <div class="wood-plaque" title="计谋法力：用于左下角法术圆章与名将绝技"><span class="res-icon strat">策</span><b>${g.playerEco.strategyDisplay}</b><small>+${effStratPerSec.toFixed(1)}</small></div>
          <div class="wood-plaque" title="兵力上限：在城旁木牌桩兴建【屯田农庄】可提升上限"><span class="res-icon pop">兵</span><b>${usedPop}/${popCap}</b></div>
        </div>
        ${buffs.length > 0 ? `<div class="hud-buffs">${buffs.map((b) => `<span class="buff-chip">${b}</span>`).join('')}</div>` : ''}
        ${tutorialHtml}
      </div>

      <div class="hud-top-right">
        <button class="takeover-orb-btn ${g.cityPanelOpen ? 'active' : ''}" data-action="toggle-console" title="展开/轮换己方城池控制台（快捷键 B）">🏯</button>
        <button class="takeover-orb-btn speed-orb ${g.speed > 1 ? 'active' : ''}" data-action="cycle-speed" title="切换行军倍速（快捷键 Tab）">${g.speed}x</button>
        <button class="takeover-orb-btn" data-action="mute" title="开关战场音效">${g.save.settings.muted ? '🔇' : '🔊'}</button>
        <button class="takeover-orb-btn menu-orb" data-action="pause" title="战局菜单与玩法指南（Space / Esc）">⚙</button>
      </div>
    `;

    if (html !== this.lastHtml) {
      this.lastHtml = html;
      this.root.innerHTML = html;
    }
  }
}
