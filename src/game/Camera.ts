import { WORLD_HEIGHT, WORLD_WIDTH } from '../data/maps';

export const STAGE_WIDTH = 1280;
export const STAGE_HEIGHT = 720;
export const HUD_TOP = 0;
export const SKILL_BAR_BOTTOM = 0;
export const VIEW_HEIGHT = STAGE_HEIGHT - HUD_TOP - SKILL_BAR_BOTTOM; // 720 全幅浮空大陆视口

export class Camera {
  public x = 0;
  public y = 0;
  public worldWidth = WORLD_WIDTH;
  public worldHeight = WORLD_HEIGHT;
  public readonly width = STAGE_WIDTH;
  public readonly height = VIEW_HEIGHT;

  public get maxX(): number {
    return Math.max(0, this.worldWidth - this.width);
  }

  public get maxY(): number {
    return Math.max(0, this.worldHeight - this.height);
  }

  public setWorldBounds(w: number, h: number): void {
    this.worldWidth = Math.max(this.width, w);
    this.worldHeight = Math.max(this.height, h);
    this.clamp();
  }

  public clamp(): void {
    if (this.x < 0) this.x = 0;
    if (this.x > this.maxX) this.x = this.maxX;
    if (this.y < 0) this.y = 0;
    if (this.y > this.maxY) this.y = this.maxY;
  }

  public pan(dx: number, dy = 0): void {
    this.x += dx;
    this.y += dy;
    this.clamp();
  }

  public centerOn(worldX: number, worldY?: number): void {
    this.x = worldX - this.width / 2;
    if (worldY !== undefined) {
      this.y = worldY - this.height / 2;
    }
    this.clamp();
  }

  public worldToScreen(wx: number, wy: number): { sx: number; sy: number } {
    const sx = wx - this.x;
    const sy = HUD_TOP + (wy - this.y);
    return { sx, sy };
  }

  public screenToWorld(sx: number, sy: number): { wx: number; wy: number } {
    const wx = sx + this.x;
    const clampedSy = Math.max(HUD_TOP, Math.min(HUD_TOP + VIEW_HEIGHT, sy));
    const wy = clampedSy - HUD_TOP + this.y;
    return { wx, wy };
  }

  public isInsideBattlefield(sy: number): boolean {
    return sy >= HUD_TOP && sy <= HUD_TOP + VIEW_HEIGHT;
  }
}
