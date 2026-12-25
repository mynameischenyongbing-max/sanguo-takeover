import { FACTIONS } from '../data/factions';
import { FORBIDDEN_OBELISK_SPELL, getFactionSpells } from '../data/spells';
import { HERO_RESPAWN_COST } from '../data/heroes';
import { getAssetUrl } from '../game/AssetManager';
import { canRespawnHero } from '../game/Hero';
import type { Game } from '../game/Game';

const SPELL_HOTKEYS = ['Q', 'W', 'E', 'R', 'T'];
const HERO_HOTKEYS = ['Y', 'U'];

export class SkillBarView {
  private lastHtml = '';

  constructor(
    private root: HTMLElement,
    private game: Game,
  ) {
    this.root.addEventListener('click', (e) => {
      const btn = (e.target as HTMLElement).closest<HTMLElement>('[data-action]');
      if (!btn) return;
      const action = btn.dataset.action;
      if (action === 'spell') {
        this.game.beginTargeting('spell', btn.dataset.id!);
      } else if (action === 'hero') {
        this.game.beginTargeting('hero', btn.dataset.id!);
      } else if (action === 'select-hero') {
        e.stopPropagation();
        const hid = btn.dataset.id!;
        const slot = this.game.heroes.find((h) => h.def.id === hid);
        if (slot?.alive && slot.unit) {
          this.game.selectUnits([slot.unit.id], false);
          this.game.emitSound('click');
        }
      } else if (action === 'select-all') {
        this.game.selectAllPlayerUnits(false);
      } else if (action === 'select-heroes') {
        this.game.selectAllPlayerUnits(true);
      } else if (action === 'hold-units') {
        this.game.holdSelectedUnitsPosition();
      } else if (action === 'clear-sel') {
        this.game.clearUnitSelection();
      } else if (action === 'cancel-target') {
        this.game.cancelTargeting();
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
    const spells = getFactionSpells(g.playerFaction);
    const deployCity = g.getDeployCityForPlayer();
    const deployLabel = !deployCity
      ? '主城'
      : deployCity.type === 'capital'
        ? FACTIONS[g.playerFaction].capitalName
        : deployCity.name ?? deployCity.id.toUpperCase();

    // 1. 左下角原版《城邦争霸》圆形法术勋章栏（悬停向上浮现黑金法术铭牌！）
    const spellsHtml = spells
      .map((sp, idx) => {
        const cd = g.spellCooldowns.get(sp.id) ?? 0;
        const canCast = cd <= 0 && g.playerEco.canAffordStrategy(sp.cost);
        const isTargeting =
          g.targeting?.kind === 'spell' && g.targeting.id === sp.id;
        return `
          <button class="takeover-spell-orb ${canCast ? '' : 'disabled'} ${isTargeting ? 'targeting' : ''}" ${canCast ? '' : 'disabled'} data-action="spell" data-id="${sp.id}">
            <span class="orb-key">${SPELL_HOTKEYS[idx]}</span>
            <span class="orb-glyph">${sp.icon ?? '★'}</span>
            <span class="orb-cost">${cd > 0 ? `${Math.ceil(cd)}s` : `${sp.cost}`}</span>
            <div class="orb-tooltip">
              <b>${sp.name}（${sp.cost}策 · CD ${sp.cooldown}s）</b>
              <span>${sp.effect}</span>
            </div>
          </button>
        `;
      })
      .join('');

    // 2. 第 6 枚奇门法坛终极禁咒圆章（占领奇门法坛或建 2 座祈禳石碑实时破封！）
    const obUnlocked = g.isObeliskSpellUnlocked();
    const mSp = FORBIDDEN_OBELISK_SPELL;
    const mCd = g.spellCooldowns.get(mSp.id) ?? 0;
    const mCanCast =
      obUnlocked && mCd <= 0 && g.playerEco.canAffordStrategy(mSp.cost);
    const mTargeting =
      g.targeting?.kind === 'spell' && g.targeting.id === mSp.id;
    const obeliskOrbHtml = `
      <button class="takeover-spell-orb obelisk-orb ${obUnlocked ? 'unlocked' : 'sealed'} ${mCanCast ? '' : 'disabled'} ${mTargeting ? 'targeting' : ''}" data-action="spell" data-id="${mSp.id}">
        <span class="orb-key">G</span>
        <span class="orb-glyph">${obUnlocked ? '☄' : '🗿'}</span>
        <span class="orb-cost">${!obUnlocked ? '封印' : mCd > 0 ? `${Math.ceil(mCd)}s` : `${mSp.cost}`}</span>
        <div class="orb-tooltip">
          <b>${mSp.name}（${mSp.cost}策 · 奇门禁咒）</b>
          <span>${obUnlocked ? '已破封！点击召唤天火陨石雨重创敌军与城防' : '未破封：占领场上【🔥烽火法坛】或建 2 座【🗿祈禳石碑】解锁！'}</span>
        </div>
      </button>
    `;

    // 3. 名将圆形帅印勋章
    const heroesHtml = g.heroes
      .map((slot, idx) => {
        const keyLabel = HERO_HOTKEYS[idx] ?? '';
        const facColor = FACTIONS[slot.def.faction].color;
        const avatarUrl = getAssetUrl('heroes', slot.def.id);

        if (!slot.deployed) {
          return `
            <button class="takeover-hero-orb standby" style="border-color:${facColor}" data-action="hero" data-id="${slot.def.id}">
              <span class="orb-key">${keyLabel}</span>
              <img class="orb-hero-img" src="${avatarUrl}" alt="${slot.def.name}" />
              <span class="orb-cost deploy">出阵</span>
              <div class="orb-tooltip">
                <b>${slot.def.name} · 待命出阵</b>
                <span>点击免费部署于【${deployLabel}】｜被动：${slot.def.passive}</span>
              </div>
            </button>
          `;
        }

        if (!slot.alive) {
          const canRespawn = canRespawnHero(slot, g.playerEco.strategy);
          const sub =
            slot.respawnRemaining > 0
              ? `${Math.ceil(slot.respawnRemaining)}s`
              : `${HERO_RESPAWN_COST}策`;
          return `
            <button class="takeover-hero-orb dead ${canRespawn ? '' : 'disabled'}" ${canRespawn ? '' : 'disabled'} data-action="hero" data-id="${slot.def.id}">
              <span class="orb-key">${keyLabel}</span>
              <img class="orb-hero-img" src="${avatarUrl}" alt="${slot.def.name}" />
              <span class="orb-cost">${sub}</span>
              <div class="orb-tooltip">
                <b>${slot.def.name}（阵亡重整）</b>
                <span>冷却完毕后可消耗 ${HERO_RESPAWN_COST} 策于【${deployLabel}】重披战甲</span>
              </div>
            </button>
          `;
        }

        const hpRatio = slot.unit ? Math.round((slot.unit.hp / slot.unit.maxHp) * 100) : 0;
        const canCast =
          slot.activeCooldown <= 0 &&
          g.playerEco.canAffordStrategy(slot.def.active.cost);
        const isTargeting =
          g.targeting?.kind === 'hero' && g.targeting.id === slot.def.id;
        const isSelected = Boolean(slot.unit && g.selectedUnitIds.has(slot.unit.id));

        return `
          <div class="hero-orb-wrap">
            <button class="takeover-hero-orb active ${canCast ? '' : 'disabled'} ${isTargeting ? 'targeting' : ''}" style="border-color:${facColor}" ${canCast ? '' : 'disabled'} data-action="hero" data-id="${slot.def.id}">
              <span class="orb-key">${keyLabel}</span>
              <img class="orb-hero-img" src="${avatarUrl}" alt="${slot.def.name}" />
              <span class="orb-cost">${slot.activeCooldown > 0 ? `${Math.ceil(slot.activeCooldown)}s` : `${slot.def.active.cost}策`}</span>
              <div class="orb-tooltip">
                <b>${slot.def.name} · ${slot.def.active.name}（HP ${hpRatio}%）</b>
                <span>${slot.def.active.effect}｜被动：${slot.def.passive}</span>
              </div>
            </button>
            <button class="hero-focus-pip ${isSelected ? 'selected' : ''}" data-action="select-hero" data-id="${slot.def.id}" title="选中${slot.def.name}指挥行军">选</button>
          </div>
        `;
      })
      .join('');

    const selectedUnits = g.getSelectedPlayerUnits();
    const selCount = selectedUnits.length;
    const totalPlayerUnits = g.units.filter((u) => u.isAlive && u.owner === 'player').length;

    const squadBarHtml =
      selCount > 0
        ? `<div class="squad-command-pill">
            <span>⚔ 已选 <b>${selCount}</b> 将士｜拖拽圆章或右键改道</span>
            <button class="mini-btn" data-action="hold-units">驻守修整(H)</button>
            <button class="mini-btn" data-action="select-all">全选(F2)</button>
            <button class="mini-btn" data-action="clear-sel">✕</button>
          </div>`
        : totalPlayerUnits > 0
          ? `<div class="squad-command-pill idle-hint">
              <span>🛡 麾下 ${totalPlayerUnits} 人｜从城池/圆章拖出大箭头调兵</span>
              <button class="mini-btn" data-action="select-all">全选(F2)</button>
              <button class="mini-btn" data-action="select-heroes">选将(F1)</button>
            </div>`
          : '';

    const targetingBar = g.targeting
      ? `<div class="targeting-pill">
          <span>🎯 正在施放：<b>${g.targeting.name}</b>（点击战场目标施展）</span>
          <button class="mini-btn" data-action="cancel-target">取消(Esc)</button>
        </div>`
      : '';

    const html = `
      <div class="takeover-medallion-dock">
        ${spellsHtml}
        ${obeliskOrbHtml}
        ${heroesHtml ? `<div class="orb-sep"></div>${heroesHtml}` : ''}
      </div>
      ${targetingBar || squadBarHtml}
    `;

    if (html !== this.lastHtml) {
      this.lastHtml = html;
      this.root.innerHTML = html;
    }
  }
}
