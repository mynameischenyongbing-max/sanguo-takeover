import { getFactionSpells } from '../data/spells';
import { Camera, STAGE_HEIGHT, STAGE_WIDTH } from './Camera';
import { getCityBuildPlotPos } from './City';
import { isPointOnRoadNetwork } from './RoadGeometry';
import type { Game } from './Game';
import type { MapRenderer } from './MapRenderer';
import type { UnitEntity } from './Unit';

export class InputController {
  private keysDown = new Set<string>();
  private boxSelecting = false;
  private boxMoved = false;
  private boxStartX = 0;
  private boxStartY = 0;

  /** 原版《城邦争霸》拖拽粗拱弧箭头调兵状态（从己方城池或头顶兵团圆章直接拖向目标！） */
  private dispatchDragging = false;
  private dispatchMoved = false;
  private dispatchStartSx = 0;
  private dispatchStartSy = 0;
  private dispatchOriginWx = 0;
  private dispatchOriginWy = 0;
  private dispatchUnitIds: number[] = [];
  private dispatchSourceCityId: string | null = null;

  private panning = false;
  private panButton: 1 | 2 = 2;
  private panMoved = false;
  private panStartX = 0;
  private panStartY = 0;
  private camStartX = 0;
  private camStartY = 0;

  private minimapDragging = false;
  private lastUnitClickId = -1;
  private lastUnitClickAt = 0;

  constructor(
    private canvas: HTMLCanvasElement,
    private game: Game,
    private camera: Camera,
    private renderer: MapRenderer,
  ) {
    this.bindEvents();
  }

  private getStageCoords(e: MouseEvent): { sx: number; sy: number } {
    const rect = this.canvas.getBoundingClientRect();
    const sx = ((e.clientX - rect.left) / rect.width) * STAGE_WIDTH;
    const sy = ((e.clientY - rect.top) / rect.height) * STAGE_HEIGHT;
    return { sx, sy };
  }

  private jumpCameraByMinimap(sx: number, sy: number): void {
    const mm = this.renderer.getMinimapRect();
    const rx = Math.max(0, Math.min(1, (sx - mm.x) / mm.w));
    const ry = Math.max(0, Math.min(1, (sy - mm.y) / mm.h));
    this.camera.centerOn(
      rx * this.game.template.worldWidth,
      ry * this.game.template.worldHeight,
    );
  }

  private bindEvents(): void {
    this.canvas.addEventListener('mousedown', (e) => {
      if (this.game.screen !== 'playing') return;
      const { sx, sy } = this.getStageCoords(e);

      // 点击或按住 2D 沙盘小地图直接定位/拖拽全局视角
      const mm = this.renderer.getMinimapRect();
      if (
        e.button === 0 &&
        sx >= mm.x &&
        sx <= mm.x + mm.w &&
        sy >= mm.y &&
        sy <= mm.y + mm.h
      ) {
        this.minimapDragging = true;
        this.jumpCameraByMinimap(sx, sy);
        return;
      }

      if (!this.camera.isInsideBattlefield(sy)) return;

      // 右键/中键：短点为调动所选部队（或取消瞄准），按住拖拽为自由移动 2D 视角
      if (e.button === 2 || e.button === 1) {
        this.panning = true;
        this.panButton = e.button === 1 ? 1 : 2;
        this.panMoved = false;
        this.panStartX = sx;
        this.panStartY = sy;
        this.camStartX = this.camera.x;
        this.camStartY = this.camera.y;
        return;
      }

      // 左键：支持原版《城邦争霸》从己方城池/兵团圆章直接拖出拱弧大箭头调兵，空地拖拽则为 RTS 框选
      if (e.button === 0) {
        if (!this.game.targeting) {
          const { wx, wy } = this.camera.screenToWorld(sx, sy);

          // A. 命中我方头顶兵团圆章或我方士兵：按住拖拽可随时拉出弧线大箭头中途改道！
          const hitMed = this.renderer.findPlayerMedallionAtScreen(sx, sy, 22);
          const hitUnit = !hitMed ? this.findPlayerUnitAt(wx, wy, 24) : null;
          if (hitMed || hitUnit) {
            const seedIds = hitMed ? hitMed.unitIds : [hitUnit!.id];
            const anyAlreadySelected = seedIds.some((id) =>
              this.game.selectedUnitIds.has(id),
            );
            const ids =
              anyAlreadySelected && this.game.selectedUnitIds.size > 0
                ? Array.from(this.game.selectedUnitIds)
                : seedIds;
            this.dispatchDragging = true;
            this.dispatchMoved = false;
            this.dispatchStartSx = sx;
            this.dispatchStartSy = sy;
            this.dispatchOriginWx = hitMed ? hitMed.worldX : hitUnit!.x;
            this.dispatchOriginWy = hitMed ? hitMed.worldY : hitUnit!.y;
            this.dispatchUnitIds = ids;
            this.dispatchSourceCityId = null;
            return;
          }

          // B. 命中己方城池（且未点在城周木牌建造桩上）：按住向外拖拽即派遣本城待命驻军出击；短点则打开城池控制台！
          const hitPlot = this.findPlayerTownPlotAt(wx, wy, 23);
          const hitTower = this.findTowerSlotAt(wx, wy, 32);
          const hitOwnedCity =
            !hitPlot && !hitTower ? this.findCityAt(wx, wy, 60) : null;
          if (
            hitOwnedCity &&
            hitOwnedCity.owner === 'player' &&
            !hitOwnedCity.isRuins
          ) {
            const garrisonIds = this.game.units
              .filter(
                (u) =>
                  u.isAlive &&
                  u.owner === 'player' &&
                  Math.hypot(u.x - hitOwnedCity.x, u.y - hitOwnedCity.y) <= 165,
              )
              .map((u) => u.id);
            this.dispatchDragging = true;
            this.dispatchMoved = false;
            this.dispatchStartSx = sx;
            this.dispatchStartSy = sy;
            this.dispatchOriginWx = hitOwnedCity.x;
            this.dispatchOriginWy = hitOwnedCity.y;
            this.dispatchUnitIds = garrisonIds;
            this.dispatchSourceCityId = hitOwnedCity.id;
            return;
          }
        }

        this.boxSelecting = true;
        this.boxMoved = false;
        this.boxStartX = sx;
        this.boxStartY = sy;
      }
    });

    window.addEventListener('mousemove', (e) => {
      const { sx, sy } = this.getStageCoords(e);
      this.renderer.mouseInBattlefield = this.camera.isInsideBattlefield(sy);
      const w = this.camera.screenToWorld(sx, sy);
      this.renderer.mouseWorldX = w.wx;
      this.renderer.mouseWorldY = w.wy;

      if (this.minimapDragging && this.game.screen === 'playing') {
        this.jumpCameraByMinimap(sx, sy);
        return;
      }

      if (this.panning && this.game.screen === 'playing') {
        const dx = sx - this.panStartX;
        const dy = sy - this.panStartY;
        if (Math.hypot(dx, dy) > 7) {
          this.panMoved = true;
        }
        if (this.panMoved) {
          this.camera.x = this.camStartX - dx;
          this.camera.y = this.camStartY - dy;
          this.camera.clamp();
        }
        return;
      }

      if (this.dispatchDragging && this.game.screen === 'playing') {
        const dist = Math.hypot(sx - this.dispatchStartSx, sy - this.dispatchStartSy);
        if (dist > 14 && this.dispatchUnitIds.length > 0) {
          this.dispatchMoved = true;
          const snapped = this.resolveDispatchSnapTarget(w.wx, w.wy);
          this.renderer.dragDispatchPreview = {
            fromWorldX: this.dispatchOriginWx,
            fromWorldY: this.dispatchOriginWy,
            toWorldX: snapped.x,
            toWorldY: snapped.y,
            unitCount: this.dispatchUnitIds.length,
            targetKind: snapped.kind,
          };
        } else {
          this.renderer.dragDispatchPreview = null;
        }
        return;
      }

      if (this.boxSelecting && this.game.screen === 'playing' && !this.game.targeting) {
        const dx = sx - this.boxStartX;
        const dy = sy - this.boxStartY;
        if (Math.hypot(dx, dy) > 6) {
          this.boxMoved = true;
          this.renderer.selectionBox = {
            x1: this.boxStartX,
            y1: this.boxStartY,
            x2: sx,
            y2: sy,
          };
        }
      }
    });

    window.addEventListener('mouseup', (e) => {
      if (this.minimapDragging) {
        this.minimapDragging = false;
        return;
      }

      if (this.panning && (e.button === 2 || e.button === 1)) {
        const wasMoved = this.panMoved;
        const btn = this.panButton;
        this.panning = false;
        this.panMoved = false;
        if (!wasMoved && btn === 2 && this.game.screen === 'playing') {
          if (this.game.targeting) {
            this.game.cancelTargeting();
          } else {
            const { sx, sy } = this.getStageCoords(e);
            if (this.camera.isInsideBattlefield(sy)) {
              const { wx, wy } = this.camera.screenToWorld(sx, sy);
              this.handleRightClick(wx, wy);
            }
          }
        }
        return;
      }

      if (this.dispatchDragging && e.button === 0) {
        const wasMoved = this.dispatchMoved;
        const unitIds = [...this.dispatchUnitIds];
        const sourceCityId = this.dispatchSourceCityId;
        this.dispatchDragging = false;
        this.dispatchMoved = false;
        this.dispatchUnitIds = [];
        this.dispatchSourceCityId = null;
        this.renderer.dragDispatchPreview = null;

        if (this.game.screen !== 'playing') return;
        const { sx, sy } = this.getStageCoords(e);
        const { wx, wy } = this.camera.screenToWorld(sx, sy);

        if (wasMoved && unitIds.length > 0) {
          const snapped = this.resolveDispatchSnapTarget(wx, wy);
          this.game.selectUnits(unitIds, false);
          this.game.commandUnitsToPoint(unitIds, snapped.x, snapped.y);
          return;
        }

        // 未发生拖拽（短点击）：点击城池则打开该城弧形控制台，点击兵团圆章/士兵则选中该队
        if (sourceCityId) {
          this.game.selectCity(sourceCityId);
          return;
        }
        const hitMed = this.renderer.findPlayerMedallionAtScreen(sx, sy, 22);
        if (hitMed) {
          this.game.selectUnits(hitMed.unitIds, e.shiftKey);
          this.game.emitSound('click');
          return;
        }
        this.handleBattlefieldLeftClick(wx, wy, e.shiftKey);
        return;
      }

      if (!this.boxSelecting || e.button !== 0) return;
      const wasBoxMoved = this.boxMoved;
      this.boxSelecting = false;
      this.boxMoved = false;
      const box = this.renderer.selectionBox;
      this.renderer.selectionBox = null;

      if (this.game.screen !== 'playing') return;

      if (wasBoxMoved && box) {
        const w1 = this.camera.screenToWorld(box.x1, box.y1);
        const w2 = this.camera.screenToWorld(box.x2, box.y2);
        this.game.selectUnitsInWorldRect(w1.wx, w1.wy, w2.wx, w2.wy, e.shiftKey);
        return;
      }

      const { sx, sy } = this.getStageCoords(e);
      if (!this.camera.isInsideBattlefield(sy)) return;
      const { wx, wy } = this.camera.screenToWorld(sx, sy);
      this.handleBattlefieldLeftClick(wx, wy, e.shiftKey);
    });

    this.canvas.addEventListener('contextmenu', (e) => {
      e.preventDefault();
    });

    this.canvas.addEventListener(
      'wheel',
      (e) => {
        if (this.game.screen !== 'playing') return;
        e.preventDefault();
        if (e.shiftKey) {
          this.camera.pan(e.deltaY * 0.65, 0);
        } else {
          this.camera.pan(e.deltaX * 0.65, e.deltaY * 0.65);
        }
      },
      { passive: false },
    );

    window.addEventListener('keydown', (e) => {
      this.keysDown.add(e.code);
      this.handleKeyDown(e);
    });

    window.addEventListener('keyup', (e) => {
      this.keysDown.delete(e.code);
    });

    window.addEventListener('blur', () => {
      this.keysDown.clear();
      this.boxSelecting = false;
      this.dispatchDragging = false;
      this.panning = false;
      this.minimapDragging = false;
      this.renderer.selectionBox = null;
      this.renderer.dragDispatchPreview = null;
    });
  }

  public update(dt: number): void {
    if (this.game.screen !== 'playing') return;
    const panSpeed = 580;
    let dx = 0;
    let dy = 0;
    if (this.keysDown.has('KeyA') || this.keysDown.has('ArrowLeft')) dx -= 1;
    if (this.keysDown.has('KeyD') || this.keysDown.has('ArrowRight')) dx += 1;
    if (this.keysDown.has('ArrowUp')) dy -= 1;
    if (this.keysDown.has('ArrowDown')) dy += 1;
    if (dx !== 0 || dy !== 0) {
      this.camera.pan(dx * panSpeed * dt, dy * panSpeed * dt);
    }
  }

  private handleRightClick(wx: number, wy: number): void {
    if (this.game.selectedUnitIds.size > 0) {
      this.game.commandSelectedUnitsToPoint(wx, wy);
    }
  }

  private handleBattlefieldLeftClick(
    wx: number,
    wy: number,
    shiftKey: boolean,
  ): void {
    // 1. 技能瞄准优先
    if (this.game.targeting) {
      const t = this.game.targeting;
      if (t.kind === 'spell') {
        if (t.target === 'friendly_city') {
          const hit = this.findCityAt(wx, wy, 64);
          if (hit && hit.owner === 'player' && hit.type !== 'tower_slot') {
            this.game.castSpell(t.id, hit.x, hit.y, hit.id);
          } else {
            this.game.pushToast('目标无效', '请选择一座己方城池施放援军。', '提示');
          }
        } else {
          this.game.castSpell(t.id, wx, wy);
        }
      } else {
        this.game.castHeroSkill(t.id, wx, wy);
      }
      return;
    }

    // 2. 点击箭塔木牌桩建塔
    const hitTower = this.findTowerSlotAt(wx, wy, 36);
    if (hitTower) {
      if (!this.game.buildTowerAt(hitTower.id)) {
        if (!hitTower.hasTower && hitTower.towerBuildRemaining <= 0) {
          this.game.pushToast('无法建塔', '需先占领关联城池且备足 50 金。', '提示');
        }
      }
      return;
    }

    // 2.5 点击己方城镇四周实地「⚒ 木牌建造桩」：选中该木牌槽并在底部弧形控制台展开农庄/矿坊/石碑建造
    const hitPlot = this.findPlayerTownPlotAt(wx, wy, 24);
    if (hitPlot) {
      const slotState = hitPlot.city.slots[hitPlot.slotIndex];
      if (!slotState) {
        this.game.selectTownBuildPlot(hitPlot.city.id, hitPlot.slotIndex);
      } else {
        this.game.selectCity(hitPlot.city.id);
      }
      return;
    }

    // 3. 点选我方士兵或武将（双击自动选中附近 175px 内全军）
    const hitPlayerUnit = this.findPlayerUnitAt(wx, wy, 24);
    if (hitPlayerUnit) {
      const now = performance.now();
      if (
        !shiftKey &&
        hitPlayerUnit.id === this.lastUnitClickId &&
        now - this.lastUnitClickAt < 340
      ) {
        const nearby = this.game.units
          .filter(
            (u) =>
              u.isAlive &&
              u.owner === 'player' &&
              Math.hypot(u.x - hitPlayerUnit.x, u.y - hitPlayerUnit.y) <= 175,
          )
          .map((u) => u.id);
        this.game.selectUnits(nearby, false);
        this.game.emitSound('click');
        this.lastUnitClickId = -1;
        return;
      }
      this.lastUnitClickId = hitPlayerUnit.id;
      this.lastUnitClickAt = now;

      if (shiftKey && this.game.selectedUnitIds.has(hitPlayerUnit.id)) {
        this.game.selectedUnitIds.delete(hitPlayerUnit.id);
        this.game.notifyUI();
      } else {
        this.game.selectUnits([hitPlayerUnit.id], shiftKey);
        this.game.emitSound('click');
      }
      return;
    }

    // 4. 点击城池：己方城池打开招兵建造面板；敌方/中立城在有选中部队时直接调动出击！
    const hitCity = this.findCityAt(wx, wy, 56);
    if (hitCity) {
      if (hitCity.owner === 'player' && !hitCity.isRuins) {
        this.game.selectCity(hitCity.id);
        return;
      }
      if (this.game.selectedUnitIds.size > 0) {
        this.game.commandSelectedUnitsToPoint(hitCity.x, hitCity.y);
      } else {
        this.game.pushToast(
          '调兵提示',
          '请先左键框选或点选己方士兵/武将，再点击道路、空地或敌城调动！',
          '提示',
        );
      }
      return;
    }

    // 5. 若当前已选中我方部队：左键点击敌方单位、道路或空旷战区直接调动前往；点远草坪则取消选择
    if (this.game.selectedUnitIds.size > 0) {
      const hitEnemy = this.findHostileUnitAt(wx, wy, 28);
      if (
        hitEnemy ||
        isPointOnRoadNetwork(this.game.template, this.game.level.theme, wx, wy, 14)
      ) {
        this.game.commandSelectedUnitsToPoint(
          hitEnemy ? hitEnemy.x : wx,
          hitEnemy ? hitEnemy.y : wy,
        );
      } else {
        this.game.clearUnitSelection();
      }
    }
  }

  private findPlayerUnitAt(wx: number, wy: number, radius: number): UnitEntity | null {
    let best: UnitEntity | null = null;
    let bestD = radius;
    for (const u of this.game.units) {
      if (!u.isAlive || u.owner !== 'player') continue;
      // 略微照顾人物立绘中心（脚底上方 14px）
      const d = Math.hypot(u.x - wx, u.y - 12 - wy);
      const r = u.isHero ? radius + 6 : radius;
      if (d <= r && d < bestD + (u.isHero ? 6 : 0)) {
        bestD = d;
        best = u;
      }
    }
    return best;
  }

  private findHostileUnitAt(wx: number, wy: number, radius: number): UnitEntity | null {
    for (const u of this.game.units) {
      if (!u.isAlive || !this.game.isHostile('player', u.owner)) continue;
      if (Math.hypot(u.x - wx, u.y - 12 - wy) <= radius) {
        return u;
      }
    }
    return null;
  }

  private findPlayerTownPlotAt(wx: number, wy: number, radius: number) {
    const W = this.game.template.worldWidth;
    const H = this.game.template.worldHeight;
    for (const c of this.game.cities) {
      if (c.type !== 'town' || c.owner !== 'player' || c.isRuins) continue;
      for (let idx = 0; idx < 3; idx++) {
        const p = getCityBuildPlotPos(c, idx, W, H);
        if (Math.hypot(p.x - wx, p.y - wy) <= radius) {
          return { city: c, slotIndex: idx };
        }
      }
    }
    return null;
  }

  private resolveDispatchSnapTarget(
    wx: number,
    wy: number,
  ): { x: number; y: number; kind: 'attack' | 'friendly' | 'move' } {
    const hitCity = this.findCityAt(wx, wy, 64);
    if (hitCity) {
      const kind =
        hitCity.owner === 'player' ||
        (hitCity.owner === 'enemy2' && !this.game.isHostile('player', 'enemy2'))
          ? 'friendly'
          : 'attack';
      return { x: hitCity.x, y: hitCity.y, kind };
    }
    for (const chest of this.game.treasures) {
      if (!chest.opened && Math.hypot(chest.def.x - wx, chest.def.y - wy) <= 40) {
        return { x: chest.def.x, y: chest.def.y, kind: 'attack' };
      }
    }
    const hitHostile = this.findHostileUnitAt(wx, wy, 38);
    if (hitHostile) {
      return { x: hitHostile.x, y: hitHostile.y, kind: 'attack' };
    }
    return { x: wx, y: wy, kind: 'move' };
  }

  private findCityAt(wx: number, wy: number, radius: number) {
    let bestCity = null;
    let bestNorm = 1.0001;
    for (const c of this.game.cities) {
      if (c.type === 'tower_slot') continue;
      // 向上延伸热区至城楼屋脊与名牌下沿，方便从城身任意位置直接拖出拱弧大箭头
      const rx = c.type === 'capital' ? radius + 8 : radius + 2;
      const ry = c.type === 'capital' ? radius + 16 : radius + 10;
      const dx = (wx - c.x) / rx;
      const dy = (wy - (c.y - 12)) / ry;
      const norm = Math.hypot(dx, dy);
      if (norm <= bestNorm) {
        bestNorm = norm;
        bestCity = c;
      }
    }
    return bestCity;
  }

  private findTowerSlotAt(wx: number, wy: number, radius: number) {
    for (const c of this.game.cities) {
      if (c.type !== 'tower_slot') continue;
      if (Math.hypot(c.x - wx, c.y - wy) <= radius) {
        return c;
      }
    }
    return null;
  }

  private handleKeyDown(e: KeyboardEvent): void {
    if (this.game.screen === 'dialogue') {
      if (e.code === 'Space' || e.code === 'Enter') {
        e.preventDefault();
        this.game.advanceDialogue();
      }
      return;
    }

    if (this.game.screen === 'paused') {
      if (e.code === 'Escape' || e.code === 'Space') {
        e.preventDefault();
        this.game.togglePause();
      }
      return;
    }

    if (this.game.screen !== 'playing') return;

    if (e.code === 'Escape') {
      e.preventDefault();
      if (this.game.targeting) {
        this.game.cancelTargeting();
      } else if (this.game.selectedBuildPlot) {
        this.game.clearSelectedBuildPlot();
      } else if (this.game.selectedUnitIds.size > 0) {
        this.game.clearUnitSelection();
      } else if (this.game.cityPanelOpen) {
        this.game.toggleCityPanel(false);
      } else {
        this.game.togglePause();
      }
      return;
    }

    if (e.code === 'KeyB') {
      e.preventDefault();
      const owned = this.game.cities.filter(
        (c) => c.owner === 'player' && c.type !== 'tower_slot' && !c.isRuins,
      );
      if (!this.game.cityPanelOpen && owned.length > 0) {
        const cur = owned.find((c) => c.id === this.game.selectedCityId) ?? owned[0];
        this.game.selectCity(cur.id);
      } else if (owned.length > 1 && this.game.selectedCityId) {
        const idx = owned.findIndex((c) => c.id === this.game.selectedCityId);
        const next = owned[(idx + 1) % owned.length];
        this.game.selectCity(next.id);
        this.camera.centerOn(next.x, next.y);
      } else {
        this.game.toggleCityPanel();
      }
      return;
    }

    if (e.code === 'F1') {
      e.preventDefault();
      const n = this.game.selectAllPlayerUnits(true);
      if (n > 0) {
        const first = this.game.getSelectedPlayerUnits()[0];
        if (first) this.camera.centerOn(first.x, first.y);
      } else {
        this.game.pushToast('暂无在阵武将', '点击左下角名将圆章即可派遣武将出阵！', '提示');
      }
      return;
    }

    if (e.code === 'F2') {
      e.preventDefault();
      this.game.selectAllPlayerUnits(false);
      return;
    }

    if (e.code === 'F3') {
      e.preventDefault();
      const cid = this.game.selectedCityId ?? 'cap_a';
      this.game.selectPlayerUnitsNearCity(cid, 165);
      return;
    }

    if (e.code === 'KeyH' || e.code === 'KeyS') {
      e.preventDefault();
      this.game.holdSelectedUnitsPosition();
      return;
    }

    if (e.code === 'KeyC') {
      if (this.game.selectedCityId) {
        e.preventDefault();
        this.game.upgradeCity(this.game.selectedCityId);
      }
      return;
    }

    // Z / X / V 快捷兴建当前选中木牌桩（或选中城镇首个空木牌槽）：农庄(Z) / 矿坊(X) / 石碑(V)
    if (e.code === 'KeyZ' || e.code === 'KeyX' || e.code === 'KeyV') {
      const bType =
        e.code === 'KeyZ' ? 'farm' : e.code === 'KeyX' ? 'market' : 'altar';
      const plot = this.game.selectedBuildPlot;
      if (plot) {
        e.preventDefault();
        this.game.buildInCitySlot(plot.cityId, plot.slotIndex, bType);
      } else if (this.game.selectedCityId) {
        const c = this.game.getCity(this.game.selectedCityId);
        if (c && c.type === 'town' && c.owner === 'player') {
          const emptyIdx = c.slots.findIndex((s) => s === null);
          if (emptyIdx >= 0) {
            e.preventDefault();
            this.game.buildInCitySlot(c.id, emptyIdx, bType);
          }
        }
      }
      return;
    }

    // F 键快捷在当前选中城池关联的箭塔桩建箭楼
    if (e.code === 'KeyF') {
      if (this.game.selectedCityId) {
        const slot = this.game.cities.find(
          (c) =>
            c.type === 'tower_slot' &&
            c.near === this.game.selectedCityId &&
            !c.hasTower &&
            c.towerBuildRemaining <= 0,
        );
        if (slot) {
          e.preventDefault();
          this.game.buildTowerAt(slot.id);
        }
      }
      return;
    }

    // G 键施放奇门法坛解锁的终极禁咒「☄ 天火陨星」
    if (e.code === 'KeyG') {
      e.preventDefault();
      this.game.beginTargeting('spell', 'meteor');
      return;
    }

    if (e.code === 'Space') {
      e.preventDefault();
      this.game.togglePause();
      return;
    }

    if (e.code === 'Tab') {
      e.preventDefault();
      this.game.cycleSpeed();
      return;
    }

    if (e.code.startsWith('Digit')) {
      const num = Number(e.code.replace('Digit', ''));
      if (num >= 1 && num <= 7 && this.game.selectedCityId) {
        const list = this.game.getAvailableUnitsForTab(this.game.activeUnitTab);
        const unitDef = list[num - 1];
        if (unitDef) {
          this.game.enqueuePlayerUnit(this.game.selectedCityId, unitDef.id);
        }
        return;
      }
      // 8 / 9 / 0 快捷锻造三系兵种军械升阶：8 步兵甲刃 / 9 弓谋奇械 / 0 铁骑鞍铠
      if (num === 8 || num === 9 || num === 0) {
        const track =
          num === 8 ? 'infantry' : num === 9 ? 'ranged' : 'cavalry';
        const check = this.game.canUpgradeArmory(track, 'player');
        if (check.ok) {
          this.game.upgradeArmory(track, 'player');
        } else if (check.reason) {
          this.game.pushToast('军械锻造受限', check.reason, '提示');
        }
      }
      return;
    }

    const skillKeys = ['KeyQ', 'KeyW', 'KeyE', 'KeyR', 'KeyT', 'KeyY', 'KeyU'];
    const idx = skillKeys.indexOf(e.code);
    if (idx !== -1) {
      const spells = getFactionSpells(this.game.playerFaction);
      if (idx < spells.length) {
        this.game.beginTargeting('spell', spells[idx].id);
      } else {
        const heroSlot = this.game.heroes[idx - spells.length];
        if (heroSlot) {
          this.game.beginTargeting('hero', heroSlot.def.id);
        }
      }
    }
  }
}
