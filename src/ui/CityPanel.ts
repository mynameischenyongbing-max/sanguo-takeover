import type { ArmoryTrack, BuildingType, PlayableFactionId } from '../types';
import { BUILDING_MAP } from '../data/buildings';
import { FACTIONS } from '../data/factions';
import { ARMORY_TRACKS, getArmoryTrackForUnit } from '../data/units';
import { getAssetUrl } from '../game/AssetManager';
import { characterRigPainter } from '../game/CharacterRigPainter';
import { MAX_QUEUE_SIZE } from '../game/City';
import type { Game } from '../game/Game';

const SLOT_SHORT: Record<Exclude<BuildingType, 'tower'>, string> = {
  farm: '农庄',
  market: '矿坊',
  altar: '石碑',
};

const SLOT_IMG: Record<Exclude<BuildingType, 'tower'>, string> = {
  market: 'slot_market',
  farm: 'slot_farm',
  altar: 'slot_altar',
};

const ROMAN_TIER: Record<1 | 2 | 3, string> = {
  1: 'Ⅰ',
  2: 'Ⅱ',
  3: 'Ⅲ',
};

const FACTION_PLOT_FLAVOR: Record<
  PlayableFactionId,
  Record<Exclude<BuildingType, 'tower'>, string>
> = {
  shu: {
    farm: '川西竹篱水车桑田 · 人口+8 产粮+4/s',
    market: '蜀锦盐井百工坊 · 产金+4/s',
    altar: '八阵祈禳石碑 · 产策+2/s（满2座解锁天火禁咒）',
  },
  wei: {
    farm: '北疆军屯骏马牧场 · 人口+8 产粮+4/s',
    market: '官营冶铁铸币炉 · 产金+4/s',
    altar: '铜雀观星圭表碑 · 产策+2/s（满2座解锁天火禁咒）',
  },
  wu: {
    farm: '江南鱼米菱藕荷塘 · 人口+8 产粮+4/s',
    market: '江东造船通商埠 · 产金+4/s',
    altar: '赤壁祭风神碑 · 产策+2/s（满2座解锁天火禁咒）',
  },
};

export class CityPanelView {
  private lastHtml = '';

  constructor(
    private root: HTMLElement,
    private game: Game,
  ) {
    this.root.addEventListener('click', (e) => {
      const btn = (e.target as HTMLElement).closest<HTMLElement>('[data-action]');
      if (!btn) return;
      const action = btn.dataset.action;
      if (action === 'close-panel') {
        this.game.clearSelectedBuildPlot();
        this.game.toggleCityPanel(false);
        return;
      }
      if (action === 'back-to-recruit') {
        this.game.clearSelectedBuildPlot();
        return;
      }
      if (action === 'armory') {
        const track = btn.dataset.track as ArmoryTrack;
        const check = this.game.canUpgradeArmory(track, 'player');
        if (!check.ok) {
          if (check.reason) {
            this.game.pushToast('军械锻造受限', check.reason, '提示');
          }
          return;
        }
        this.game.upgradeArmory(track, 'player');
        return;
      }
      const cityId = this.game.selectedCityId;
      if (!cityId) return;

      if (action === 'unit') {
        const uid = btn.dataset.unitId!;
        this.game.enqueuePlayerUnit(cityId, uid);
      } else if (action === 'upgrade') {
        this.game.upgradeCity(cityId);
      } else if (action === 'open-slot') {
        const idx = Number(btn.dataset.slot);
        this.game.selectTownBuildPlot(cityId, idx);
      } else if (action === 'build-slot') {
        const idx = Number(btn.dataset.slot);
        const bType = btn.dataset.building as Exclude<BuildingType, 'tower'>;
        this.game.buildInCitySlot(cityId, idx, bType);
      } else if (action === 'tab') {
        this.game.activeUnitTab = btn.dataset.tab as PlayableFactionId;
        this.game.emitSound('click');
        this.render();
      } else if (action === 'select-city-units') {
        const count = this.game.selectPlayerUnitsNearCity(cityId, 165);
        if (count === 0) {
          this.game.pushToast(
            '城下无待命兵',
            '请先点击左侧兵牌征召军团，或从其他城池拖拽大箭头增援！',
            '提示',
          );
        }
      }
    });
  }

  public render(): void {
    const city =
      this.game.screen === 'playing' &&
      this.game.cityPanelOpen &&
      this.game.selectedCityId
        ? this.game.getCity(this.game.selectedCityId)
        : undefined;

    if (!city || city.owner !== 'player' || city.type === 'tower_slot' || city.isRuins) {
      if (this.lastHtml !== '') {
        this.lastHtml = '';
        this.root.innerHTML = '';
        this.root.style.display = 'none';
      }
      return;
    }

    this.root.style.display = 'block';
    const g = this.game;
    const fac = FACTIONS[g.playerFaction];
    const plot =
      g.selectedBuildPlot &&
      g.selectedBuildPlot.cityId === city.id &&
      city.type === 'town' &&
      city.slots[g.selectedBuildPlot.slotIndex] === null
        ? g.selectedBuildPlot
        : null;

    // 模式 A：点击了地图上的橙色「⚒ 木牌建造桩」→ 三大基建选择弧形台
    if (plot) {
      const choices: Array<{
        type: Exclude<BuildingType, 'tower'>;
        key: string;
        icon: string;
        title: string;
      }> = [
        { type: 'farm', key: 'Z', icon: '🌾', title: '屯田农庄' },
        { type: 'market', key: 'X', icon: '⛏', title: '铸币矿坊' },
        { type: 'altar', key: 'V', icon: '🗿', title: '祈禳石碑' },
      ];
      const plotCardsHtml = choices
        .map((ch) => {
          const def = BUILDING_MAP[ch.type];
          const ok = g.playerEco.canAfford(def.costGold, 0);
          return `
            <button class="takeover-plot-card ${ok ? '' : 'disabled'}" ${ok ? '' : 'disabled'} data-action="build-slot" data-slot="${plot.slotIndex}" data-building="${ch.type}">
              <span class="hotkey-badge">${ch.key}</span>
              <img class="plot-card-img" src="${getAssetUrl('buildings', SLOT_IMG[ch.type])}" alt="${ch.title}" />
              <div class="plot-card-meta">
                <b>${ch.icon} ${ch.title} <span class="plot-gold">${def.costGold}金</span></b>
                <small>${FACTION_PLOT_FLAVOR[g.playerFaction][ch.type]}</small>
              </div>
            </button>
          `;
        })
        .join('');

      const html = `
        <div class="takeover-console plot-mode" style="--console-accent:${fac.color}">
          <div class="console-arch-top">
            <span class="arch-wing-label">⚒ 兴建木牌基建 · ${city.name ?? '城镇'}（木牌 #${plot.slotIndex + 1}）</span>
            <div class="arch-top-btns">
              <button class="mini-btn" data-action="back-to-recruit">← 返回征兵</button>
              <button class="panel-close-btn" data-action="close-panel">✕</button>
            </div>
          </div>
          <div class="plot-cards-grid">${plotCardsHtml}</div>
        </div>
      `;
      if (html !== this.lastHtml) {
        this.lastHtml = html;
        this.root.innerHTML = html;
      }
      return;
    }

    // 模式 B：底部居中弧形城邦控制台（含三系军械升阶锻造条 + 拱形兵牌 + 升城）
    const upgSpec = city.getUpgradeSpec();
    const canUpgrade =
      upgSpec !== null &&
      city.upgradeRemaining <= 0 &&
      g.playerEco.canAfford(upgSpec.gold, upgSpec.food);

    const nearCount = g.units.filter(
      (u) =>
        u.isAlive &&
        u.owner === 'player' &&
        Math.hypot(u.x - city.x, u.y - city.y) <= 165,
    ).length;

    const usedPop = g.getPlayerUsedPop();
    const popCap = g.getPlayerPopCap();
    const queueFull = city.queue.length >= MAX_QUEUE_SIZE;
    const units = g.getAvailableUnitsForTab(g.activeUnitTab);

    const armoryBarHtml = (['infantry', 'ranged', 'cavalry'] as ArmoryTrack[])
      .map((track) => {
        const def = ARMORY_TRACKS[track];
        const tier = g.getArmoryTier('player', track);
        const check = g.canUpgradeArmory(track, 'player');
        if (!check.nextTier) {
          return `
            <div class="armory-forge-pill maxed" title="${def.name}已达 Ⅲ 阶巅峰：${def.tiers[3].summary}">
              <span>${def.icon} ${def.shortName}</span>
              <b>✦ Ⅲ阶满锻</b>
            </div>
          `;
        }
        const nextSpec = def.tiers[check.nextTier];
        const tip = check.ok
          ? `点击或按 ${def.hotkey} 锻造【${def.name} ${ROMAN_TIER[check.nextTier]}阶】（${nextSpec.gold}金 ${nextSpec.food}粮）：${nextSpec.summary}`
          : `【${def.name} → ${ROMAN_TIER[check.nextTier]}阶】${check.reason ?? ''}｜效果：${nextSpec.summary}`;
        return `
          <button class="armory-forge-pill tier-${tier} ${check.ok ? 'ready' : 'locked'}" data-action="armory" data-track="${track}" title="${tip}">
            <span class="armory-key">${def.hotkey}</span>
            <span class="armory-label">${def.icon}${def.shortName}·${ROMAN_TIER[tier]}</span>
            <span class="armory-cost">⬆${nextSpec.gold}金${nextSpec.food}粮</span>
          </button>
        `;
      })
      .join('');

    const tabsHtml =
      g.level.campaign === 'true'
        ? `<div class="faction-tabs">
            ${(['shu', 'wei', 'wu'] as PlayableFactionId[])
              .map(
                (f) =>
                  `<button class="tab-btn ${g.activeUnitTab === f ? 'active' : ''}" data-action="tab" data-tab="${f}">${f === 'shu' ? '蜀' : f === 'wei' ? '魏' : '吴'}</button>`,
              )
              .join('')}
          </div>`
        : '';

    const plotsStripHtml =
      city.type === 'town'
        ? city.slots
            .map((s, idx) => {
              if (s) {
                const st =
                  s.buildRemaining > 0
                    ? `${s.buildRemaining.toFixed(0)}s`
                    : SLOT_SHORT[s.type];
                return `<span class="mini-plot-pill built" title="已建成 ${SLOT_SHORT[s.type]}">✓${st}</span>`;
              }
              return `<button class="mini-plot-pill empty" data-action="open-slot" data-slot="${idx}" title="点击在此木牌槽兴建农庄/矿坊/石碑">⚒木牌${idx + 1}</button>`;
            })
            .join('')
        : '';

    const upgradeHtml =
      city.upgradeRemaining > 0
        ? `<button class="takeover-upg-arch disabled" disabled><b>营造中</b><small>${city.upgradeRemaining.toFixed(0)}s</small></button>`
        : upgSpec
          ? `<button class="takeover-upg-arch ${canUpgrade ? '' : 'disabled'}" ${canUpgrade ? '' : 'disabled'} data-action="upgrade" title="升级城池（快捷键 C）：提升耐久、城防并解锁更高阶军械锻造！">
              <span class="hotkey-badge">C</span>
              <b>⬆ 升 Lv.${city.level + 1}</b>
              <small>${upgSpec.gold}金${upgSpec.food > 0 ? `+${upgSpec.food}粮` : ''}</small>
            </button>`
          : `<div class="takeover-upg-arch maxed"><b>✦ 满级坚城</b><small>Lv.3</small></div>`;

    const queueHead = city.queue[0];
    const queueSub = queueHead
      ? `训练：${queueHead.unitDef.name} ${queueHead.remaining.toFixed(1)}s (${city.queue.length}/${MAX_QUEUE_SIZE})`
      : nearCount > 0
        ? `驻军 ${nearCount}（拖拽出兵 · 杀敌晋升★老兵）`
        : '点兵牌征兵 · 升城解锁 8/9/0 军械升阶';

    const html = `
      <div class="takeover-console" style="--console-accent:${fac.color}">
        <div class="console-arch-top">
          <div class="console-shield-crest" style="background:${fac.color}" title="当前城旁驻守军力 / 城防等级">
            <span>${nearCount > 0 ? nearCount : city.level}</span>
          </div>
          <div class="console-city-meta">
            <strong>${city.type === 'capital' ? `${fac.capitalName}·主城` : `${city.name ?? city.id.toUpperCase()}`} <small>Lv.${city.level} · HP ${Math.ceil(city.hp)}/${city.maxHp}</small></strong>
            <span class="console-sub-hint">${queueSub}</span>
          </div>
          <div class="console-right-tools">
            ${tabsHtml}
            ${plotsStripHtml}
            <button class="mini-btn" data-action="select-city-units" title="选中本城待命部队（F3）">选兵</button>
            <button class="panel-close-btn" data-action="close-panel" title="收起控制台 (Esc)">✕</button>
          </div>
        </div>
        <div class="console-armory-bar">
          ${armoryBarHtml}
        </div>
        <div class="console-wings-row">
          <div class="console-units-wing">
            ${units
              .map((u, idx) => {
                const affordable =
                  !queueFull &&
                  usedPop + u.pop <= popCap &&
                  g.playerEco.canAfford(u.costGold, u.costFood);
                const track = getArmoryTrackForUnit(u);
                const tier = track ? g.getArmoryTier('player', track) : 1;
                const hpMult =
                  ((tier === 2 || tier === 3) && track
                    ? ARMORY_TRACKS[track].tiers[tier].hpMult
                    : 1) * g.decreeBonuses.unitHpMult;
                const atkMult =
                  ((tier === 2 || tier === 3) && track
                    ? ARMORY_TRACKS[track].tiers[tier].atkMult
                    : 1) * g.decreeBonuses.unitAtkMult;
                const effHp = Math.round(u.hp * hpMult);
                const effMin = Math.round((u.atkMin ?? u.atk) * atkMult);
                const effMax = Math.round((u.atkMax ?? u.atk) * atkMult);
                const unitIconSrc =
                  characterRigPainter.getUnitPreviewDataUrl(
                    u,
                    tier,
                    g.playerFaction,
                  ) ?? getAssetUrl('units', u.id);
                return `
                  <button class="takeover-unit-arch ${affordable ? '' : 'disabled'}" ${affordable ? '' : 'disabled'} data-action="unit" data-unit-id="${u.id}" title="${u.name} [${ROMAN_TIER[tier]}阶]（${u.costGold}金 ${u.costFood}粮 · 人口${u.pop} · ${u.buildSeconds}s）：生命 ${effHp} · 伤害 ${effMin}–${effMax}｜${u.desc ?? ''}">
                    <span class="hotkey-badge">${idx + 1}</span>
                    ${tier >= 2 ? `<span class="unit-tier-pip tier-${tier}">${ROMAN_TIER[tier]}</span>` : ''}
                    <img class="arch-unit-img" src="${unitIconSrc}" alt="${u.name}" />
                    <span class="arch-unit-name">${u.name}</span>
                    <span class="arch-unit-price">🪙${u.costGold} · 🌾${u.costFood}</span>
                  </button>
                `;
              })
              .join('')}
          </div>
          <div class="console-upgrade-wing">
            ${upgradeHtml}
          </div>
        </div>
      </div>
    `;

    if (html !== this.lastHtml) {
      this.lastHtml = html;
      this.root.innerHTML = html;
    }
  }
}
