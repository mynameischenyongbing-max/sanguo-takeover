import type { Owner, UnitClass } from '../types';

export const PROJECTILE_SPEED = 320;

export interface ProjectileParams {
  id: number;
  owner: Owner;
  x: number;
  y: number;
  targetX: number;
  targetY: number;
  targetUnitId?: number | null;
  targetCityId?: string | null;
  damage: number;
  attackerCls: UnitClass;
  buildingMult: number;
  damageMult?: number;
  sourceUnitId?: number;
  sourceHeroId?: string | null;
  aoeRadius?: number;
  slowPct?: number;
  slowDuration?: number;
  burnDps?: number;
  burnDuration?: number;
  isFire?: boolean;
  speed?: number;
  color: string;
  kind?: 'arrow' | 'orb' | 'boulder' | 'fireball';
}

export class ProjectileEntity {
  public readonly id: number;
  public readonly owner: Owner;
  public x: number;
  public y: number;
  public targetX: number;
  public targetY: number;
  public readonly targetUnitId: number | null;
  public readonly targetCityId: string | null;
  public readonly damage: number;
  public readonly attackerCls: UnitClass;
  public readonly buildingMult: number;
  public readonly damageMult: number;
  public readonly sourceUnitId?: number;
  public readonly sourceHeroId?: string | null;
  public readonly aoeRadius: number;
  public readonly slowPct: number;
  public readonly slowDuration: number;
  public readonly burnDps: number;
  public readonly burnDuration: number;
  public readonly isFire: boolean;
  public readonly speed: number;
  public readonly color: string;
  public readonly kind: 'arrow' | 'orb' | 'boulder' | 'fireball';

  public angle = 0;
  public done = false;

  constructor(params: ProjectileParams) {
    this.id = params.id;
    this.owner = params.owner;
    this.x = params.x;
    this.y = params.y;
    this.targetX = params.targetX;
    this.targetY = params.targetY;
    this.targetUnitId = params.targetUnitId ?? null;
    this.targetCityId = params.targetCityId ?? null;
    this.damage = params.damage;
    this.attackerCls = params.attackerCls;
    this.buildingMult = params.buildingMult;
    this.damageMult = params.damageMult ?? 1.0;
    this.sourceUnitId = params.sourceUnitId;
    this.sourceHeroId = params.sourceHeroId;
    this.aoeRadius = params.aoeRadius ?? 0;
    this.slowPct = params.slowPct ?? 0;
    this.slowDuration = params.slowDuration ?? 0;
    this.burnDps = params.burnDps ?? 0;
    this.burnDuration = params.burnDuration ?? 0;
    this.isFire = params.isFire ?? false;
    this.speed = params.speed ?? PROJECTILE_SPEED;
    this.color = params.color;
    this.kind = params.kind ?? 'arrow';
    this.angle = Math.atan2(this.targetY - this.y, this.targetX - this.x);
  }

  public update(dt: number, trackX?: number, trackY?: number): boolean {
    if (this.done) return true;
    if (trackX !== undefined && trackY !== undefined) {
      this.targetX = trackX;
      this.targetY = trackY;
    }

    const dx = this.targetX - this.x;
    const dy = this.targetY - this.y;
    const dist = Math.hypot(dx, dy);
    const step = this.speed * dt;
    this.angle = Math.atan2(dy, dx);

    if (dist <= step || dist < 1e-3) {
      this.x = this.targetX;
      this.y = this.targetY;
      this.done = true;
      return true;
    }

    this.x += (dx / dist) * step;
    this.y += (dy / dist) * step;
    return false;
  }
}
