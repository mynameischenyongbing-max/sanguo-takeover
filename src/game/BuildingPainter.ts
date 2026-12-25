import type { VisualFaction } from '../types';
import { getVisualFactionColor } from '../data/factions';
import { LANDMARK_INFO } from '../data/maps';
import { assets } from './AssetManager';
import {
  CAPTURE_TIME_NEUTRAL,
  CityNode,
  REBUILD_TIME_RUINS,
  getCityBuildPlotPos,
} from './City';
import type { Game } from './Game';
import { Camera, HUD_TOP, STAGE_WIDTH, VIEW_HEIGHT } from './Camera';

const BANNER_CHARS: Record<VisualFaction, string> = {
  shu: '蜀',
  wei: '魏',
  wu: '吴',
  huang: '黄',
  warlord: '群',
  neutral: '城',
};

export class BuildingPainter {
  public drawCityOrTower(
    ctx: CanvasRenderingContext2D,
    city: CityNode,
    game: Game,
    camera: Camera,
  ): void {
    const { sx, sy } = camera.worldToScreen(city.x, city.y);
    if (
      sx < -220 ||
      sx > STAGE_WIDTH + 220 ||
      sy < HUD_TOP - 220 ||
      sy > HUD_TOP + VIEW_HEIGHT + 220
    ) {
      return;
    }

    if (city.type === 'tower_slot') {
      this.drawWatchtowerSlot(ctx, city, sx, sy, game);
      return;
    }

    const selected = game.selectedCityId === city.id;
    const isCap = city.type === 'capital';
    const color = getVisualFactionColor(city.visualFaction);
    const t = game.elapsed;
    const hitShakeX = city.hitFlashTimer > 0 ? Math.sin(t * 70) * 3 : 0;

    // 选定对应手绘城邦贴图（主城使用草图 7 三国宏伟城邦，城镇使用草图 3 Lv1/Lv2/Lv3/废墟）
    const spriteKey = city.isRuins
      ? 'city_ruins'
      : isCap
        ? city.visualFaction === 'shu'
          ? 'citadel_shu'
          : city.visualFaction === 'wei'
            ? 'citadel_wei'
            : city.visualFaction === 'wu'
              ? 'citadel_wu'
              : city.visualFaction === 'huang'
                ? 'citadel_huang'
                : 'city_lv3'
        : city.level === 3
          ? 'city_lv3'
          : city.level === 2
            ? 'city_lv2'
            : 'city_lv1';

    const sprite = assets.get('buildings', spriteKey);
    const lvScale = isCap ? 1 + (city.level - 1) * 0.06 : 1;
    const drawW = (isCap ? 188 : city.level === 3 ? 156 : city.level === 2 ? 136 : 124) * lvScale;
    const drawH = sprite
      ? (drawW * sprite.naturalHeight) / Math.max(1, sprite.naturalWidth)
      : isCap
        ? 130
        : 92;

    ctx.save();
    ctx.translate(sx + hitShakeX, sy);

    // 1. 柔和暖褐接地阴影
    const shGrad = ctx.createRadialGradient(4, 18, 10, 4, 18, drawW * 0.56);
    shGrad.addColorStop(0, 'rgba(30, 20, 12, 0.38)');
    shGrad.addColorStop(1, 'rgba(30, 20, 12, 0)');
    ctx.fillStyle = shGrad;
    ctx.beginPath();
    ctx.ellipse(4, 18, drawW * 0.56, drawH * 0.28, 0, 0, Math.PI * 2);
    ctx.fill();

    // 2. 选中流光金环
    if (selected) {
      ctx.strokeStyle = '#ffdf5c';
      ctx.lineWidth = 4;
      ctx.setLineDash([12, 7]);
      ctx.lineDashOffset = -t * 42;
      ctx.beginPath();
      ctx.ellipse(0, 14, drawW * 0.56, drawH * 0.34, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
    }

    // 3. 战略奇观据点光环 / 黄天主城底座暗紫法阵动态光晕
    if (city.landmark && !city.isRuins) {
      const lm = LANDMARK_INFO[city.landmark];
      const pulse = 0.72 + Math.sin(t * 4.2) * 0.25;
      ctx.save();
      ctx.strokeStyle = lm.color;
      ctx.globalAlpha = 0.82 * pulse;
      ctx.lineWidth = 2.6;
      ctx.setLineDash([8, 5]);
      ctx.lineDashOffset = t * 24;
      ctx.beginPath();
      ctx.ellipse(0, 14, drawW * 0.56, drawH * 0.31, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }
    if (city.visualFaction === 'huang' && !city.isRuins) {
      const pulse = 0.78 + Math.sin(t * 4) * 0.22;
      ctx.fillStyle = `rgba(148, 62, 232, ${0.28 * pulse})`;
      ctx.strokeStyle = `rgba(210, 140, 255, ${0.72 * pulse})`;
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.ellipse(0, 14, drawW * 0.54, drawH * 0.3, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }

    // 4. 渲染高清手绘建筑贴图 + 受击精准白闪
    const imgTop = -drawH * 0.66;
    if (sprite) {
      ctx.drawImage(sprite, -drawW / 2, imgTop, drawW, drawH);
      if (city.hitFlashTimer > 0) {
        const flash = assets.getFlashSilhouette('buildings', spriteKey);
        if (flash) {
          ctx.save();
          ctx.globalAlpha = Math.min(0.65, (city.hitFlashTimer / 0.14) * 0.65);
          ctx.drawImage(flash, -drawW / 2, imgTop, drawW, drawH);
          ctx.restore();
        }
      }
    } else {
      ctx.fillStyle = color;
      ctx.fillRect(-42, -32, 84, 52);
    }

    // 5. 动态汉字战旗（清晰标示当前归属势力，随风飘扬）
    if (!city.isRuins) {
      const char = BANNER_CHARS[city.visualFaction];
      const flagY = imgTop + 16;
      if (isCap || city.level === 3) {
        this.drawWarBanner(ctx, -drawW * 0.26, flagY + 6, color, char, t, true);
        this.drawWarBanner(ctx, drawW * 0.24, flagY + 6, color, char, t + 1.1, true);
      } else {
        this.drawWarBanner(ctx, drawW * 0.2, flagY + 10, color, char, t, false);
      }
    } else {
      ctx.fillStyle = 'rgba(28, 20, 14, 0.86)';
      ctx.strokeStyle = '#c8aa74';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.roundRect(-60, imgTop - 16, 120, 20, 6);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#fff3d6';
      ctx.font = 'bold 11px "Microsoft YaHei", sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('废墟（驻兵 3s 重建）', 0, imgTop - 2);
    }

    // 6. 原版《城邦争霸》环城实地「⚒ 木牌建造桩」与蜀/魏/吴阵营特色基建（农庄/矿坊/祈禳石碑）
    if (city.type === 'town' && !city.isRuins) {
      this.drawTownSlotBuildings(ctx, city, game, t);
    }

    // 6.5 奇门观星法坛（烽火台据点）专属悬浮水晶方尖碑（直观标示占领后可破封「☄ 天火陨星」禁咒！）
    if (city.landmark === 'beacon' && !city.isRuins) {
      this.drawArcaneObeliskSpire(ctx, drawW * 0.44, 6, city.owner === 'player', t);
    }

    // 7. 升级施工进度条
    const uiTop = imgTop - 12;
    if (city.upgradeRemaining > 0 && city.upgradeTotal > 0) {
      const pct = 1 - city.upgradeRemaining / city.upgradeTotal;
      ctx.fillStyle = 'rgba(20, 14, 8, 0.88)';
      ctx.fillRect(-40, uiTop - 32, 80, 8);
      ctx.fillStyle = '#ffd54a';
      ctx.fillRect(-39, uiTop - 31, 78 * pct, 6);
    }

    // 8. 占领 / 重建进度光环（区分玩家/敌国一/敌国二归属色）
    if (city.owner === 'neutral' && city.captureProgress > 0 && city.capturingOwner) {
      const total = city.isRuins ? REBUILD_TIME_RUINS : CAPTURE_TIME_NEUTRAL;
      const pct = Math.min(1, city.captureProgress / total);
      ctx.strokeStyle =
        city.capturingOwner === 'player'
          ? '#52ff9c'
          : city.capturingOwner === 'enemy'
            ? getVisualFactionColor(game.getEnemyVisualFaction())
            : getVisualFactionColor(game.getEnemy2VisualFaction());
      ctx.lineWidth = 6;
      ctx.beginPath();
      ctx.arc(0, 0, 56, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * pct);
      ctx.stroke();
    }

    // 9. 耐久血条与国风牌匾铭牌（略微抬高防遮挡旗帜，支持盟军玉匾与原版大号城防盾徽）
    if (!city.isRuins) {
      const isAllyCity =
        city.owner === 'enemy2' && !game.isHostile('player', 'enemy2');
      const barW = isCap ? 110 : 78;
      const barY = uiTop - 5;
      const ratio = Math.max(0, Math.min(1, city.hp / city.maxHp));
      ctx.fillStyle = 'rgba(22, 15, 10, 0.88)';
      ctx.beginPath();
      ctx.roundRect(-barW / 2 - 1, barY - 1, barW + 2, 10, 4);
      ctx.fill();
      ctx.fillStyle =
        city.owner === 'player'
          ? '#4be27d'
          : isAllyCity
            ? '#52f2c8'
            : city.owner === 'neutral'
              ? '#d6ccb8'
              : color;
      ctx.beginPath();
      ctx.roundRect(-barW / 2, barY, Math.max(0, barW * ratio), 8, 3);
      ctx.fill();

      const facTag = BANNER_CHARS[city.visualFaction];
      const baseLabel =
        city.id === 'cap_a'
          ? `己方·${facTag}主城 Lv.${city.level}`
          : isAllyCity
            ? `🤝 盟军·${facTag}${isCap ? '大营' : city.name ?? '城镇'}`
            : city.type === 'capital'
              ? `${facTag}国主城 Lv.${city.level}`
              : city.owner === 'neutral'
                ? city.name ?? '中立城镇'
                : `${facTag}·${city.name ?? '城镇'} Lv.${city.level}`;
      const lm = city.landmark ? LANDMARK_INFO[city.landmark] : null;
      const title = lm ? `${lm.icon} ${baseLabel}` : baseLabel;
      ctx.font = 'bold 12px "Microsoft YaHei", sans-serif';
      const tw = ctx.measureText(title).width;
      ctx.fillStyle = 'rgba(38, 25, 14, 0.92)';
      ctx.strokeStyle = isAllyCity ? '#64ffda' : lm ? lm.color : color;
      ctx.lineWidth = lm || isAllyCity ? 2.1 : 1.8;
      ctx.beginPath();
      ctx.roundRect(-tw / 2 - 9, barY - 24, tw + 18, 20, 6);
      ctx.fill();
      ctx.stroke();
      ctx.textAlign = 'center';
      ctx.fillStyle = isAllyCity ? '#e6fff7' : '#fff5df';
      ctx.fillText(title, 0, barY - 10);

      // 原版《城邦争霸》风格大号城防盾徽（直观显示当前驻军强度与城防等级）
      const guardCount = game.units.filter(
        (u) =>
          u.isAlive &&
          u.owner === city.owner &&
          Math.hypot(u.x - city.x, u.y - city.y) <= 88,
      ).length;
      const badgeX = -tw / 2 - 23;
      const badgeY = barY - 14;
      ctx.save();
      ctx.fillStyle =
        city.owner === 'player'
          ? '#26854c'
          : isAllyCity
            ? '#197864'
            : city.owner === 'neutral'
              ? '#645a4c'
              : color;
      ctx.strokeStyle = '#ffea8c';
      ctx.lineWidth = 1.9;
      ctx.beginPath();
      ctx.moveTo(badgeX, badgeY - 12.5);
      ctx.lineTo(badgeX + 11.5, badgeY - 8);
      ctx.lineTo(badgeX + 9.2, badgeY + 4.5);
      ctx.lineTo(badgeX, badgeY + 11.5);
      ctx.lineTo(badgeX - 9.2, badgeY + 4.5);
      ctx.lineTo(badgeX - 11.5, badgeY - 8);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#ffffff';
      ctx.font = '900 11.5px "Microsoft YaHei", sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(`${guardCount > 0 ? guardCount : city.level}`, badgeX, badgeY - 0.5);
      ctx.restore();

      if (lm) {
        const sub =
          city.landmark === 'beacon'
            ? `${lm.name} · 策+4 & 解锁天火禁咒`
            : `${lm.name} · ${lm.desc.replace('占领后', '')}`;
        ctx.font = 'bold 10px "Microsoft YaHei", sans-serif';
        const sw = ctx.measureText(sub).width;
        ctx.fillStyle = 'rgba(32, 22, 12, 0.88)';
        ctx.strokeStyle = lm.color;
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.roundRect(-sw / 2 - 7, barY - 42, sw + 14, 15, 5);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#ffeeb3';
        ctx.fillText(sub, 0, barY - 31.5);
      }
    }

    // 10. 队列计数角标
    if (city.owner === 'player' && city.queue.length > 0) {
      ctx.fillStyle = '#e5b22b';
      ctx.strokeStyle = '#2d1e10';
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.arc(drawW * 0.42, imgTop + 26, 13, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#211408';
      ctx.font = 'bold 12px "Microsoft YaHei", sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(`${city.queue.length}`, drawW * 0.42, imgTop + 26.5);
    }

    ctx.restore();
  }

  private drawTownSlotBuildings(
    ctx: CanvasRenderingContext2D,
    city: CityNode,
    game: Game,
    t: number,
  ): void {
    const W = game.template.worldWidth;
    const H = game.template.worldHeight;
    const slotKeyMap = {
      market: 'slot_market',
      farm: 'slot_farm',
      altar: 'slot_altar',
    } as const;

    for (let i = 0; i < 3; i++) {
      const slot = city.slots[i];
      const worldPos = getCityBuildPlotPos(city, i, W, H);
      const bx = worldPos.x - city.x;
      const by = worldPos.y - city.y;
      const isPlotSelected =
        game.selectedBuildPlot?.cityId === city.id &&
        game.selectedBuildPlot?.slotIndex === i;

      ctx.save();
      if (!slot) {
        // 原版《城邦争霸》标志性橙黄交叉镐锤建造木牌桩（⚒）！
        const interactive = city.owner === 'player';
        if (isPlotSelected) {
          const pulse = 0.78 + Math.sin(t * 7) * 0.22;
          ctx.fillStyle = `rgba(255, 220, 82, ${0.3 * pulse})`;
          ctx.strokeStyle = '#ffe45c';
          ctx.lineWidth = 2.6;
          ctx.beginPath();
          ctx.ellipse(bx, by + 3, 21, 11, 0, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
        }
        this.drawWoodenBuildSignpost(ctx, bx, by, interactive, isPlotSelected, false);
      } else if (slot.buildRemaining > 0) {
        ctx.fillStyle = '#b9854a';
        ctx.strokeStyle = '#2d1e10';
        ctx.lineWidth = 1.8;
        ctx.beginPath();
        ctx.roundRect(bx - 13, by - 14, 26, 18, 4);
        ctx.fill();
        ctx.stroke();
        const pct = slot.buildTotal ? 1 - slot.buildRemaining / slot.buildTotal : 0.5;
        ctx.fillStyle = '#1d140c';
        ctx.fillRect(bx - 15, by - 21, 30, 5);
        ctx.fillStyle = '#ffd54a';
        ctx.fillRect(bx - 14, by - 20, 28 * pct, 3);
      } else {
        // 蜀/魏/吴阵营特色地貌地基点缀（蜀竹篱水田、魏北疆牧栏、吴江南荷塘）
        this.drawFactionOutpostAccent(ctx, bx, by, slot.type, city.visualFaction, t);
        const sp = assets.get('buildings', slotKeyMap[slot.type]);
        if (sp) {
          const w = 44;
          const h = (w * sp.naturalHeight) / Math.max(1, sp.naturalWidth);
          ctx.drawImage(sp, bx - w / 2, by - h + 10, w, h);
          if (slot.type === 'altar') {
            const runeCol =
              city.visualFaction === 'shu'
                ? '120, 248, 175'
                : city.visualFaction === 'wu'
                  ? '255, 162, 92'
                  : '145, 224, 255';
            ctx.fillStyle = `rgba(${runeCol}, ${0.48 + Math.sin(t * 5) * 0.25})`;
            ctx.beginPath();
            ctx.arc(bx, by - h + 11, 7, 0, Math.PI * 2);
            ctx.fill();
          }
        }
      }
      ctx.restore();
    }
  }

  /**
   * 绘制原版《城邦争霸》橙色木框交叉镐锤建造木牌（⚒ / 🏹）
   */
  private drawWoodenBuildSignpost(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    interactive: boolean,
    highlighted: boolean,
    isTower: boolean,
  ): void {
    ctx.save();
    ctx.translate(x, y);
    ctx.globalAlpha = interactive ? 1 : 0.62;

    // 地面投影
    ctx.fillStyle = 'rgba(24, 15, 8, 0.34)';
    ctx.beginPath();
    ctx.ellipse(1, 5, 11, 4.8, 0, 0, Math.PI * 2);
    ctx.fill();

    // 木桩立柱
    ctx.fillStyle = '#6c3e1b';
    ctx.strokeStyle = '#241307';
    ctx.lineWidth = 1.5;
    ctx.fillRect(-2.2, -7, 4.4, 12);
    ctx.strokeRect(-2.2, -7, 4.4, 12);

    // 橙黄斜顶建造木牌面板
    ctx.fillStyle = highlighted
      ? '#ffb72b'
      : interactive
        ? isTower
          ? '#d97a26'
          : '#e6862a'
        : '#9c7c58';
    ctx.strokeStyle = highlighted ? '#fff3a1' : '#3a1f0b';
    ctx.lineWidth = highlighted ? 2.1 : 1.7;
    ctx.beginPath();
    ctx.roundRect(-11, -22, 22, 16, 3.5);
    ctx.fill();
    ctx.stroke();

    // 内部浅色内框 + 交叉镐锤/箭楼图标
    ctx.strokeStyle = 'rgba(58, 28, 8, 0.88)';
    ctx.lineWidth = 1.8;
    ctx.lineCap = 'round';
    if (isTower) {
      // 弯弓箭矢符号
      ctx.beginPath();
      ctx.arc(-1, -14, 4.8, -Math.PI * 0.45, Math.PI * 0.45);
      ctx.moveTo(-5, -14);
      ctx.lineTo(5, -14);
      ctx.stroke();
    } else {
      // 经典交叉铁镐与木槌 X
      ctx.beginPath();
      ctx.moveTo(-5, -10);
      ctx.lineTo(5, -18);
      ctx.moveTo(5, -10);
      ctx.lineTo(-5, -18);
      ctx.moveTo(2.5, -18.5);
      ctx.lineTo(6, -15.5);
      ctx.moveTo(-6, -15.5);
      ctx.lineTo(-2.5, -18.5);
      ctx.stroke();
    }
    ctx.restore();
  }

  /**
   * 蜀/魏/吴三阵营差异化民俗基建地坪细节（致敬原版公国牧羊、部落猎场、邪教牦牛！）
   */
  private drawFactionOutpostAccent(
    ctx: CanvasRenderingContext2D,
    bx: number,
    by: number,
    bType: 'market' | 'farm' | 'altar',
    vf: VisualFaction,
    t: number,
  ): void {
    ctx.save();
    if (bType === 'farm') {
      if (vf === 'shu') {
        // 蜀地翠绿水车稻畦与金稻穗
        ctx.fillStyle = 'rgba(116, 198, 84, 0.55)';
        ctx.strokeStyle = '#6c4b27';
        ctx.lineWidth = 1.3;
        ctx.beginPath();
        ctx.ellipse(bx, by + 4, 23, 10, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#f2cc4b';
        for (const ox of [-12, -4, 5, 13]) {
          ctx.beginPath();
          ctx.arc(bx + ox, by + 5, 2.2, 0, Math.PI * 2);
          ctx.fill();
        }
      } else if (vf === 'wu') {
        // 东吴江南碧水菱藕荷塘
        ctx.fillStyle = 'rgba(72, 172, 214, 0.58)';
        ctx.strokeStyle = '#a3895c';
        ctx.lineWidth = 1.3;
        ctx.beginPath();
        ctx.ellipse(bx, by + 4, 23, 10, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#53b863';
        ctx.beginPath();
        ctx.arc(bx - 12, by + 5, 3.4, 0, Math.PI * 2);
        ctx.arc(bx + 12, by + 5, 3.2, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#ff9ec4';
        ctx.beginPath();
        ctx.arc(bx - 10, by + 3, 1.8, 0, Math.PI * 2);
        ctx.fill();
      } else {
        // 曹魏北方木栏军屯牧场与草垛
        ctx.fillStyle = 'rgba(206, 178, 104, 0.52)';
        ctx.strokeStyle = '#5e3c1e';
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.ellipse(bx, by + 4, 23, 10, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#e5b94c';
        ctx.beginPath();
        ctx.arc(bx + 14, by + 3, 4.2, Math.PI, 0);
        ctx.fill();
      }
    } else if (bType === 'market') {
      // 闪烁金矿石簇
      const glint = 0.75 + Math.sin(t * 4.5 + bx) * 0.25;
      ctx.fillStyle = `rgba(255, 214, 72, ${glint})`;
      ctx.strokeStyle = '#4a2e0b';
      ctx.lineWidth = 1.1;
      for (const [ox, oy] of [
        [-15, 5],
        [15, 5],
        [12, 8],
      ]) {
        ctx.beginPath();
        ctx.arc(bx + ox, by + oy, 3, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      }
    } else {
      // 祈禳石碑底座八卦阵环
      ctx.strokeStyle = 'rgba(182, 224, 255, 0.55)';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.ellipse(bx, by + 4, 20, 9, 0, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.restore();
  }

  /**
   * 奇门观星法坛（烽火台据点）旁矗立的发光水晶方尖碑（类似原版 Magic Obelisk）
   */
  private drawArcaneObeliskSpire(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    capturedByPlayer: boolean,
    t: number,
  ): void {
    const bob = Math.sin(t * 3.4) * 2.5;
    ctx.save();
    ctx.translate(x, y);
    ctx.fillStyle = 'rgba(26, 16, 36, 0.4)';
    ctx.beginPath();
    ctx.ellipse(0, 10, 13, 5.5, 0, 0, Math.PI * 2);
    ctx.fill();

    // 石碑方尖塔身
    ctx.fillStyle = capturedByPlayer ? '#dad4e8' : '#7b718c';
    ctx.strokeStyle = '#241733';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(-8, 9);
    ctx.lineTo(-5, -18);
    ctx.lineTo(0, -27);
    ctx.lineTo(5, -18);
    ctx.lineTo(8, 9);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // 塔顶悬浮奇门法晶
    ctx.fillStyle = capturedByPlayer ? '#ff9838' : '#c47dff';
    ctx.beginPath();
    ctx.moveTo(0, -39 + bob);
    ctx.lineTo(5, -33 + bob);
    ctx.lineTo(0, -27 + bob);
    ctx.lineTo(-5, -33 + bob);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  private drawWatchtowerSlot(
    ctx: CanvasRenderingContext2D,
    slot: CityNode,
    sx: number,
    sy: number,
    game: Game,
  ): void {
    const nearCity = slot.near ? game.getCity(slot.near) : undefined;
    const canBuild =
      !slot.hasTower &&
      slot.towerBuildRemaining <= 0 &&
      nearCity?.owner === 'player' &&
      !nearCity.isRuins;

    ctx.save();
    ctx.translate(sx, sy);

    // 夯土石圆台地基
    ctx.fillStyle = canBuild
      ? 'rgba(72, 202, 122, 0.4)'
      : 'rgba(84, 72, 58, 0.34)';
    ctx.strokeStyle = canBuild ? '#58f092' : '#8b7960';
    ctx.lineWidth = canBuild ? 2.6 : 1.8;
    ctx.beginPath();
    ctx.ellipse(0, 12, 28, 15, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    if (slot.hasTower) {
      const color = getVisualFactionColor(slot.visualFaction);
      const sp = assets.get('buildings', 'tower_wood_arrow') ?? assets.get('buildings', 'tower_watch');
      if (sp) {
        const drawH = 88;
        const drawW = (drawH * sp.naturalWidth) / Math.max(1, sp.naturalHeight);
        ctx.drawImage(sp, -drawW / 2, -drawH + 22, drawW, drawH);
        if (slot.hitFlashTimer > 0) {
          const flash = assets.getFlashSilhouette('buildings', 'tower_wood_arrow');
          if (flash) {
            ctx.save();
            ctx.globalAlpha = 0.65;
            ctx.drawImage(flash, -drawW / 2, -drawH + 22, drawW, drawH);
            ctx.restore();
          }
        }
      }

      this.drawWarBanner(ctx, 18, -56, color, BANNER_CHARS[slot.visualFaction], game.elapsed, false);

      const ratio = Math.max(0, slot.hp / slot.maxHp);
      ctx.fillStyle = 'rgba(18, 12, 8, 0.86)';
      ctx.fillRect(-24, -74, 48, 7);
      ctx.fillStyle =
        slot.owner === 'player' ? '#4be27d' : getVisualFactionColor(slot.visualFaction);
      ctx.fillRect(-23, -73, 46 * ratio, 5);
    } else if (slot.towerBuildRemaining > 0 && slot.towerBuildTotal > 0) {
      const pct = 1 - slot.towerBuildRemaining / slot.towerBuildTotal;
      ctx.fillStyle = '#c28d52';
      ctx.strokeStyle = '#332210';
      ctx.lineWidth = 2;
      ctx.fillRect(-14, -20, 28, 30);
      ctx.strokeRect(-14, -20, 28, 30);
      ctx.fillStyle = 'rgba(0,0,0,0.82)';
      ctx.fillRect(-24, -32, 48, 7);
      ctx.fillStyle = '#ffd147';
      ctx.fillRect(-23, -31, 46 * pct, 5);
    } else {
      this.drawWoodenBuildSignpost(ctx, 0, 8, canBuild, canBuild, true);
      if (canBuild) {
        ctx.fillStyle = 'rgba(22, 44, 26, 0.88)';
        ctx.strokeStyle = '#6dff9e';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.roundRect(-36, 12, 72, 18, 6);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#b6ffc9';
        ctx.font = 'bold 10.5px "Microsoft YaHei", sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText('箭楼 50金', 0, 24.5);
      }
    }

    ctx.restore();
  }

  private drawWarBanner(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    color: string,
    char: string,
    t: number,
    large: boolean,
  ): void {
    const poleH = large ? 32 : 24;
    const bw = large ? 22 : 18;
    const bh = large ? 20 : 16;
    const wave = Math.sin(t * 5.2 + x * 0.05) * 2.6;

    ctx.save();
    ctx.strokeStyle = '#3b2412';
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.moveTo(x, y + 6);
    ctx.lineTo(x, y - poleH);
    ctx.stroke();
    ctx.fillStyle = '#f2cc58';
    ctx.beginPath();
    ctx.arc(x, y - poleH - 2, 2.6, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = color;
    ctx.strokeStyle = '#24180d';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(x, y - poleH + 1);
    ctx.quadraticCurveTo(x + bw * 0.5, y - poleH + 1 + wave, x + bw, y - poleH + 3 - wave * 0.6);
    ctx.lineTo(x + bw - 3, y - poleH + bh * 0.5 + wave * 0.4);
    ctx.lineTo(x + bw, y - poleH + bh - wave * 0.4);
    ctx.quadraticCurveTo(x + bw * 0.5, y - poleH + bh + wave, x, y - poleH + bh - 1);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#fff4cf';
    ctx.font = `bold ${large ? 11 : 10}px "Microsoft YaHei", sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(char, x + bw * 0.46, y - poleH + bh * 0.52 + wave * 0.25);
    ctx.restore();
  }
}
