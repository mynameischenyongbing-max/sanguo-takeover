import type { Owner, UnitClass, VisualFaction } from '../types';
import { getVisualFactionColor } from '../data/factions';
import { BIOME_EFFECT_INFO, LANDMARK_INFO } from '../data/maps';
import {
  computeBorderExitGeometry,
  getBorderExitsForLevel,
} from '../data/worldMap';
import { getCityBuildPlotPos } from './City';
import {
  getBiomeAt,
  isPointInZone,
  sampleEdgeCurve,
  sampleRiverPolyline,
} from './RoadGeometry';
import { TerrainPainter } from './TerrainPainter';
import { BuildingPainter } from './BuildingPainter';
import { UnitPainter } from './UnitPainter';
import type { Game } from './Game';
import { Camera, HUD_TOP, STAGE_HEIGHT, STAGE_WIDTH, VIEW_HEIGHT } from './Camera';

export interface SquadMedallionVisual {
  owner: Owner;
  visualFaction: VisualFaction;
  cls: UnitClass;
  unitName: string;
  worldX: number;
  worldY: number;
  sx: number;
  sy: number;
  unitIds: number[];
  hpRatio: number;
  totalHp: number;
  totalMaxHp: number;
  unitMaxHp: number;
  atkMin: number;
  atkMax: number;
  armor: number;
  chargeAtk: number;
  armoryTier: 1 | 2 | 3;
  hasVeteranStar: boolean;
  hasArmorBadge: boolean;
  isSelected: boolean;
  isAlly: boolean;
  inCombat: boolean;
}

export interface DragDispatchPreview {
  fromWorldX: number;
  fromWorldY: number;
  toWorldX: number;
  toWorldY: number;
  unitCount: number;
  targetKind: 'attack' | 'friendly' | 'move';
}

export class MapRenderer {
  public mouseWorldX = 0;
  public mouseWorldY = 0;
  public mouseInBattlefield = false;
  /** 左键拖拽框选部队时的舞台坐标选框 */
  public selectionBox: { x1: number; y1: number; x2: number; y2: number } | null = null;
  /** 原版《城邦争霸》风格：从城池或兵团圆章拖出的立体渐变粗拱弧大箭头实时预览 */
  public dragDispatchPreview: DragDispatchPreview | null = null;
  /** 当前帧聚合出的全图兵团头顶圆章（供鼠标点击与直接拖拽改道命中检测） */
  public squadMedallions: SquadMedallionVisual[] = [];

  private terrainPainter = new TerrainPainter();
  private buildingPainter = new BuildingPainter();
  private unitPainter = new UnitPainter();

  public render(
    ctx: CanvasRenderingContext2D,
    game: Game,
    camera: Camera,
  ): void {
    ctx.clearRect(0, 0, STAGE_WIDTH, STAGE_HEIGHT);

    if (
      game.screen === 'menu' ||
      game.screen === 'campaign_select' ||
      game.screen === 'level_select' ||
      game.screen === 'ending'
    ) {
      this.drawMenuBackdrop(ctx, performance.now() * 0.001);
      return;
    }

    ctx.save();
    ctx.beginPath();
    ctx.rect(0, HUD_TOP, STAGE_WIDTH, VIEW_HEIGHT);
    ctx.clip();

    // 打击感微幅震屏（投石重击 / 城池倒塌 / 武将大招与法术）
    if (game.shakeIntensity > 0.1) {
      const sx = (Math.random() - 0.5) * game.shakeIntensity * 2;
      const sy = (Math.random() - 0.5) * game.shakeIntensity * 1.4;
      ctx.translate(sx, sy);
    }

    // 1. 预烘焙 2.5D 国风地貌 + 迂回古道 + 跨关驰道 + 拱形木桥 + 动态落花/水波/飞鸟
    this.terrainPainter.drawBackground(
      ctx,
      game.template,
      game.level.theme,
      camera,
      game.elapsed,
      game.level.id,
    );

    // 2. 已选部队的手动行军路线预览 & 鼠标调动目标旗标波纹 & 首关新手目标光圈
    this.drawTutorialHighlight(ctx, game, camera);
    this.drawSelectedUnitOrders(ctx, game, camera);
    this.drawCommandMarkers(ctx, game, camera);

    // 3. 持续区域技能（火烧连营 / 火船夜袭 / 冰封 / 借东风）
    this.drawZones(ctx, game, camera);

    // 4. 三国风格城邦建筑群、路旁守卫军饷宝箱、跨关官道界碑与驿旗、实体三槽建筑与高架箭楼
    for (const city of game.cities) {
      this.buildingPainter.drawCityOrTower(ctx, city, game, camera);
    }
    this.drawTreasures(ctx, game, camera);
    this.drawBorderExitSteles(ctx, game, camera);

    // 5. 按 Y 深度排序渲染三国服化道 Q 版单位、骑兵、器械与名将（含框选光环）
    const sortedUnits = [...game.units].sort((a, b) => a.y - b.y);
    for (const u of sortedUnits) {
      if (!u.isAlive) continue;
      this.unitPainter.drawUnit(ctx, u, camera, game.selectedUnitIds.has(u.id));
    }

    // 5.5 原版《城邦争霸》标志性头顶圆形兵团徽章 & 激战双剑交叉 ⚔ 标识
    this.buildAndDrawSquadMedallions(ctx, game, camera);

    // 6. 弹道（羽箭带尾迹、火球带光晕、巨石带旋转）
    this.drawProjectiles(ctx, game, camera);

    // 7. 刀光/枪刺/法术瞬间爆发特效
    this.drawVfx(ctx, game, camera);

    // 8. 粒子系统（金铁火花、碎石烟尘、阵亡卡通云团）
    this.drawParticles(ctx, game, camera);

    // 9. 浮动伤害 / 克制暴击飘字
    this.drawFloatingTexts(ctx, game, camera);

    // 10. 技能瞄准指示圈、拖拽渐变粗拱弧调兵大箭头 & 左键框选部队选框
    this.drawDragDispatchArrow(ctx, game, camera);
    this.drawTargetingOverlay(ctx, game, camera);
    this.drawSelectionBox(ctx);

    // 11. 大雾 / 瘟疫天气罩层
    if (game.events.fogRemaining > 0) {
      ctx.fillStyle = 'rgba(235, 240, 244, 0.28)';
      ctx.fillRect(0, HUD_TOP, STAGE_WIDTH, VIEW_HEIGHT);
    }
    if (game.events.plagueRemaining > 0) {
      ctx.fillStyle = 'rgba(110, 145, 70, 0.16)';
      ctx.fillRect(0, HUD_TOP, STAGE_WIDTH, VIEW_HEIGHT);
    }

    ctx.restore();

    // 11.5 战场悬停军情气泡（界碑共址 / 奇观据点 / 军饷宝箱 / 战区地貌加成）
    this.drawTacticalHoverTooltip(ctx, game, camera);

    // 12. 战场右下角迂回道路小地图
    this.drawMinimap(ctx, game, camera);
  }

  private drawMenuBackdrop(ctx: CanvasRenderingContext2D, t: number): void {
    const grad = ctx.createLinearGradient(0, 0, 0, STAGE_HEIGHT);
    grad.addColorStop(0, '#f5e7ca');
    grad.addColorStop(0.55, '#e8d2a4');
    grad.addColorStop(1, '#c6a76e');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, STAGE_WIDTH, STAGE_HEIGHT);

    // 远近双层青绿水墨群山
    ctx.fillStyle = 'rgba(68, 106, 92, 0.24)';
    ctx.beginPath();
    ctx.moveTo(0, 560);
    for (let x = 0; x <= STAGE_WIDTH; x += 64) {
      const y = 415 + Math.sin(x * 0.007 + 0.6) * 72 + Math.cos(x * 0.017) * 26;
      ctx.lineTo(x, y);
    }
    ctx.lineTo(STAGE_WIDTH, STAGE_HEIGHT);
    ctx.lineTo(0, STAGE_HEIGHT);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = 'rgba(54, 82, 68, 0.28)';
    ctx.beginPath();
    ctx.moveTo(0, 620);
    for (let x = 0; x <= STAGE_WIDTH; x += 64) {
      const y = 520 + Math.cos(x * 0.009) * 48 + Math.sin(x * 0.021) * 18;
      ctx.lineTo(x, y);
    }
    ctx.lineTo(STAGE_WIDTH, STAGE_HEIGHT);
    ctx.lineTo(0, STAGE_HEIGHT);
    ctx.closePath();
    ctx.fill();

    // 祥云流岚
    ctx.fillStyle = 'rgba(255, 250, 238, 0.42)';
    for (let i = 0; i < 6; i++) {
      const cx = ((i * 260 + t * (12 + i * 2)) % (STAGE_WIDTH + 220)) - 110;
      const cy = 92 + (i % 3) * 76;
      ctx.beginPath();
      ctx.ellipse(cx, cy, 82, 18, 0, 0, Math.PI * 2);
      ctx.ellipse(cx + 34, cy - 8, 52, 16, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  private drawTutorialHighlight(
    ctx: CanvasRenderingContext2D,
    game: Game,
    camera: Camera,
  ): void {
    const step = game.getTutorialStep();
    if (step !== 1 && step !== 3) return;
    const targetCity =
      step === 1 ? game.getCity('cap_a') : game.getCity('t1') ?? game.getCity('t2');
    if (!targetCity) return;

    const { sx, sy } = camera.worldToScreen(targetCity.x, targetCity.y);
    const pulse = (Math.sin(game.elapsed * 5.2) + 1) * 0.5;
    const r = 60 + pulse * 14;
    ctx.save();
    ctx.strokeStyle = `rgba(255, 226, 92, ${0.55 + pulse * 0.4})`;
    ctx.lineWidth = 3.6;
    ctx.setLineDash([10, 6]);
    ctx.lineDashOffset = -game.elapsed * 30;
    ctx.beginPath();
    ctx.ellipse(sx, sy + 12, r, r * 0.52, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.restore();
  }

  private drawSelectedUnitOrders(
    ctx: CanvasRenderingContext2D,
    game: Game,
    camera: Camera,
  ): void {
    if (game.selectedUnitIds.size === 0) return;
    ctx.save();
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.setLineDash([8, 7]);
    ctx.lineDashOffset = -game.elapsed * 32;

    let rendered = 0;
    for (const u of game.units) {
      if (!u.isAlive || u.owner !== 'player' || !game.selectedUnitIds.has(u.id)) {
        continue;
      }
      if (u.orderMode !== 'move' || u.waypointIndex >= u.waypoints.length) continue;
      if (rendered >= 14) break;
      rendered++;

      const start = camera.worldToScreen(u.x, u.y);
      ctx.strokeStyle = u.isHero
        ? 'rgba(255, 224, 96, 0.85)'
        : 'rgba(104, 245, 168, 0.65)';
      ctx.lineWidth = u.isHero ? 2.8 : 2.0;
      ctx.beginPath();
      ctx.moveTo(start.sx, start.sy);
      for (let i = u.waypointIndex; i < u.waypoints.length; i++) {
        const p = camera.worldToScreen(u.waypoints[i].x, u.waypoints[i].y);
        ctx.lineTo(p.sx, p.sy);
      }
      ctx.stroke();

      const last = u.waypoints[u.waypoints.length - 1];
      const pe = camera.worldToScreen(last.x, last.y);
      ctx.fillStyle = u.isHero ? '#ffe066' : '#6effb0';
      ctx.beginPath();
      ctx.arc(pe.sx, pe.sy, u.isHero ? 4.2 : 3.0, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.setLineDash([]);
    ctx.restore();
  }

  private drawTreasures(
    ctx: CanvasRenderingContext2D,
    game: Game,
    camera: Camera,
  ): void {
    for (const chest of game.treasures) {
      if (chest.opened) continue;
      const { sx, sy } = camera.worldToScreen(chest.def.x, chest.def.y);
      if (
        sx < -80 ||
        sx > STAGE_WIDTH + 80 ||
        sy < HUD_TOP - 80 ||
        sy > HUD_TOP + VIEW_HEIGHT + 80
      ) {
        continue;
      }

      const guarded = game.units.some(
        (u) => u.isAlive && u.isGarrison && u.homeCityId === chest.def.id,
      );
      const pulse = 0.72 + Math.sin(game.elapsed * 5.2) * 0.28;
      const rewardCol =
        chest.def.rewardType === 'gold'
          ? '#ffd84d'
          : chest.def.rewardType === 'food'
            ? '#7ef28d'
            : '#c692ff';
      const rewardTag =
        chest.def.rewardType === 'gold'
          ? `+${chest.def.amount}金`
          : chest.def.rewardType === 'food'
            ? `+${chest.def.amount}粮`
            : `+${chest.def.amount}策`;

      ctx.save();
      ctx.translate(sx, sy);

      // 地面金辉光圈
      ctx.fillStyle = guarded
        ? 'rgba(214, 72, 48, 0.16)'
        : `rgba(255, 224, 96, ${0.28 * pulse})`;
      ctx.strokeStyle = guarded ? 'rgba(235, 84, 58, 0.78)' : rewardCol;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.ellipse(0, 4, 24, 10, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // 手绘木质包金军饷宝箱
      ctx.fillStyle = '#8b4e1e';
      ctx.strokeStyle = '#24140a';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.roundRect(-14, -13, 28, 19, 4);
      ctx.fill();
      ctx.stroke();

      // 箱盖高亮与金箍铁扣
      ctx.fillStyle = '#b96d2c';
      ctx.fillRect(-13, -12, 26, 7);
      ctx.fillStyle = '#f5cc4a';
      ctx.fillRect(-14, -6, 28, 3);
      ctx.fillRect(-3.5, -8, 7, 7);
      ctx.strokeRect(-3.5, -8, 7, 7);

      // 宝箱上方状态铭牌（红盾=守卫看守，金标=可直接拾取）
      const label = `${chest.def.label} ${rewardTag}`;
      ctx.font = 'bold 10.5px "Microsoft YaHei", sans-serif';
      const tw = ctx.measureText(label).width;
      ctx.fillStyle = 'rgba(34, 22, 12, 0.9)';
      ctx.strokeStyle = guarded ? '#e85d44' : rewardCol;
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.roundRect(-tw / 2 - 7, -33, tw + 14, 16, 5);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = guarded ? '#ffd4c8' : '#fff7d2';
      ctx.textAlign = 'center';
      ctx.fillText(label, 0, -21.5);
      ctx.restore();
    }
  }

  /**
   * 绘制跨关古驿道的官道木牌界碑、已收复邻域己方驿旗 & 开局驰道运粮光流
   */
  private drawBorderExitSteles(
    ctx: CanvasRenderingContext2D,
    game: Game,
    camera: Camera,
  ): void {
    const exits = getBorderExitsForLevel(game.level.id);
    if (exits.length === 0) return;

    const W = game.template.worldWidth;
    const H = game.template.worldHeight;
    const playerCol = getVisualFactionColor(game.playerFaction);

    for (const exit of exits) {
      const node = game.getCity(exit.fromNodeId);
      if (!node) continue;
      const geom = computeBorderExitGeometry(node.x, node.y, exit.dx, exit.dy, W, H);
      const conquered = (game.save.stars[exit.targetLevelId] ?? 0) >= 1;

      // 开局前 4.8 秒：已收复邻域的贯通官道上呈现「驰道运粮金辉光流」驶向己方城池！
      if (conquered && game.elapsed >= 0.05 && game.elapsed <= 4.8 && geom.points.length >= 2) {
        const pts = geom.points;
        ctx.save();
        for (let k = 0; k < 3; k++) {
          const progress = ((game.elapsed * 0.55 + k * 0.33) % 1);
          // 从地图外缘向城池内流动
          const rawIdx = (1 - progress) * (pts.length - 1);
          const i0 = Math.floor(rawIdx);
          const i1 = Math.min(pts.length - 1, i0 + 1);
          const frac = rawIdx - i0;
          const wx = pts[i0].x + (pts[i1].x - pts[i0].x) * frac;
          const wy = pts[i0].y + (pts[i1].y - pts[i0].y) * frac;
          const { sx, sy } = camera.worldToScreen(wx, wy);
          const fade = Math.min(1, (4.8 - game.elapsed) * 0.9);
          ctx.globalAlpha = 0.85 * fade;
          ctx.fillStyle = '#ffe56b';
          ctx.beginPath();
          ctx.arc(sx, sy, 4.6, 0, Math.PI * 2);
          ctx.fill();
          ctx.strokeStyle = 'rgba(255, 245, 192, 0.65)';
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.arc(sx, sy, 8.5, 0, Math.PI * 2);
          ctx.stroke();
        }
        ctx.restore();
      }

      const { sx, sy } = camera.worldToScreen(geom.steleX, geom.steleY);
      if (
        sx < -90 ||
        sx > STAGE_WIDTH + 90 ||
        sy < HUD_TOP - 60 ||
        sy > HUD_TOP + VIEW_HEIGHT + 60
      ) {
        continue;
      }

      ctx.save();
      ctx.translate(sx, sy);

      // 界碑底座与石阶阴影
      ctx.fillStyle = 'rgba(28, 18, 10, 0.32)';
      ctx.beginPath();
      ctx.ellipse(0, 6, 16, 6, 0, 0, Math.PI * 2);
      ctx.fill();

      // 木质官道立柱
      ctx.fillStyle = '#6c4221';
      ctx.strokeStyle = '#24140a';
      ctx.lineWidth = 1.6;
      ctx.fillRect(-3, -24, 6, 29);
      ctx.strokeRect(-3, -24, 6, 29);

      // 已收复邻域：插一面迎风招展的己方驰道驿旗 + 暖灯；未收复：前线斥候小烽火盆
      if (conquered) {
        const wave = Math.sin(game.elapsed * 5.2 + geom.steleX * 0.05) * 2.5;
        ctx.fillStyle = playerCol;
        ctx.beginPath();
        ctx.moveTo(3, -24);
        ctx.quadraticCurveTo(11, -22 + wave, 18, -19 + wave * 0.6);
        ctx.lineTo(3, -14);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
      } else {
        // 小烽火盆提示敌占前线
        ctx.fillStyle = '#3a2b28';
        ctx.beginPath();
        ctx.arc(12, 1, 5.2, 0, Math.PI);
        ctx.fill();
        const flameH = 6 + Math.sin(game.elapsed * 9 + geom.steleY) * 2;
        ctx.fillStyle = exit.targetBiome === 'ruins' ? '#ba6aff' : '#ff7b29';
        ctx.beginPath();
        ctx.moveTo(8, 0);
        ctx.quadraticCurveTo(12, -flameH - 4, 16, 0);
        ctx.closePath();
        ctx.fill();
      }

      // 横向木牌路标
      const text = `${exit.crossCampaign ? '✦ ' : ''}${exit.signLabel}`;
      ctx.font = 'bold 10.5px "Microsoft YaHei", sans-serif';
      const tw = ctx.measureText(text).width;
      const bw = Math.max(54, tw + 14);
      ctx.fillStyle = conquered ? 'rgba(38, 28, 14, 0.9)' : 'rgba(42, 26, 20, 0.86)';
      ctx.strokeStyle = conquered ? '#f2c94c' : exit.crossCampaign ? '#e0a24b' : '#b58d58';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.roundRect(-bw * 0.5, -38, bw, 17, 4);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = conquered ? '#fff3bd' : '#f2dfc0';
      ctx.textAlign = 'center';
      ctx.fillText(text, 0, -26);
      ctx.restore();
    }
  }

  /**
   * 战场悬停军情气泡（无遮挡展示跨关界碑共址、奇观据点、宝箱与局部战区地貌加成）
   */
  private drawTacticalHoverTooltip(
    ctx: CanvasRenderingContext2D,
    game: Game,
    camera: Camera,
  ): void {
    if (!this.mouseInBattlefield || this.selectionBox || game.targeting) return;
    if (game.screen !== 'playing') return;

    const mx = this.mouseWorldX;
    const my = this.mouseWorldY;
    const mouseScr = camera.worldToScreen(mx, my);
    const W = game.template.worldWidth;
    const H = game.template.worldHeight;

    let title = '';
    let line1 = '';
    let line2 = '';
    let accent = '#d4a017';

    // 0. 头顶兵团圆章悬停：直接展示原版《城邦争霸》双榜单同款「单体/小队血量 + 伤害区间 + 冲锋爆发 + 军械阶数/老兵★」
    for (let i = this.squadMedallions.length - 1; i >= 0; i--) {
      const m = this.squadMedallions[i];
      if (Math.hypot(mouseScr.sx - m.sx, mouseScr.sy - m.sy) <= 18) {
        const roman = m.armoryTier === 3 ? 'Ⅲ' : m.armoryTier === 2 ? 'Ⅱ' : 'Ⅰ';
        const vetTag = m.hasVeteranStar ? ' ★百战精锐' : '';
        const sideTag =
          m.owner === 'player'
            ? '我军'
            : m.isAlly
              ? '盟军'
              : '敌军';
        title = `${sideTag}·${m.unitName}${m.unitIds.length > 1 ? ` ×${m.unitIds.length}` : ''}${vetTag}${m.cls !== 'hero' ? ` [${roman}阶]` : ''}`;
        line1 =
          m.unitIds.length > 1
            ? `小队血量：${Math.ceil(m.totalHp)} / ${Math.ceil(m.totalMaxHp)}（单体血量 ${m.unitMaxHp} · 护甲 ${m.armor}）`
            : `单体血量：${Math.ceil(m.totalHp)} / ${Math.ceil(m.totalMaxHp)}（护甲 ${m.armor}）`;
        const chargePart =
          m.chargeAtk > 0
            ? ` ｜ ${m.cls === 'spear' ? '迎锋首刺' : '冲锋攻击'}：${m.chargeAtk}`
            : '';
        line2 = `伤害区间：${m.atkMin}–${m.atkMax}（均伤 ${((m.atkMin + m.atkMax) * 0.5).toFixed(1)}）${chargePart}`;
        accent =
          m.owner === 'player'
            ? '#65f0a3'
            : m.isAlly
              ? '#6dffcb'
              : '#ff8566';
        break;
      }
    }

    // 1. 跨关官道界碑（优先展示共址彩蛋与驰道补给状态）
    if (!title) {
      for (const exit of getBorderExitsForLevel(game.level.id)) {
        const node = game.getCity(exit.fromNodeId);
        if (!node) continue;
        const geom = computeBorderExitGeometry(node.x, node.y, exit.dx, exit.dy, W, H);
        if (Math.hypot(mx - geom.steleX, my - (geom.steleY - 16)) <= 36) {
          const conquered = (game.save.stars[exit.targetLevelId] ?? 0) >= 1;
          title = `${exit.crossCampaign ? '✦ 跨国共址 · ' : '🛣 官道驰道 · '}${exit.roadName}`;
          line1 = `通往「${exit.targetLevelName}」(${exit.targetRegionName}) ｜ ${exit.sharedStrongholdText}`;
          line2 = conquered
            ? '✓ 邻域已收复：本局开局驰道粮饷补给已生效（+25金 +15粮）'
            : '⚔ 邻域尚未收复：通关该关后将点亮己方驿旗并打通后勤增援';
          accent = conquered ? '#5ae68d' : '#f0b84a';
          break;
        }
      }
    }

    // 1.5 城周「⚒ 木牌建造桩」悬停说明
    if (!title) {
      for (const c of game.cities) {
        if (c.type !== 'town' || c.isRuins || c.owner !== 'player') continue;
        for (let idx = 0; idx < 3; idx++) {
          const p = getCityBuildPlotPos(c, idx, W, H);
          if (Math.hypot(mx - p.x, my - p.y) <= 24) {
            const sl = c.slots[idx];
            if (!sl) {
              title = `⚒ 城建木牌桩 · ${c.name ?? '城镇'}（空地 #${idx + 1}）`;
              line1 = '点击木牌兴建：🌾农庄(+8兵/+4粮) · ⛏矿坊(+4金) · 🗿石碑(+2策)';
              line2 = '快捷键：Z 农庄 / X 矿坊 / V 石碑（建 2 座石碑破封天火禁咒）';
              accent = '#f4b942';
            } else {
              const bName =
                sl.type === 'farm'
                  ? '🌾 屯田农庄（人口上限+8，粮草+4/s）'
                  : sl.type === 'market'
                    ? '⛏ 铸币矿坊（金币产出+4/s）'
                    : '🗿 祈禳石碑（计谋回复+2/s，聚法破封奇门禁咒）';
              title = `${bName}`;
              line1 =
                sl.buildRemaining > 0
                  ? `工匠正在营造中，剩余 ${sl.buildRemaining.toFixed(1)} 秒完工`
                  : `归属：${c.name ?? '己方城镇'} ｜ 运转正常`;
              accent = '#66e396';
            }
            break;
          }
        }
        if (title) break;
      }
    }

    // 2. 未开启的路旁军饷宝箱
    if (!title) {
      for (const chest of game.treasures) {
        if (chest.opened) continue;
        if (Math.hypot(mx - chest.def.x, my - chest.def.y) <= 30) {
          const guards = game.units.filter(
            (u) => u.isAlive && u.isGarrison && u.homeCityId === chest.def.id,
          ).length;
          const rw =
            chest.def.rewardType === 'gold'
              ? `+${chest.def.amount} 金币`
              : chest.def.rewardType === 'food'
                ? `+${chest.def.amount} 粮草`
                : `+${chest.def.amount} 计谋`;
          title = `💰 军饷宝箱 · ${chest.def.label}（${rw}）`;
          line1 =
            guards > 0
              ? `当前有 ${guards} 名守卫看守，消灭守卫后任意部队靠近即可开启`
              : '守卫已肃清！派遣任意部队走近即可立即拾取宝箱奖励';
          accent = '#ffd84d';
          break;
        }
      }
    }

    // 3. 奇观城池据点
    if (!title) {
      for (const c of game.cities) {
        if (c.type !== 'town' || !c.landmark || c.isRuins) continue;
        if (Math.hypot(mx - c.x, my - c.y) <= 44) {
          const info = LANDMARK_INFO[c.landmark];
          title = `${info.icon} ${c.name} · ${info.name}`;
          line1 = info.desc;
          const biome = getBiomeAt(game.template, c.x, c.y);
          line2 = `所处地貌：${BIOME_EFFECT_INFO[biome].name}（${BIOME_EFFECT_INFO[biome].desc}）`;
          accent = info.color;
          break;
        }
      }
    }

    // 4. 局部空旷战区
    if (!title && game.template.clearings) {
      const nearCity = game.cities.some(
        (c) => c.type !== 'tower_slot' && Math.hypot(mx - c.x, my - c.y) <= 58,
      );
      if (!nearCity) {
        for (const cl of game.template.clearings) {
          if (cl.label && isPointInZone(mx, my, cl, 0.78)) {
            const biome = getBiomeAt(game.template, cl.x, cl.y);
            title = `⚔ 宽阔战区 · ${cl.label}`;
            line1 = '可在此展开宽阵包抄、拉扯拉弓与多兵种会战';
            line2 = `地貌效果：${BIOME_EFFECT_INFO[biome].name} — ${BIOME_EFFECT_INFO[biome].desc}`;
            accent = '#e6c57a';
            break;
          }
        }
      }
    }

    if (!title) return;

    const { sx, sy } = camera.worldToScreen(mx, my);
    ctx.save();
    ctx.font = 'bold 12px "Microsoft YaHei", sans-serif';
    const w0 = ctx.measureText(title).width;
    ctx.font = '11px "Microsoft YaHei", sans-serif';
    const w1 = ctx.measureText(line1).width;
    const w2 = line2 ? ctx.measureText(line2).width : 0;
    const boxW = Math.min(540, Math.max(w0, w1, w2) + 26);
    const boxH = line2 ? 60 : 44;

    let bx = sx + 16;
    let by = sy - boxH - 12;
    if (bx + boxW > STAGE_WIDTH - 14) bx = sx - boxW - 16;
    if (bx < 12) bx = 12;
    if (by < HUD_TOP + 8) by = sy + 18;
    // 避让右下角小地图
    const mm = this.getMinimapRect();
    if (bx + boxW > mm.x - 8 && by + boxH > mm.y - 8) {
      by = mm.y - boxH - 10;
    }

    ctx.fillStyle = 'rgba(28, 19, 12, 0.92)';
    ctx.strokeStyle = accent;
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.roundRect(bx, by, boxW, boxH, 8);
    ctx.fill();
    ctx.stroke();

    const maxTextW = boxW - 22;
    ctx.textAlign = 'left';
    ctx.fillStyle = '#ffe9a3';
    ctx.font = 'bold 12px "Microsoft YaHei", sans-serif';
    ctx.fillText(title, bx + 11, by + 17, maxTextW);

    ctx.fillStyle = '#f3e7ce';
    ctx.font = '11px "Microsoft YaHei", sans-serif';
    ctx.fillText(line1, bx + 11, by + 34, maxTextW);
    if (line2) {
      ctx.fillStyle = '#c8e6c9';
      ctx.fillText(line2, bx + 11, by + 50, maxTextW);
    }
    ctx.restore();
  }

  private drawCommandMarkers(
    ctx: CanvasRenderingContext2D,
    game: Game,
    camera: Camera,
  ): void {
    for (const m of game.commandMarkers) {
      const { sx, sy } = camera.worldToScreen(m.x, m.y);
      const t = Math.min(1, m.elapsed / m.duration);
      const alpha = 1 - t;
      const col =
        m.kind === 'attack'
          ? '#ff5b4d'
          : m.kind === 'city'
            ? '#ffe066'
            : '#6affb4';
      ctx.save();
      ctx.globalAlpha = alpha;

      // 致敬原版《城邦争霸》绿→蓝→橙红渐变立体粗抛物线军令光弧！
      if (m.fromX !== undefined && m.fromY !== undefined) {
        const start = camera.worldToScreen(m.fromX, m.fromY);
        const dist = Math.hypot(sx - start.sx, sy - start.sy);
        if (dist > 32) {
          this.paintParabolicCommandRibbon(
            ctx,
            start.sx,
            start.sy,
            sx,
            sy,
            m.kind === 'attack',
            0.88 * alpha,
          );
        }
      }

      ctx.strokeStyle = col;
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.ellipse(sx, sy, 10 + t * 24, (10 + t * 24) * 0.48, 0, 0, Math.PI * 2);
      ctx.stroke();

      // 小号令旗帜（落下弹跳提示）
      const dropY = (1 - Math.min(1, t * 3.5)) * 14;
      ctx.strokeStyle = '#2b1e14';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(sx, sy - dropY);
      ctx.lineTo(sx, sy - 20 - dropY);
      ctx.stroke();
      ctx.fillStyle = col;
      ctx.beginPath();
      ctx.moveTo(sx, sy - 20 - dropY);
      ctx.lineTo(sx + 13, sy - 15 - dropY);
      ctx.lineTo(sx, sy - 10 - dropY);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }
  }

  public findPlayerMedallionAtScreen(
    sx: number,
    sy: number,
    radius = 22,
  ): SquadMedallionVisual | null {
    for (let i = this.squadMedallions.length - 1; i >= 0; i--) {
      const m = this.squadMedallions[i];
      if (m.owner !== 'player') continue;
      if (Math.hypot(m.sx - sx, m.sy - sy) <= radius) {
        return m;
      }
    }
    return null;
  }

  /**
   * 聚合邻近同兵种部队并渲染原版《城邦争霸》风格头顶圆形兵种徽章（带环形血量条、人数角标、蓝盾与激战双剑 ⚔）
   */
  private buildAndDrawSquadMedallions(
    ctx: CanvasRenderingContext2D,
    game: Game,
    camera: Camera,
  ): void {
    this.squadMedallions = [];
    const used = new Set<number>();
    const hasArmorDecree = (game.save.decrees?.mil_armor ?? 0) >= 1;

    for (const u of game.units) {
      if (!u.isAlive || u.owner === 'neutral' || u.isSleeping || used.has(u.id)) {
        continue;
      }
      if (u.isGarrison && (u.owner === 'enemy' || u.owner === 'enemy2') && !u.inCombat) {
        continue;
      }

      const group = [u];
      used.add(u.id);
      if (!u.isHero && !u.isBoss) {
        for (const other of game.units) {
          if (
            !other.isAlive ||
            used.has(other.id) ||
            other.owner !== u.owner ||
            other.isHero ||
            other.isBoss ||
            other.def.cls !== u.def.cls
          ) {
            continue;
          }
          if (Math.hypot(other.x - u.x, other.y - u.y) <= 52) {
            group.push(other);
            used.add(other.id);
          }
        }
      }

      let sumX = 0;
      let sumY = 0;
      let minY = Infinity;
      let sumHp = 0;
      let sumMaxHp = 0;
      let anySelected = false;
      let anyCombat = false;
      let anyShield = false;
      let anyVeteran = false;
      let maxTier: 1 | 2 | 3 = 1;
      for (const m of group) {
        sumX += m.x;
        sumY += m.y;
        if (m.y < minY) minY = m.y;
        sumHp += m.hp;
        sumMaxHp += m.maxHp;
        if (game.selectedUnitIds.has(m.id)) anySelected = true;
        if (m.inCombat) anyCombat = true;
        if (m.shieldRemaining > 0 || m.armor >= 28 || m.armoryTier >= 3) {
          anyShield = true;
        }
        if (m.isVeteran) anyVeteran = true;
        if (m.armoryTier > maxTier) maxTier = m.armoryTier;
      }

      const wx = sumX / group.length;
      const wy = sumY / group.length;
      const headOffset = u.isBoss ? 82 : u.isHero ? 70 : u.def.cls === 'cav' || u.def.cls === 'siege' ? 58 : 50;
      const scr = camera.worldToScreen(wx, minY);
      const msx = scr.sx;
      const msy = scr.sy - headOffset;

      const isAlly =
        u.owner === 'enemy2' && !game.isHostile('player', 'enemy2');

      const rep = group.find((g) => g.isVeteran) ?? group[0];
      const hasCharge =
        !rep.isHero &&
        !rep.isBoss &&
        (rep.def.cls === 'cav' ||
          rep.def.id === 'wei_unique' ||
          rep.def.cls === 'spear');
      const chargeMult = hasCharge
        ? (rep.def.chargeMult ?? 1.65) + rep.chargeBonus
        : 0;
      const chargeAtk = hasCharge ? Math.round(rep.atk * chargeMult) : 0;

      const med: SquadMedallionVisual = {
        owner: u.owner,
        visualFaction: u.visualFaction,
        cls: u.isHero || u.isBoss ? 'hero' : u.def.cls,
        unitName: u.def.name,
        worldX: wx,
        worldY: wy,
        sx: msx,
        sy: msy,
        unitIds: group.map((g) => g.id),
        hpRatio: Math.max(0, Math.min(1, sumHp / Math.max(1, sumMaxHp))),
        totalHp: sumHp,
        totalMaxHp: sumMaxHp,
        unitMaxHp: rep.maxHp,
        atkMin: rep.atkMin,
        atkMax: rep.atkMax,
        armor: rep.armor,
        chargeAtk,
        armoryTier: maxTier,
        hasVeteranStar: anyVeteran,
        hasArmorBadge: anyShield || (u.owner === 'player' && hasArmorDecree),
        isSelected: anySelected,
        isAlly,
        inCombat: anyCombat,
      };
      this.squadMedallions.push(med);
    }

    // 双轮柔和排斥防重叠（保证主城同时驻扎 3–4 队不同兵种时各圆章角标清晰分明）
    for (let pass = 0; pass < 2; pass++) {
      for (let i = 0; i < this.squadMedallions.length; i++) {
        for (let j = i + 1; j < this.squadMedallions.length; j++) {
          const a = this.squadMedallions[i];
          const b = this.squadMedallions[j];
          const dx = b.sx - a.sx;
          const dy = b.sy - a.sy;
          const d = Math.hypot(dx, dy);
          if (d < 30 && d > 0.01) {
            const push = (30 - d) * 0.5;
            const nx = dx / d;
            const ny = dy / d;
            a.sx -= nx * push;
            a.sy -= ny * push;
            b.sx += nx * push;
            b.sy += ny * push;
          }
        }
      }
    }

    // 渲染每枚头顶兵团圆章
    for (const m of this.squadMedallions) {
      if (
        m.sx < -40 ||
        m.sx > STAGE_WIDTH + 40 ||
        m.sy < -40 ||
        m.sy > STAGE_HEIGHT + 40
      ) {
        continue;
      }

      const r = m.cls === 'hero' ? 14 : m.isSelected ? 13.5 : 12;
      const facCol = getVisualFactionColor(m.visualFaction);

      ctx.save();
      ctx.translate(m.sx, m.sy);

      // 选中脉冲金绿外环 / 盟军翡翠玉环
      if (m.isSelected) {
        ctx.strokeStyle = '#74ffba';
        ctx.lineWidth = 2.6;
        ctx.beginPath();
        ctx.arc(0, 0, r + 4, 0, Math.PI * 2);
        ctx.stroke();
      } else if (m.isAlly) {
        ctx.strokeStyle = '#6dffcb';
        ctx.lineWidth = 2;
        ctx.setLineDash([4, 3]);
        ctx.beginPath();
        ctx.arc(0, 0, r + 3.5, 0, Math.PI * 2);
        ctx.stroke();
        ctx.setLineDash([]);
      }

      // 圆章白边/金边底盘 + 势力内芯（升阶或晋升老兵★后升级为原版鎏金边框！）
      ctx.fillStyle = '#1f150d';
      ctx.beginPath();
      ctx.arc(0, 1.5, r + 2.2, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle =
        m.hasVeteranStar || m.armoryTier >= 3
          ? '#ffd85e'
          : m.armoryTier === 2
            ? '#e8eef7'
            : '#fff9ec';
      ctx.beginPath();
      ctx.arc(0, 0, r + 1.6, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = facCol;
      ctx.beginPath();
      ctx.arc(0, 0, r - 1.4, 0, Math.PI * 2);
      ctx.fill();

      // 360° 环形血量弧条
      if (m.hpRatio < 0.995) {
        ctx.strokeStyle =
          m.hpRatio > 0.55 ? '#5ef28d' : m.hpRatio > 0.28 ? '#ffd24c' : '#ff4e3d';
        ctx.lineWidth = 2.6;
        ctx.beginPath();
        ctx.arc(
          0,
          0,
          r + 0.4,
          -Math.PI / 2,
          -Math.PI / 2 + Math.PI * 2 * m.hpRatio,
        );
        ctx.stroke();
      }

      // 圆形内部清晰手绘兵器图标
      this.drawSquadClassGlyph(ctx, m.cls);

      // 左下角原版护甲小蓝盾角标（对齐双视频蓝盾位置！）
      if (m.hasArmorBadge) {
        ctx.save();
        ctx.translate(-r + 1, r - 2);
        ctx.fillStyle = '#3da5ff';
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 1.1;
        ctx.beginPath();
        ctx.moveTo(0, -4.5);
        ctx.lineTo(4.2, -2.5);
        ctx.lineTo(3.4, 2.2);
        ctx.lineTo(0, 4.8);
        ctx.lineTo(-3.4, 2.2);
        ctx.lineTo(-4.2, -2.5);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        ctx.restore();
      }

      // 左上角军械锻造阶数微章（Ⅱ / Ⅲ）
      if (m.armoryTier >= 2 && m.cls !== 'hero') {
        ctx.save();
        ctx.translate(-r + 1, -r + 2);
        ctx.fillStyle = m.armoryTier === 3 ? '#b87414' : '#255e9c';
        ctx.strokeStyle = '#fff5d1';
        ctx.lineWidth = 1.05;
        ctx.beginPath();
        ctx.arc(0, 0, 5.2, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#ffffff';
        ctx.font = '900 7.5px "Microsoft YaHei", sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(m.armoryTier === 3 ? 'Ⅲ' : 'Ⅱ', 0, 0.3);
        ctx.restore();
      }

      // 右上角原版《城邦争霸》巅峰伤害视频同款：璀璨六芒老兵大金星 ★！
      if (m.hasVeteranStar) {
        ctx.save();
        ctx.translate(r - 0.5, -r + 1);
        ctx.fillStyle = '#ffe44d';
        ctx.strokeStyle = '#4a2605';
        ctx.lineWidth = 1.25;
        ctx.beginPath();
        const spikes = 6;
        const outerR = 6.8;
        const innerR = 3.0;
        for (let s = 0; s < spikes * 2; s++) {
          const rad = s % 2 === 0 ? outerR : innerR;
          const ang = (s * Math.PI) / spikes - Math.PI / 2;
          const px = Math.cos(ang) * rad;
          const py = Math.sin(ang) * rad;
          if (s === 0) ctx.moveTo(px, py);
          else ctx.lineTo(px, py);
        }
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#fffde6';
        ctx.beginPath();
        ctx.arc(0, 0, 1.8, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }

      // 右下角小队人数胶囊 (×N) 或盟军「盟」角标
      if (m.unitIds.length > 1) {
        ctx.fillStyle = '#24150a';
        ctx.strokeStyle = '#ffe58f';
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.arc(r - 1, r - 2, 6.6, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#fff5cc';
        ctx.font = '900 8.5px "Microsoft YaHei", sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(`${m.unitIds.length}`, r - 1, r - 1.5);
      } else if (m.isAlly) {
        ctx.fillStyle = '#145c43';
        ctx.strokeStyle = '#9effd6';
        ctx.lineWidth = 1.1;
        ctx.beginPath();
        ctx.arc(r - 1, r - 2, 6.8, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#eafff5';
        ctx.font = '900 8px "Microsoft YaHei", sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('盟', r - 1, r - 1.5);
      }

      // 激战双剑交叉 ⚔ 顶部微闪标志
      if (m.inCombat && m.owner === 'player') {
        const pulse = 0.8 + Math.sin(game.elapsed * 10) * 0.2;
        ctx.save();
        ctx.translate(0, -r - 8);
        ctx.scale(pulse, pulse);
        ctx.font = '900 11px "Microsoft YaHei", sans-serif';
        ctx.textAlign = 'center';
        ctx.fillStyle = '#ffe259';
        ctx.strokeStyle = '#3b1508';
        ctx.lineWidth = 2.4;
        ctx.strokeText('⚔', 0, 0);
        ctx.fillText('⚔', 0, 0);
        ctx.restore();
      }

      ctx.restore();
    }
  }

  private drawSquadClassGlyph(ctx: CanvasRenderingContext2D, cls: UnitClass): void {
    ctx.save();
    ctx.strokeStyle = '#fffaf0';
    ctx.fillStyle = '#fffaf0';
    ctx.lineWidth = 1.8;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    switch (cls) {
      case 'shield':
      case 'militia':
        // 刀剑斜交
        ctx.beginPath();
        ctx.moveTo(-4.5, 4.5);
        ctx.lineTo(4.8, -4.8);
        ctx.moveTo(1.5, -4.8);
        ctx.lineTo(4.8, -4.8);
        ctx.lineTo(4.8, -1.5);
        ctx.moveTo(-4.5, 1.2);
        ctx.lineTo(-1.2, 4.5);
        ctx.stroke();
        break;
      case 'spear':
        // 寒芒长枪
        ctx.beginPath();
        ctx.moveTo(-5, 5);
        ctx.lineTo(5, -5);
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(5.5, -5.5);
        ctx.lineTo(1.2, -4.2);
        ctx.lineTo(4.2, -1.2);
        ctx.closePath();
        ctx.fill();
        break;
      case 'bow':
        // 弯弓搭箭
        ctx.beginPath();
        ctx.arc(-1.5, 0, 5.5, -Math.PI * 0.42, Math.PI * 0.42);
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(-4.5, 0);
        ctx.lineTo(5.5, 0);
        ctx.moveTo(3, -2.5);
        ctx.lineTo(5.5, 0);
        ctx.lineTo(3, 2.5);
        ctx.stroke();
        break;
      case 'cav':
      case 'unique':
        // 铁骑飞翼勋章
        ctx.beginPath();
        ctx.moveTo(-5, 4);
        ctx.lineTo(-2, -4.5);
        ctx.lineTo(3.5, -5);
        ctx.lineTo(5.2, -1.5);
        ctx.lineTo(2, 0.5);
        ctx.lineTo(3.5, 4.5);
        ctx.closePath();
        ctx.fill();
        break;
      case 'mage':
        // 奇门星芒法印
        ctx.beginPath();
        ctx.moveTo(0, -5.8);
        ctx.lineTo(1.8, -1.8);
        ctx.lineTo(5.8, 0);
        ctx.lineTo(1.8, 1.8);
        ctx.lineTo(0, 5.8);
        ctx.lineTo(-1.8, 1.8);
        ctx.lineTo(-5.8, 0);
        ctx.lineTo(-1.8, -1.8);
        ctx.closePath();
        ctx.fill();
        break;
      case 'siege':
        // 攻城发石重轮
        ctx.beginPath();
        ctx.arc(0, 1, 4.6, 0, Math.PI * 2);
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(-4, -4.5);
        ctx.lineTo(4.5, -2);
        ctx.stroke();
        break;
      case 'hero':
        // 将帅王冠星徽
        ctx.fillStyle = '#ffe56b';
        ctx.beginPath();
        ctx.moveTo(-5.5, 4);
        ctx.lineTo(-5, -3);
        ctx.lineTo(-1.8, 0.5);
        ctx.lineTo(0, -5);
        ctx.lineTo(1.8, 0.5);
        ctx.lineTo(5, -3);
        ctx.lineTo(5.5, 4);
        ctx.closePath();
        ctx.fill();
        break;
      default:
        break;
    }
    ctx.restore();
  }

  /**
   * 实时绘制原版《城邦争霸》绿→天蓝→金红渐变立体粗拱弧拖拽大箭头 + 目标双剑交叉 ⚔ 准星
   */
  private drawDragDispatchArrow(
    ctx: CanvasRenderingContext2D,
    game: Game,
    camera: Camera,
  ): void {
    const d = this.dragDispatchPreview;
    if (!d) return;
    const start = camera.worldToScreen(d.fromWorldX, d.fromWorldY);
    const end = camera.worldToScreen(d.toWorldX, d.toWorldY);
    const dist = Math.hypot(end.sx - start.sx, end.sy - start.sy);
    if (dist < 16) return;

    const isAttack = d.targetKind === 'attack';
    this.paintParabolicCommandRibbon(
      ctx,
      start.sx,
      start.sy,
      end.sx,
      end.sy,
      isAttack,
      0.95,
    );

    // 落点准星：敌对目标浮现大号双剑交叉 ⚔ 红金靶圈；行军/驻城浮现翠绿军旗靶圈
    const pulse = 0.88 + Math.sin(game.elapsed * 9) * 0.12;
    ctx.save();
    ctx.translate(end.sx, end.sy);
    ctx.strokeStyle = isAttack ? '#ff4d3b' : '#58f29c';
    ctx.fillStyle = isAttack ? 'rgba(255, 68, 52, 0.18)' : 'rgba(84, 242, 154, 0.18)';
    ctx.lineWidth = 2.8;
    ctx.beginPath();
    ctx.ellipse(0, 0, 26 * pulse, 13 * pulse, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    ctx.font = '900 20px "Microsoft YaHei", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.lineWidth = 3.5;
    ctx.strokeStyle = '#241108';
    ctx.fillStyle = isAttack ? '#ffe266' : '#9effc8';
    const icon = isAttack ? '⚔' : '⚑';
    ctx.strokeText(icon, 0, -14);
    ctx.fillText(icon, 0, -14);

    if (d.unitCount > 0) {
      const badge = `出兵 ${d.unitCount}`;
      ctx.font = 'bold 11px "Microsoft YaHei", sans-serif';
      const tw = ctx.measureText(badge).width;
      ctx.fillStyle = 'rgba(28, 18, 10, 0.9)';
      ctx.strokeStyle = isAttack ? '#ff7b54' : '#65f0a3';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.roundRect(-tw / 2 - 7, 13, tw + 14, 17, 5);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#fff5d6';
      ctx.fillText(badge, 0, 21.5);
    }
    ctx.restore();
  }

  /**
   * 绘制带地面投影的原版《城邦争霸》渐变立体粗拱弧大箭头带
   */
  private paintParabolicCommandRibbon(
    ctx: CanvasRenderingContext2D,
    x0: number,
    y0: number,
    x1: number,
    y1: number,
    isAttack: boolean,
    alpha: number,
  ): void {
    const dist = Math.hypot(x1 - x0, y1 - y0);
    const lift = Math.min(135, Math.max(38, dist * 0.27));
    const cx = (x0 + x1) * 0.5;
    const cy = Math.min(y0, y1) - lift;

    ctx.save();
    ctx.globalAlpha = alpha;

    // 1. 地面柔和投射暗影
    ctx.strokeStyle = 'rgba(24, 16, 10, 0.28)';
    ctx.lineWidth = 8;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(x0, y0 + 6);
    ctx.quadraticCurveTo((x0 + x1) * 0.5, (y0 + y1) * 0.5 + 10, x1, y1 + 4);
    ctx.stroke();

    // 2. 采样立体渐变宽带 + 末端三角箭头
    const steps = 20;
    const leftPts: Array<{ x: number; y: number }> = [];
    const rightPts: Array<{ x: number; y: number }> = [];
    const neckStep = steps - 3;

    const sampleAt = (t: number) => {
      const inv = 1 - t;
      return {
        x: inv * inv * x0 + 2 * inv * t * cx + t * t * x1,
        y: inv * inv * y0 + 2 * inv * t * cy + t * t * y1,
      };
    };

    for (let i = 0; i <= neckStep; i++) {
      const t = i / steps;
      const p = sampleAt(t);
      const pNext = sampleAt(Math.min(1, t + 0.03));
      const dx = pNext.x - p.x;
      const dy = pNext.y - p.y;
      const len = Math.max(1e-3, Math.hypot(dx, dy));
      const nx = -dy / len;
      const ny = dx / len;
      const hw = 3.2 + t * 5.6;
      leftPts.push({ x: p.x + nx * hw, y: p.y + ny * hw });
      rightPts.push({ x: p.x - nx * hw, y: p.y - ny * hw });
    }

    const pNeck = sampleAt(neckStep / steps);
    const tipDx = x1 - pNeck.x;
    const tipDy = y1 - pNeck.y;
    const tipLen = Math.max(1e-3, Math.hypot(tipDx, tipDy));
    const tnx = -tipDy / tipLen;
    const tny = tipDx / tipLen;
    const headHalfW = 16.5;

    const grad = ctx.createLinearGradient(x0, y0, x1, y1);
    grad.addColorStop(0, '#5ef08e');
    grad.addColorStop(0.45, '#4fc3f7');
    grad.addColorStop(0.78, isAttack ? '#ffa726' : '#81e6b8');
    grad.addColorStop(1, isAttack ? '#ff4436' : '#ffd859');

    ctx.fillStyle = grad;
    ctx.strokeStyle = '#24140a';
    ctx.lineWidth = 2.2;
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(leftPts[0].x, leftPts[0].y);
    for (let i = 1; i < leftPts.length; i++) {
      ctx.lineTo(leftPts[i].x, leftPts[i].y);
    }
    ctx.lineTo(pNeck.x + tnx * headHalfW, pNeck.y + tny * headHalfW);
    ctx.lineTo(x1, y1);
    ctx.lineTo(pNeck.x - tnx * headHalfW, pNeck.y - tny * headHalfW);
    for (let i = rightPts.length - 1; i >= 0; i--) {
      ctx.lineTo(rightPts[i].x, rightPts[i].y);
    }
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }

  private drawSelectionBox(ctx: CanvasRenderingContext2D): void {
    const box = this.selectionBox;
    if (!box) return;
    const x = Math.min(box.x1, box.x2);
    const y = Math.min(box.y1, box.y2);
    const w = Math.abs(box.x2 - box.x1);
    const h = Math.abs(box.y2 - box.y1);
    if (w < 4 && h < 4) return;

    ctx.save();
    ctx.fillStyle = 'rgba(84, 240, 152, 0.16)';
    ctx.strokeStyle = '#74ffb8';
    ctx.lineWidth = 2;
    ctx.fillRect(x, y, w, h);
    ctx.strokeRect(x, y, w, h);
    ctx.restore();
  }

  private drawProjectiles(
    ctx: CanvasRenderingContext2D,
    game: Game,
    camera: Camera,
  ): void {
    for (const p of game.projectiles) {
      const { sx, sy } = camera.worldToScreen(p.x, p.y);
      if (sx < -24 || sx > STAGE_WIDTH + 24 || sy < HUD_TOP - 24 || sy > HUD_TOP + VIEW_HEIGHT + 24) {
        continue;
      }
      ctx.save();
      ctx.translate(sx, sy);
      ctx.rotate(p.angle);
      if (p.kind === 'boulder') {
        // 攻城巨石带烟尘尾迹
        ctx.fillStyle = 'rgba(210, 195, 170, 0.45)';
        ctx.beginPath();
        ctx.arc(-10, 0, 5, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#756b60';
        ctx.strokeStyle = '#241d17';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(0, 0, 7.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      } else if (p.kind === 'fireball' || p.kind === 'orb') {
        ctx.fillStyle = p.color;
        ctx.globalAlpha = 0.35;
        ctx.beginPath();
        ctx.ellipse(-6, 0, 10, 5, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.globalAlpha = 1;
        ctx.beginPath();
        ctx.arc(0, 0, 5.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#fff5d6';
        ctx.beginPath();
        ctx.arc(1.5, 0, 2.5, 0, Math.PI * 2);
        ctx.fill();
      } else {
        // 羽箭（木杆 + 钢镞 + 白羽箭尾）
        ctx.strokeStyle = 'rgba(255, 240, 190, 0.4)';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(-18, 0);
        ctx.lineTo(-6, 0);
        ctx.stroke();

        ctx.strokeStyle = '#6c4220';
        ctx.lineWidth = 2.2;
        ctx.beginPath();
        ctx.moveTo(-9, 0);
        ctx.lineTo(8, 0);
        ctx.stroke();
        ctx.fillStyle = '#e5eef5';
        ctx.beginPath();
        ctx.moveTo(8, 0);
        ctx.lineTo(4, -2.8);
        ctx.lineTo(4, 2.8);
        ctx.closePath();
        ctx.fill();
        ctx.fillStyle = '#fff';
        ctx.fillRect(-10, -2, 3, 4);
      }
      ctx.restore();
    }
  }

  private drawZones(
    ctx: CanvasRenderingContext2D,
    game: Game,
    camera: Camera,
  ): void {
    for (const z of game.activeZones) {
      const { sx, sy } = camera.worldToScreen(z.x, z.y);
      ctx.save();
      const pulse = 0.84 + Math.sin(game.elapsed * 9) * 0.16;
      if (z.kind === 'zhou_yu_fire' || z.kind === 'fire_ships') {
        ctx.fillStyle = `rgba(255, 86, 22, ${0.28 * pulse})`;
        ctx.strokeStyle = 'rgba(255, 184, 56, 0.9)';
      } else if (z.kind === 'guo_jia_ice') {
        ctx.fillStyle = `rgba(110, 218, 255, ${0.28 * pulse})`;
        ctx.strokeStyle = 'rgba(198, 244, 255, 0.92)';
      } else {
        ctx.fillStyle = `rgba(112, 200, 255, ${0.22 * pulse})`;
        ctx.strokeStyle = 'rgba(182, 232, 255, 0.88)';
      }
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.ellipse(sx, sy, z.radius, z.radius * 0.72, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }
  }

  private drawVfx(
    ctx: CanvasRenderingContext2D,
    game: Game,
    camera: Camera,
  ): void {
    for (const fx of game.vfx) {
      const { sx, sy } = camera.worldToScreen(fx.x, fx.y);
      const t = Math.min(1, fx.elapsed / fx.duration);
      const alpha = 1 - t;
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.strokeStyle = fx.color;
      ctx.fillStyle = fx.color;

      if (fx.kind === 'melee_arc') {
        // 刀剑挥砍半月刀光
        const ang = fx.angle ?? 0;
        ctx.lineWidth = 4.5 * (1 - t * 0.5);
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.arc(sx, sy, fx.radius * (0.7 + t * 0.45), ang - 0.95, ang + 0.95);
        ctx.stroke();
      } else if (fx.kind === 'spear_thrust') {
        // 长枪突刺锐利枪芒
        const ang = fx.angle ?? 0;
        ctx.translate(sx, sy);
        ctx.rotate(ang);
        ctx.fillStyle = fx.color;
        ctx.beginPath();
        ctx.moveTo(-6, -3.5);
        ctx.lineTo(fx.radius * (0.8 + t * 0.6), 0);
        ctx.lineTo(-6, 3.5);
        ctx.closePath();
        ctx.fill();
      } else if (fx.kind === 'lightning' || fx.kind === 'boss_bolt') {
        ctx.lineWidth = 5;
        ctx.beginPath();
        ctx.moveTo(sx - 10, sy - 135);
        ctx.lineTo(sx + 14, sy - 75);
        ctx.lineTo(sx - 8, sy - 34);
        ctx.lineTo(sx, sy);
        ctx.stroke();
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 2;
        ctx.stroke();
        ctx.globalAlpha = alpha * 0.35;
        ctx.beginPath();
        ctx.arc(sx, sy, fx.radius * (0.45 + t * 0.55), 0, Math.PI * 2);
        ctx.fill();
      } else if (fx.kind === 'slash') {
        // 关羽青龙斩巨型月牙刀气
        const ang = fx.angle ?? 0;
        ctx.globalAlpha = alpha * 0.52;
        ctx.beginPath();
        ctx.moveTo(sx, sy);
        ctx.arc(sx, sy, fx.radius * (0.55 + t * 0.45), ang - Math.PI / 3, ang + Math.PI / 3);
        ctx.closePath();
        ctx.fill();
        ctx.globalAlpha = alpha;
        ctx.lineWidth = 6;
        ctx.beginPath();
        ctx.arc(sx, sy, fx.radius * (0.55 + t * 0.45), ang - Math.PI / 3, ang + Math.PI / 3);
        ctx.stroke();
      } else {
        ctx.lineWidth = 3.8;
        ctx.beginPath();
        ctx.arc(sx, sy, fx.radius * (0.35 + t * 0.65), 0, Math.PI * 2);
        ctx.stroke();
        ctx.globalAlpha = alpha * 0.22;
        ctx.fill();
      }
      ctx.restore();
    }
  }

  private drawParticles(
    ctx: CanvasRenderingContext2D,
    game: Game,
    camera: Camera,
  ): void {
    for (const pt of game.particles) {
      const { sx, sy } = camera.worldToScreen(pt.x, pt.y);
      if (sx < -20 || sx > STAGE_WIDTH + 20 || sy < HUD_TOP - 20 || sy > HUD_TOP + VIEW_HEIGHT + 20) {
        continue;
      }
      const alpha = Math.max(0, 1 - pt.elapsed / pt.duration);
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.fillStyle = pt.color;
      if (pt.kind === 'spark') {
        ctx.strokeStyle = pt.color;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(sx, sy);
        ctx.lineTo(sx - pt.vx * 0.04, sy - pt.vy * 0.04);
        ctx.stroke();
      } else if (pt.kind === 'debris') {
        ctx.fillRect(sx - pt.size / 2, sy - pt.size / 2, pt.size, pt.size);
      } else {
        ctx.beginPath();
        ctx.arc(sx, sy, pt.size * (pt.kind === 'smoke' ? 0.7 + (1 - alpha) * 0.8 : 1), 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }
  }

  private drawFloatingTexts(
    ctx: CanvasRenderingContext2D,
    game: Game,
    camera: Camera,
  ): void {
    for (const ft of game.floatingTexts) {
      const { sx, sy } = camera.worldToScreen(ft.x, ft.y);
      if (sx < -40 || sx > STAGE_WIDTH + 40 || sy < HUD_TOP - 40 || sy > HUD_TOP + VIEW_HEIGHT + 40) {
        continue;
      }
      const t = ft.elapsed / ft.duration;
      const alpha = t < 0.65 ? 1 : Math.max(0, (1 - t) / 0.35);
      const pop = t < 0.14 ? 0.8 + (t / 0.14) * 0.45 : 1.0;
      const fontSize = Math.round(13 * ft.scale * pop);

      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.font = `900 ${fontSize}px "Microsoft YaHei", sans-serif`;
      ctx.textAlign = 'center';
      ctx.lineWidth = 3.2;
      ctx.strokeStyle = '#1f140a';
      ctx.strokeText(ft.text, sx, sy);
      ctx.fillStyle = ft.color;
      ctx.fillText(ft.text, sx, sy);
      ctx.restore();
    }
  }

  private drawTargetingOverlay(
    ctx: CanvasRenderingContext2D,
    game: Game,
    camera: Camera,
  ): void {
    if (!game.targeting || !this.mouseInBattlefield) return;
    ctx.save();
    if (game.targeting.target === 'friendly_city') {
      for (const c of game.cities) {
        if (c.owner === 'player' && c.type !== 'tower_slot' && !c.isRuins) {
          const { sx, sy } = camera.worldToScreen(c.x, c.y);
          ctx.strokeStyle = '#6bffa4';
          ctx.lineWidth = 4;
          ctx.beginPath();
          ctx.arc(sx, sy, 58, 0, Math.PI * 2);
          ctx.stroke();
        }
      }
    } else {
      const { sx, sy } = camera.worldToScreen(this.mouseWorldX, this.mouseWorldY);
      ctx.fillStyle = 'rgba(255, 224, 102, 0.18)';
      ctx.strokeStyle = '#ffe066';
      ctx.lineWidth = 2.5;
      ctx.setLineDash([8, 6]);
      ctx.beginPath();
      ctx.arc(sx, sy, game.targeting.radius, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.setLineDash([]);
    }
    ctx.restore();
  }

  public getMinimapRect(): { x: number; y: number; w: number; h: number } {
    return { x: STAGE_WIDTH - 234, y: STAGE_HEIGHT - 116, w: 222, h: 104 };
  }

  private drawMinimap(
    ctx: CanvasRenderingContext2D,
    game: Game,
    camera: Camera,
  ): void {
    const r = this.getMinimapRect();
    const wW = game.template.worldWidth;
    const wH = game.template.worldHeight;
    const isRuins = game.level.theme === 'ruins';

    ctx.save();
    ctx.fillStyle = isRuins ? 'rgba(34, 22, 44, 0.9)' : 'rgba(54, 72, 44, 0.88)';
    ctx.strokeStyle = '#d4a017';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.roundRect(r.x, r.y, r.w, r.h, 7);
    ctx.fill();
    ctx.stroke();

    ctx.save();
    ctx.beginPath();
    ctx.roundRect(r.x + 1, r.y + 1, r.w - 2, r.h - 2, 6);
    ctx.clip();

    // 1. 沙盘微缩地貌色块（山林/高地/湖泊/平原一目了然）
    for (const z of game.template.zones) {
      const mx = r.x + (z.x / wW) * r.w;
      const my = r.y + (z.y / wH) * r.h;
      const mrx = (z.rx / wW) * r.w;
      const mry = (z.ry / wH) * r.h;
      ctx.fillStyle =
        z.type === 'lake'
          ? isRuins
            ? 'rgba(128, 60, 195, 0.65)'
            : 'rgba(72, 168, 224, 0.72)'
          : z.type === 'forest'
            ? isRuins
              ? 'rgba(54, 38, 66, 0.6)'
              : 'rgba(46, 114, 52, 0.65)'
            : z.type === 'highland'
              ? isRuins
                ? 'rgba(92, 66, 108, 0.55)'
                : 'rgba(196, 160, 102, 0.68)'
              : 'rgba(154, 198, 104, 0.36)';
      ctx.beginPath();
      ctx.ellipse(mx, my, mrx, mry, z.rotation ?? 0, 0, Math.PI * 2);
      ctx.fill();
    }

    // 2. 微缩河道
    if (game.template.rivers) {
      for (const rv of game.template.rivers) {
        const pts = sampleRiverPolyline(rv, 6);
        if (pts.length < 2) continue;
        ctx.strokeStyle = rv.corrupted
          ? 'rgba(136, 66, 206, 0.78)'
          : 'rgba(76, 174, 228, 0.8)';
        ctx.lineWidth = Math.max(3, (rv.width / wW) * r.w);
        ctx.lineCap = 'round';
        ctx.beginPath();
        pts.forEach((p, idx) => {
          const mx = r.x + (p.x / wW) * r.w;
          const my = r.y + (p.y / wH) * r.h;
          if (idx === 0) ctx.moveTo(mx, my);
          else ctx.lineTo(mx, my);
        });
        ctx.stroke();
      }
    }

    // 3. 四通八达迂回道路网 + 局部空旷战区标记
    if (game.template.clearings) {
      ctx.fillStyle = isRuins ? 'rgba(136, 114, 154, 0.45)' : 'rgba(244, 224, 178, 0.48)';
      for (const cl of game.template.clearings) {
        const mx = r.x + (cl.x / wW) * r.w;
        const my = r.y + (cl.y / wH) * r.h;
        ctx.beginPath();
        ctx.ellipse(mx, my, (cl.rx / wW) * r.w, (cl.ry / wH) * r.h, cl.rotation ?? 0, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.strokeStyle = 'rgba(244, 224, 178, 0.56)';
    ctx.lineWidth = 1.5;
    for (const [aId, bId] of game.template.edges) {
      const a = game.getCity(aId);
      const b = game.getCity(bId);
      if (!a || !b) continue;
      const pts = sampleEdgeCurve(a, b, a.id, b.id, game.level.theme, 8, wW, wH);
      ctx.beginPath();
      pts.forEach((p, idx) => {
        const mx = r.x + (p.x / wW) * r.w;
        const my = r.y + (p.y / wH) * r.h;
        if (idx === 0) ctx.moveTo(mx, my);
        else ctx.lineTo(mx, my);
      });
      ctx.stroke();
    }

    // 3.5 小地图边界延伸跨关驰道虚线提示（已收复邻域呈金色高亮）
    for (const exit of getBorderExitsForLevel(game.level.id)) {
      const node = game.getCity(exit.fromNodeId);
      if (!node) continue;
      const geom = computeBorderExitGeometry(node.x, node.y, exit.dx, exit.dy, wW, wH);
      const conquered = (game.save.stars[exit.targetLevelId] ?? 0) >= 1;
      ctx.save();
      ctx.strokeStyle = conquered ? '#ffe066' : 'rgba(244, 224, 178, 0.45)';
      ctx.lineWidth = conquered ? 1.8 : 1.2;
      ctx.setLineDash([3, 2]);
      ctx.beginPath();
      ctx.moveTo(r.x + (node.x / wW) * r.w, r.y + (node.y / wH) * r.h);
      ctx.lineTo(r.x + (geom.edgeX / wW) * r.w, r.y + (geom.edgeY / wH) * r.h);
      ctx.stroke();
      ctx.restore();
    }

    // 4. 城池与战略奇观据点标记
    for (const c of game.cities) {
      if (c.type === 'tower_slot') continue;
      const mx = r.x + (c.x / wW) * r.w;
      const my = r.y + (c.y / wH) * r.h;
      if (c.landmark && !c.isRuins) {
        ctx.strokeStyle = LANDMARK_INFO[c.landmark].color;
        ctx.lineWidth = 1.8;
        ctx.beginPath();
        ctx.arc(mx, my, 6.2, 0, Math.PI * 2);
        ctx.stroke();
      }
      ctx.fillStyle = getVisualFactionColor(c.visualFaction);
      ctx.strokeStyle = '#1e140c';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.arc(mx, my, c.type === 'capital' ? 5.2 : 3.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }

    // 4.5 小地图金宝箱菱形标记
    for (const chest of game.treasures) {
      if (chest.opened) continue;
      const mx = r.x + (chest.def.x / wW) * r.w;
      const my = r.y + (chest.def.y / wH) * r.h;
      ctx.fillStyle = '#ffe04d';
      ctx.strokeStyle = '#4a2508';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(mx, my - 3.5);
      ctx.lineTo(mx + 3.5, my);
      ctx.lineTo(mx, my + 3.5);
      ctx.lineTo(mx - 3.5, my);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }

    // 5. 军队实时光点（按三国势力色渲染，可实时俯瞰魏/吴/蜀三方混战）
    for (const u of game.units) {
      if (!u.isAlive) continue;
      const mx = r.x + (u.x / wW) * r.w;
      const my = r.y + (u.y / wH) * r.h;
      ctx.fillStyle =
        u.owner === 'player'
          ? '#6fffab'
          : u.owner === 'neutral'
            ? '#ddd'
            : getVisualFactionColor(u.visualFaction);
      ctx.fillRect(mx - 1.2, my - 1.2, 2.5, 2.5);
    }

    // 6. 2D 镜头视野框（随 X/Y 双向联动）
    const vx = r.x + (camera.x / wW) * r.w;
    const vy = r.y + (camera.y / wH) * r.h;
    const vw = Math.min(r.w, (camera.width / wW) * r.w);
    const vh = Math.min(r.h, (camera.height / wH) * r.h);
    ctx.strokeStyle = '#ffeb84';
    ctx.lineWidth = 1.6;
    ctx.strokeRect(vx, vy, vw, vh);

    ctx.restore();
    ctx.restore();
  }
}
