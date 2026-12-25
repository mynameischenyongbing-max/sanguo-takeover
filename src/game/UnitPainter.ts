import { getVisualFactionColor } from '../data/factions';
import { assets, type RigKind, type SpriteRig } from './AssetManager';
import { Camera, HUD_TOP, STAGE_WIDTH, VIEW_HEIGHT } from './Camera';
import type { UnitEntity } from './Unit';

export type AttackMotionStyle = 'slash' | 'thrust' | 'bow' | 'cast' | 'siege';

export function getAttackMotionStyle(u: UnitEntity): AttackMotionStyle {
  if (u.def.cls === 'siege') return 'siege';
  if (u.def.cls === 'bow') return 'bow';
  if (u.def.cls === 'mage') return 'cast';
  if (u.isHero) {
    if (
      u.heroId === 'zhuge_liang' ||
      u.heroId === 'guo_jia' ||
      u.heroId === 'zhou_yu' ||
      u.heroId === 'zhang_jiao'
    ) {
      return 'cast';
    }
    if (u.heroId === 'zhang_fei' || u.heroId === 'zhang_liao') {
      return 'thrust';
    }
    return 'slash'; // 关羽/曹操/孙策/甘宁：重刃大开大合挥砍
  }
  if (
    u.def.cls === 'spear' ||
    u.def.cls === 'militia' ||
    u.def.cls === 'cav' ||
    u.def.id === 'shu_unique' ||
    u.def.id === 'wei_unique'
  ) {
    return 'thrust'; // 枪兵/民兵/白毦兵/骑兵/虎豹骑：蓄力突进戳击
  }
  return 'slash'; // 盾兵/解烦卫/黄天卫：挥刀劈砍
}

export function getUnitRigKind(u: UnitEntity): RigKind {
  if (u.def.cls === 'siege') return 'siege';
  if (u.def.cls === 'cav' || u.def.id === 'wei_unique') return 'cavalry';
  return 'humanoid';
}

interface LimbPose {
  dx: number;
  dy: number;
  rot: number;
}

interface RigPose {
  leftLimb: LimbPose;
  rightLimb: LimbPose;
  upperDx: number;
  upperDy: number;
  upperRot: number;
  upperScaleX: number;
  upperScaleY: number;
  lungeWorldX: number;
  /** 0..1 攻击进度（不在攻击中为 -1） */
  attackProgress: number;
  /** 是否左脚在前渲染 */
  leftInFront: boolean;
}

export function computeRigPose(u: UnitEntity, isMoving: boolean): RigPose {
  const kind = getUnitRigKind(u);
  const style = getAttackMotionStyle(u);
  const isStunned = u.stunRemaining > 0;
  const gaitFreq = kind === 'cavalry' ? 14.5 : kind === 'siege' ? 7.5 : 11.2;
  // 按单位 ID 错开起步相位，军阵行军自然灵动不机械整齐
  const phase = u.animTime * gaitFreq + u.id * 1.37;
  const idleWave = Math.sin(u.animTime * 3.8 + u.id * 0.9);

  const pose: RigPose = {
    leftLimb: { dx: 0, dy: 0, rot: 0 },
    rightLimb: { dx: 0, dy: 0, rot: 0 },
    upperDx: 0,
    upperDy: 0,
    upperRot: 0,
    upperScaleX: 1,
    upperScaleY: 1,
    lungeWorldX: 0,
    attackProgress: -1,
    leftInFront: true,
  };

  // 1. 行军：真实左右脚交替迈步 / 战马四拍奔腾 / 攻城车轮颠簸
  if (isMoving && !isStunned) {
    if (kind === 'humanoid') {
      const sL = Math.sin(phase);
      const cL = Math.cos(phase);
      const sR = Math.sin(phase + Math.PI);
      const cR = Math.cos(phase + Math.PI);

      // 椭圆步态：适配缩小后的精致角色比例，左右脚清晰交替抬放
      pose.leftLimb.dx = cL * 4.4;
      pose.leftLimb.dy = Math.min(0, sL * 4.0);
      pose.leftLimb.rot = -sL * 0.34;

      pose.rightLimb.dx = cR * 4.4;
      pose.rightLimb.dy = Math.min(0, sR * 4.0);
      pose.rightLimb.rot = -sR * 0.34;

      pose.leftInFront = sL < 0;

      // 上半身随双脚踩踏呈二倍频起伏，并伴随自然前倾与左右反向摆肩
      const stepBob = Math.abs(sL);
      pose.upperDy = -stepBob * 2.5;
      pose.upperDx = -0.9;
      pose.upperRot = -0.055 + cL * 0.075;
      pose.upperScaleX = 1 + (0.5 - stepBob) * 0.045;
      pose.upperScaleY = 1 - (0.5 - stepBob) * 0.045;
    } else if (kind === 'cavalry') {
      // 骑兵前后马腿错相奔腾
      const pFront = phase;
      const pRear = phase + 2.15;
      pose.leftLimb.dx = Math.cos(pFront) * 3.8;
      pose.leftLimb.dy = Math.min(0, Math.sin(pFront) * 4.2);
      pose.leftLimb.rot = Math.sin(pFront) * 0.42;

      pose.rightLimb.dx = Math.cos(pRear) * 3.6;
      pose.rightLimb.dy = Math.min(0, Math.sin(pRear) * 3.8);
      pose.rightLimb.rot = Math.sin(pRear) * 0.38;

      pose.upperDy = -Math.abs(Math.sin(phase + 0.4)) * 3.2;
      pose.upperRot = Math.sin(phase + 0.65) * 0.1;
      pose.upperScaleX = 1.03;
      pose.upperScaleY = 0.98;
    } else {
      // 攻城器械：双轮滚动交替颠簸
      const bump = Math.sin(phase);
      pose.leftLimb.dy = Math.min(0, bump * 2.2);
      pose.leftLimb.rot = bump * 0.14;
      pose.rightLimb.dy = Math.min(0, -bump * 2.2);
      pose.rightLimb.rot = -bump * 0.14;
      pose.upperDy = -Math.abs(bump) * 1.6;
      pose.upperRot = bump * 0.035;
    }
  } else if (!isStunned) {
    // 待机微呼吸与微重心微调
    pose.upperScaleY = 1 + idleWave * 0.025;
    pose.upperScaleX = 1 - idleWave * 0.018;
    pose.upperRot = idleWave * 0.02;
  }

  // 2. 战斗招式三段式骨骼动作（蓄力后拉 -> 爆发劈/戳/射/施法 -> 收招回弹）
  if (u.attackAnimTimer > 0) {
    const dur = Math.max(0.15, u.attackAnimDuration || 0.36);
    const p = 1 - Math.min(1, u.attackAnimTimer / dur); // 0 -> 1
    pose.attackProgress = p;

    // 精灵局部坐标系下，默认面向方向：兵种朝左(-X)，武将朝右(+X)
    const localFwd = u.isHero ? 1 : -1;

    if (style === 'slash') {
      // 挥刀劈砍：双脚扎稳弓步，上身大幅后仰举刀 -> 闪电前倾劈斩 -> 惯性压刀回位
      if (kind === 'humanoid') {
        const stance = p < 0.72 ? 1 : (1 - p) / 0.28;
        pose.leftLimb.dx = localFwd * 4.8 * stance;
        pose.leftLimb.rot = -localFwd * 0.18 * stance;
        pose.rightLimb.dx = -localFwd * 5.2 * stance;
        pose.rightLimb.rot = localFwd * 0.16 * stance;
      }

      if (p < 0.3) {
        const k = p / 0.3;
        const ease = k * k;
        pose.lungeWorldX = -u.facing * 5.5 * ease;
        pose.upperDx = -localFwd * 3.5 * ease;
        pose.upperDy = -4.2 * ease;
        pose.upperRot = -localFwd * 0.38 * ease; // 高举蓄力后仰
        pose.upperScaleX *= 1 - 0.08 * ease;
        pose.upperScaleY *= 1 + 0.09 * ease;
      } else if (p < 0.62) {
        const k = (p - 0.3) / 0.32;
        const whip = 1 - (1 - k) * (1 - k) * (1 - k); // 爆发快斩
        pose.lungeWorldX = u.facing * (u.isHero ? 14 : 11) * Math.sin(k * Math.PI);
        pose.upperDx = localFwd * 6.5 * whip;
        pose.upperDy = -4.2 + 7.2 * whip;
        pose.upperRot = localFwd * (-0.38 + 0.84 * whip); // 猛劈到底 (+0.46 rad)
        pose.upperScaleX *= 1 + 0.13 * Math.sin(k * Math.PI);
        pose.upperScaleY *= 1 - 0.09 * Math.sin(k * Math.PI);
      } else {
        const k = (p - 0.62) / 0.38;
        const back = 1 - k;
        pose.lungeWorldX = u.facing * 4 * back;
        pose.upperDx = localFwd * 5.5 * back;
        pose.upperDy = 2.6 * back;
        pose.upperRot = localFwd * 0.42 * back;
      }
    } else if (style === 'thrust') {
      // 长枪/骑枪戳击：后撤缩身蓄势 -> 水平高速直刺贯出 -> 干脆收枪
      if (kind === 'humanoid') {
        const stance = p < 0.72 ? 1 : (1 - p) / 0.28;
        pose.leftLimb.dx = localFwd * 6.2 * stance;
        pose.leftLimb.rot = -localFwd * 0.22 * stance;
        pose.rightLimb.dx = -localFwd * 6.0 * stance;
        pose.rightLimb.rot = localFwd * 0.24 * stance;
      } else if (kind === 'cavalry') {
        // 骑兵冲刺挑枪时前蹄微扬后踏
        const rearUp = p < 0.32 ? p / 0.32 : Math.max(0, 1 - (p - 0.32) / 0.3);
        pose.leftLimb.dy = -6.5 * rearUp;
        pose.leftLimb.rot = -0.35 * rearUp;
      }

      if (p < 0.28) {
        const k = p / 0.28;
        pose.lungeWorldX = -u.facing * 9.5 * k;
        pose.upperDx = -localFwd * 7.5 * k;
        pose.upperDy = 1.5 * k;
        pose.upperRot = -localFwd * 0.14 * k;
        pose.upperScaleX *= 1 - 0.11 * k;
        pose.upperScaleY *= 1 + 0.08 * k;
      } else if (p < 0.56) {
        const k = (p - 0.28) / 0.28;
        const snap = Math.sin(Math.min(1, k * 1.15) * (Math.PI / 2));
        pose.lungeWorldX = u.facing * (u.isHero ? 19 : 16) * snap;
        pose.upperDx = localFwd * 13 * snap;
        pose.upperDy = 2.2 * snap;
        pose.upperRot = localFwd * 0.18 * snap;
        pose.upperScaleX *= 1 + 0.16 * snap;
        pose.upperScaleY *= 1 - 0.09 * snap;
      } else {
        const k = (p - 0.56) / 0.44;
        const back = 1 - k;
        pose.lungeWorldX = u.facing * 12 * back;
        pose.upperDx = localFwd * 9 * back;
        pose.upperRot = localFwd * 0.14 * back;
      }
    } else if (style === 'bow') {
      // 弓弩：拉满弦后倾蓄力 -> 放箭轻震回弹
      if (p < 0.44) {
        const k = p / 0.44;
        pose.lungeWorldX = -u.facing * 4 * k;
        pose.upperRot = -localFwd * 0.2 * k;
        pose.upperScaleX *= 1 - 0.06 * k;
        pose.upperScaleY *= 1 + 0.05 * k;
      } else {
        const k = (p - 0.44) / 0.56;
        const rec = Math.sin(k * Math.PI);
        pose.upperRot = localFwd * 0.11 * rec;
        pose.upperDy = -2.2 * rec;
      }
    } else if (style === 'cast') {
      // 策士/法师：袍袖上扬聚能 -> 挥扇/举杖前拂
      if (p < 0.38) {
        const k = p / 0.38;
        pose.upperDy = -5.5 * k;
        pose.upperRot = -localFwd * 0.18 * k;
        pose.upperScaleY *= 1 + 0.07 * k;
      } else {
        const k = (p - 0.38) / 0.62;
        const flourish = Math.sin(k * Math.PI);
        pose.lungeWorldX = u.facing * 6 * flourish;
        pose.upperRot = localFwd * 0.24 * flourish;
        pose.upperDy = -2.5 * (1 - k);
      }
    } else {
      // 投石车：抛臂后压蓄力 -> 猛甩前抛 + 车架后坐力
      if (p < 0.34) {
        const k = p / 0.34;
        pose.upperRot = -localFwd * 0.18 * k;
        pose.upperScaleY *= 1 - 0.06 * k;
      } else if (p < 0.65) {
        const k = (p - 0.34) / 0.31;
        pose.upperRot = localFwd * (-0.18 + 0.44 * k);
        pose.lungeWorldX = -u.facing * 7.5 * Math.sin(k * Math.PI);
        pose.leftLimb.rot = -0.2 * Math.sin(k * Math.PI);
        pose.rightLimb.rot = -0.2 * Math.sin(k * Math.PI);
      } else {
        const back = (1 - p) / 0.35;
        pose.upperRot = localFwd * 0.22 * back;
      }
    }
  }

  // 3. 受击瞬间弹性挤压
  if (u.hitFlashTimer > 0) {
    const hf = u.hitFlashTimer / 0.16;
    pose.upperScaleX *= 1 - 0.12 * hf;
    pose.upperScaleY *= 1 + 0.12 * hf;
  }

  return pose;
}

export class UnitPainter {
  public drawUnit(
    ctx: CanvasRenderingContext2D,
    u: UnitEntity,
    camera: Camera,
    selected = false,
  ): void {
    const { sx, sy } = camera.worldToScreen(u.x + u.recoilX, u.y + u.recoilY);
    if (
      sx < -110 ||
      sx > STAGE_WIDTH + 110 ||
      sy < HUD_TOP - 110 ||
      sy > HUD_TOP + VIEW_HEIGHT + 110
    ) {
      return;
    }

    const isHero = u.isHero;
    const isBoss = u.isBoss;
    const kind = getUnitRigKind(u);
    const style = getAttackMotionStyle(u);
    const isStunned = u.stunRemaining > 0;
    // 严格依据本帧真实位移驱动迈步动画：无论敌我，静止/占城/待命时绝不原地踏步！
    const isMoving = u.isMovingNow && !u.inCombat && !isStunned;

    const spriteCat = isHero ? 'heroes' : 'units';
    const spriteKey = isHero ? (u.heroId ?? 'guan_yu') : u.def.id;
    const sprite = assets.get(spriteCat, spriteKey);
    const rig = assets.getRig(spriteCat, spriteKey, kind);

    // 全角色精致缩模（武将 54px、小兵 38px、民兵 34px、骑兵/器械 46px、BOSS 66px），与大地图道路和城邦比例协调！
    const baseDrawH = isBoss
      ? 66
      : isHero
        ? 54
        : u.isTreasureGuard
          ? 45
          : kind === 'siege'
            ? 46
            : kind === 'cavalry'
              ? 46
              : u.def.cls === 'militia'
                ? 34
                : 38;

    const pose = computeRigPose(u, isMoving);

    ctx.save();
    ctx.translate(sx + pose.lungeWorldX * 0.72, sy);

    // 1. 地面柔和暖褐接地阴影（左上光源微向右偏）
    const shadowRx = isBoss ? 22 : isHero ? 17 : kind !== 'humanoid' ? 17 : 12;
    const shadowRy = shadowRx * 0.38;
    const shGrad = ctx.createRadialGradient(2, 4, 1.5, 2, 4, shadowRx);
    shGrad.addColorStop(0, 'rgba(32, 22, 14, 0.44)');
    shGrad.addColorStop(1, 'rgba(32, 22, 14, 0)');
    ctx.fillStyle = shGrad;
    ctx.beginPath();
    ctx.ellipse(2, 4, shadowRx, shadowRy, 0, 0, Math.PI * 2);
    ctx.fill();

    // 2. 阵营光圈（清晰区分玩家己方 vs 敌国一 vs 敌国二 vs 张角 BOSS）
    const facCol = getVisualFactionColor(u.visualFaction);
    if (isBoss) {
      const pulse = 0.85 + Math.sin(u.animTime * 5) * 0.15;
      ctx.strokeStyle = `rgba(196, 102, 255, ${0.92 * pulse})`;
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.ellipse(0, 3, 25, 10, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.fillStyle = 'rgba(130, 52, 200, 0.26)';
      ctx.fill();
      ctx.save();
      ctx.strokeStyle = 'rgba(250, 212, 86, 0.72)';
      ctx.lineWidth = 1.4;
      ctx.setLineDash([6, 5]);
      ctx.lineDashOffset = -u.animTime * 28;
      ctx.beginPath();
      ctx.ellipse(0, 3, 30, 12, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    } else if (isHero) {
      ctx.strokeStyle = u.owner === 'player' ? 'rgba(255, 226, 104, 0.96)' : facCol;
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.ellipse(0, 3, 18, 7.2, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.fillStyle = u.owner === 'player' ? 'rgba(255, 214, 80, 0.2)' : 'rgba(240, 66, 66, 0.18)';
      ctx.fill();
    } else {
      ctx.strokeStyle =
        u.owner === 'player'
          ? 'rgba(126, 255, 218, 0.86)'
          : u.owner === 'neutral'
            ? 'rgba(205, 198, 184, 0.65)'
            : facCol;
      ctx.lineWidth = 1.7;
      ctx.beginPath();
      ctx.ellipse(
        0,
        3,
        kind !== 'humanoid' ? 16 : 11,
        kind !== 'humanoid' ? 6.2 : 4.4,
        0,
        0,
        Math.PI * 2,
      );
      ctx.stroke();
    }

    // 2.5 玩家框选/点选高亮翡翠金环（清晰辨认已选中可调遣将士）
    if (selected && u.owner === 'player') {
      const rx = isHero ? 22 : kind !== 'humanoid' ? 20 : 15;
      const ry = rx * 0.42;
      const pulse = 0.78 + Math.sin(u.animTime * 8) * 0.22;
      ctx.save();
      ctx.fillStyle = `rgba(92, 255, 168, ${0.24 * pulse})`;
      ctx.beginPath();
      ctx.ellipse(0, 3, rx, ry, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#6dffae';
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.ellipse(0, 3, rx, ry, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.strokeStyle = '#fff39c';
      ctx.lineWidth = 1.4;
      ctx.setLineDash([5, 4]);
      ctx.lineDashOffset = -u.animTime * 26;
      ctx.beginPath();
      ctx.ellipse(0, 3, rx + 3.5, ry + 1.5, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.restore();
    }

    // 3. 分段骨骼渲染（先画后摆腿 -> 前迈腿 -> 胯关节驱动的上半身，零僵硬平移！）
    const flipX = isHero
      ? u.facing < 0
        ? -1
        : 1
      : u.facing > 0
        ? -1
        : 1;
    const flashAlpha =
      u.hitFlashTimer > 0 ? Math.min(0.78, (u.hitFlashTimer / 0.16) * 0.78) : 0;

    ctx.save();
    ctx.translate(0, 4);
    ctx.scale(flipX, 1);

    if (rig) {
      this.drawArticulatedRig(ctx, rig, baseDrawH, pose, flashAlpha);
    } else if (sprite) {
      const aspect = sprite.naturalWidth / Math.max(1, sprite.naturalHeight);
      const drawW = baseDrawH * aspect;
      ctx.translate(pose.upperDx, pose.upperDy);
      ctx.rotate(pose.upperRot);
      ctx.scale(pose.upperScaleX, pose.upperScaleY);
      ctx.drawImage(sprite, -drawW / 2, -baseDrawH, drawW, baseDrawH);
    } else {
      ctx.fillStyle = getVisualFactionColor(u.visualFaction);
      ctx.strokeStyle = '#2b1e18';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.roundRect(-12, -34, 24, 32, 6);
      ctx.fill();
      ctx.stroke();
    }
    ctx.restore();

    // 4. 贴合招式节拍的手绘厚涂兵器动态轨迹（挥刀半月刀锋 / 长枪破空戳击 / 弓箭星芒 / 施法符环）
    if (pose.attackProgress >= 0) {
      this.drawWeaponActionEffect(
        ctx,
        u,
        style,
        pose.attackProgress,
        baseDrawH,
      );
    }

    // 5. 状态可视化光环与血条/名将牌匾
    this.drawStatusAndBars(ctx, u, baseDrawH);

    ctx.restore();
  }

  private drawArticulatedRig(
    ctx: CanvasRenderingContext2D,
    rig: SpriteRig,
    drawH: number,
    pose: RigPose,
    flashAlpha: number,
  ): void {
    const aspect = rig.width / Math.max(1, rig.height);
    const drawW = drawH * aspect;
    const hipY = -drawH * (1 - rig.legSplitRatio);
    const midX = (rig.footMidRatio - 0.5) * drawW;

    const drawPart = (
      img: HTMLCanvasElement,
      flashImg: HTMLCanvasElement,
      pivotX: number,
      pivotY: number,
      dx: number,
      dy: number,
      rot: number,
      sx = 1,
      sy = 1,
    ) => {
      ctx.save();
      ctx.translate(pivotX + dx, pivotY + dy);
      ctx.rotate(rot);
      ctx.scale(sx, sy);
      ctx.drawImage(img, -drawW / 2 - pivotX, -drawH - pivotY, drawW, drawH);
      if (flashAlpha > 0) {
        ctx.globalAlpha = flashAlpha;
        ctx.drawImage(
          flashImg,
          -drawW / 2 - pivotX,
          -drawH - pivotY,
          drawW,
          drawH,
        );
      }
      ctx.restore();
    };

    const leftPivotX = midX - drawW * 0.09;
    const rightPivotX = midX + drawW * 0.09;

    // 先画靠后一侧的脚/马腿，再画迈向前方的脚/马腿
    if (pose.leftInFront) {
      drawPart(
        rig.rightLimb,
        rig.rightLimbFlash,
        rightPivotX,
        hipY,
        pose.rightLimb.dx,
        pose.rightLimb.dy,
        pose.rightLimb.rot,
      );
      drawPart(
        rig.leftLimb,
        rig.leftLimbFlash,
        leftPivotX,
        hipY,
        pose.leftLimb.dx,
        pose.leftLimb.dy,
        pose.leftLimb.rot,
      );
    } else {
      drawPart(
        rig.leftLimb,
        rig.leftLimbFlash,
        leftPivotX,
        hipY,
        pose.leftLimb.dx,
        pose.leftLimb.dy,
        pose.leftLimb.rot,
      );
      drawPart(
        rig.rightLimb,
        rig.rightLimbFlash,
        rightPivotX,
        hipY,
        pose.rightLimb.dx,
        pose.rightLimb.dy,
        pose.rightLimb.rot,
      );
    }

    // 再画以腰胯为枢轴摆动的上半身（头+躯干+兵器）
    drawPart(
      rig.upper,
      rig.upperFlash,
      midX,
      hipY,
      pose.upperDx,
      pose.upperDy,
      pose.upperRot,
      pose.upperScaleX,
      pose.upperScaleY,
    );
  }

  private drawWeaponActionEffect(
    ctx: CanvasRenderingContext2D,
    u: UnitEntity,
    style: AttackMotionStyle,
    p: number,
    drawH: number,
  ): void {
    const f = u.facing;
    const facColor = getVisualFactionColor(u.visualFaction);
    const handY = -drawH * 0.44;

    ctx.save();
    if (style === 'slash') {
      // 蓄力刃尖星芒 (0.08..0.30)
      if (p >= 0.08 && p < 0.32) {
        const k = Math.sin(((p - 0.08) / 0.24) * Math.PI);
        const gx = -f * drawH * 0.24;
        const gy = -drawH * 0.82;
        ctx.globalAlpha = 0.9 * k;
        ctx.fillStyle = '#fff9d6';
        ctx.strokeStyle = '#2b1e18';
        ctx.lineWidth = 1.4;
        const r = 7 * k + 2;
        ctx.beginPath();
        ctx.moveTo(gx, gy - r);
        ctx.lineTo(gx + r * 0.28, gy - r * 0.28);
        ctx.lineTo(gx + r, gy);
        ctx.lineTo(gx + r * 0.28, gy + r * 0.28);
        ctx.lineTo(gx, gy + r);
        ctx.lineTo(gx - r * 0.28, gy + r * 0.28);
        ctx.lineTo(gx - r, gy);
        ctx.lineTo(gx - r * 0.28, gy - r * 0.28);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
      }
      // 挥刀劈斩三层国风月牙刀光 (0.28..0.72)
      if (p >= 0.28 && p <= 0.74) {
        const k = (p - 0.28) / 0.46; // 0 -> 1
        const alpha = k < 0.35 ? k / 0.35 : Math.max(0, 1 - (k - 0.35) / 0.65);
        const radius = drawH * (u.isHero ? 0.66 : 0.56);
        const cx = f * drawH * 0.14;
        const cy = handY;

        ctx.translate(cx, cy);
        ctx.scale(f, 1);

        // 刀光从头顶(-128°)扫至斜下(+42°)
        const sweepStart = -2.2 + k * 0.65;
        const sweepEnd = -1.6 + Math.min(1, k * 1.65) * 2.35;

        // 外层暖褐粗墨线勾边（与原画厚涂风格一致）
        ctx.globalAlpha = alpha * 0.78;
        ctx.strokeStyle = '#2b1e18';
        ctx.lineWidth = u.isHero ? 13 : 9.5;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.arc(0, 0, radius, sweepStart, sweepEnd);
        ctx.stroke();

        // 中层阵营气劲拖尾
        ctx.globalAlpha = alpha * 0.85;
        ctx.strokeStyle = facColor;
        ctx.lineWidth = u.isHero ? 9.5 : 6.8;
        ctx.beginPath();
        ctx.arc(0, 0, radius, sweepStart, sweepEnd);
        ctx.stroke();

        // 内层炽白刀锋寒芒
        ctx.globalAlpha = alpha;
        ctx.strokeStyle = '#fffbe6';
        ctx.lineWidth = u.isHero ? 4.8 : 3.4;
        ctx.beginPath();
        ctx.arc(0, 0, radius + 1.5, sweepStart + 0.18, sweepEnd);
        ctx.stroke();
      }
    } else if (style === 'thrust') {
      // 长枪戳击：高速破空枪芒 + 双重音爆风环 (0.26..0.66)
      if (p >= 0.26 && p <= 0.68) {
        const k = (p - 0.26) / 0.42;
        const alpha = k < 0.25 ? k / 0.25 : Math.max(0, 1 - (k - 0.25) / 0.75);
        const len = drawH * (u.isHero ? 0.92 : 0.76) * (0.55 + Math.min(1, k * 1.7) * 0.55);
        const startX = f * drawH * 0.16;

        ctx.translate(startX, handY + 2);
        ctx.scale(f, 1);

        // 破空锥形枪芒（墨线描边 + 银白亮芯）
        ctx.globalAlpha = alpha * 0.95;
        ctx.fillStyle = '#fffbe8';
        ctx.strokeStyle = '#2b1e18';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(-4, -5.5 * (1 - k * 0.35));
        ctx.lineTo(len, 0);
        ctx.lineTo(-4, 5.5 * (1 - k * 0.35));
        ctx.closePath();
        ctx.fill();
        ctx.stroke();

        // 阵营色彩内锋线
        ctx.strokeStyle = facColor;
        ctx.lineWidth = 2.6;
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.lineTo(len * 0.85, 0);
        ctx.stroke();

        // 双重扩散风环（强烈突出戳击的贯穿速度感）
        for (const ringIdx of [0, 1]) {
          const rx = len * (0.28 + ringIdx * 0.28);
          const ry = (6 + k * 9) * (1 - ringIdx * 0.22);
          ctx.globalAlpha = alpha * (0.8 - ringIdx * 0.22);
          ctx.strokeStyle = ringIdx === 0 ? '#fff6cf' : facColor;
          ctx.lineWidth = 2.2;
          ctx.beginPath();
          ctx.ellipse(rx, 0, 3.2 + k * 2, ry, 0, 0, Math.PI * 2);
          ctx.stroke();
        }
      }
    } else if (style === 'bow') {
      // 拉弓蓄力箭尖闪光 (0.15..0.45) + 撒放弓弦轻震 (0.44..0.72)
      const bx = f * drawH * 0.3;
      const by = handY - 2;
      if (p >= 0.15 && p < 0.45) {
        const k = Math.sin(((p - 0.15) / 0.3) * Math.PI);
        ctx.globalAlpha = 0.85 * k;
        ctx.fillStyle = '#fff7cc';
        ctx.beginPath();
        ctx.arc(bx, by, 4 * k + 1.5, 0, Math.PI * 2);
        ctx.fill();
      } else if (p >= 0.45 && p < 0.72) {
        const k = (p - 0.45) / 0.27;
        ctx.globalAlpha = (1 - k) * 0.75;
        ctx.strokeStyle = '#fff2c2';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(bx, by, 5 + k * 11, -0.9, 0.9);
        ctx.stroke();
      }
    } else if (style === 'cast') {
      // 施法聚能光环与拂出法波
      const mx = f * drawH * 0.28;
      const my = handY - 6;
      const alpha = Math.sin(p * Math.PI);
      ctx.globalAlpha = alpha * 0.8;
      ctx.strokeStyle = u.visualFaction === 'huang' ? '#d48aff' : facColor;
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.arc(mx, my, 6 + p * 14, 0, Math.PI * 2);
      ctx.stroke();
      ctx.fillStyle = '#fff9de';
      ctx.globalAlpha = alpha * 0.4;
      ctx.beginPath();
      ctx.arc(mx, my, 4 + p * 6, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  private drawStatusAndBars(
    ctx: CanvasRenderingContext2D,
    u: UnitEntity,
    drawH: number,
  ): void {
    const topY = -drawH - 6;

    if (u.shieldRemaining > 0) {
      ctx.strokeStyle = 'rgba(130, 246, 188, 0.9)';
      ctx.fillStyle = 'rgba(130, 246, 188, 0.14)';
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.arc(0, -drawH * 0.48, drawH * 0.52, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }
    if (u.stunRemaining > 0) {
      ctx.fillStyle = 'rgba(136, 228, 255, 0.36)';
      ctx.strokeStyle = '#c8f5ff';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.roundRect(-drawH * 0.35, -drawH + 2, drawH * 0.7, drawH, 8);
      ctx.fill();
      ctx.stroke();
    }
    if (u.burnRemaining > 0) {
      ctx.fillStyle = 'rgba(255, 114, 34, 0.92)';
      ctx.beginPath();
      ctx.arc(0, topY - 4, 5, 0, Math.PI * 2);
      ctx.fill();
    }
    if (u.fearRemaining > 0) {
      ctx.fillStyle = '#ffcf4d';
      ctx.strokeStyle = '#2a180a';
      ctx.lineWidth = 3;
      ctx.font = '900 15px "Microsoft YaHei", sans-serif';
      ctx.textAlign = 'center';
      ctx.strokeText('!', 0, topY - 8);
      ctx.fillText('!', 0, topY - 8);
    }

    // 原版《城邦争霸》路旁宝箱守卫酣睡「ZZZ」红边气泡与惊醒「!」提示
    if (u.isSleeping) {
      const bob = Math.sin(u.animTime * 2.6 + u.id) * 2.4;
      ctx.save();
      ctx.translate(10, topY - 12 + bob);
      ctx.fillStyle = 'rgba(255, 250, 244, 0.95)';
      ctx.strokeStyle = '#d63629';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(0, 0, 11, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      // 小三角气泡尾
      ctx.beginPath();
      ctx.moveTo(-6, 8);
      ctx.lineTo(-11, 14);
      ctx.lineTo(-1, 10);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = '#c92a1d';
      ctx.font = '900 9.5px "Microsoft YaHei", sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('Zz', 0.5, 0.5);
      ctx.restore();
      return;
    }

    if (u.wakeAlertTimer > 0) {
      ctx.save();
      ctx.translate(0, topY - 14);
      ctx.fillStyle = '#ffdf4d';
      ctx.strokeStyle = '#8f1d14';
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.arc(0, 0, 10, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#8f1d14';
      ctx.font = '900 13px "Microsoft YaHei", sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('!', 0, 0.5);
      ctx.restore();
    }

    if (u.hp < u.maxHp || u.isHero || u.isBoss) {
      const bw = u.isBoss ? 54 : u.isHero ? 42 : 24;
      const by = topY;
      const ratio = Math.max(0, Math.min(1, u.hp / u.maxHp));
      ctx.fillStyle = 'rgba(22, 15, 10, 0.85)';
      ctx.beginPath();
      ctx.roundRect(-bw / 2 - 1, by - 1, bw + 2, 6, 3);
      ctx.fill();
      ctx.fillStyle =
        u.owner === 'player'
          ? '#4de680'
          : u.owner === 'enemy'
            ? getVisualFactionColor(u.visualFaction)
            : u.owner === 'enemy2'
              ? getVisualFactionColor(u.visualFaction)
              : '#d4cbb8';
      ctx.beginPath();
      ctx.roundRect(-bw / 2, by, Math.max(0, bw * ratio), 4, 2);
      ctx.fill();
    }

    if (u.isHero || u.isBoss) {
      const tag =
        u.owner === 'player'
          ? u.def.name
          : `[${u.visualFaction === 'shu' ? '蜀' : u.visualFaction === 'wei' ? '魏' : u.visualFaction === 'wu' ? '吴' : '黄'}]${u.def.name}`;
      ctx.font = 'bold 11px "Microsoft YaHei", sans-serif';
      const tw = ctx.measureText(tag).width;
      ctx.fillStyle = u.isBoss
        ? 'rgba(54, 18, 82, 0.9)'
        : u.owner === 'player'
          ? 'rgba(42, 27, 14, 0.88)'
          : 'rgba(52, 16, 16, 0.9)';
      ctx.strokeStyle = u.isBoss
        ? '#c97cff'
        : u.owner === 'player'
          ? '#e5b842'
          : getVisualFactionColor(u.visualFaction);
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.roundRect(-tw / 2 - 6, topY - 19, tw + 12, 15, 5);
      ctx.fill();
      ctx.stroke();
      ctx.textAlign = 'center';
      ctx.fillStyle = u.isBoss ? '#f2ccff' : u.owner === 'player' ? '#ffeb99' : '#ffd8c4';
      ctx.fillText(tag, 0, topY - 8);
    }
  }
}
