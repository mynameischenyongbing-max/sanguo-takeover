import type { EventDef } from '../types';
import { EVENTS, EVENT_MAP } from '../data/events';
import { UNIT_MAP } from '../data/units';
import type { Game } from './Game';

export class EventManager {
  public triggeredIds = new Set<string>();
  public nextCheckAt = 30.0;

  // 限时事件与全局法术增益计时器
  public locustRemaining = 0;
  public fogRemaining = 0;
  public plagueRemaining = 0;
  public drumsRemaining = 0;
  public infightingRemaining = 0;
  public nightRaidPending = false;

  // 本局永久事件加成
  public bonusPopCap = 0;
  public siegeAtkMult = 1.0;
  public heroAtkMult = 1.0;

  // 法术与曹操全局增益
  public inspireRemaining = 0;
  public farmOrderRemaining = 0;
  public weiWhipRemaining = 0;

  public reset(): void {
    this.triggeredIds.clear();
    this.nextCheckAt = 30.0;
    this.locustRemaining = 0;
    this.fogRemaining = 0;
    this.plagueRemaining = 0;
    this.drumsRemaining = 0;
    this.infightingRemaining = 0;
    this.nightRaidPending = false;
    this.bonusPopCap = 0;
    this.siegeAtkMult = 1.0;
    this.heroAtkMult = 1.0;
    this.inspireRemaining = 0;
    this.farmOrderRemaining = 0;
    this.weiWhipRemaining = 0;
  }

  public tick(dt: number, elapsed: number, game: Game): void {
    if (this.locustRemaining > 0) this.locustRemaining = Math.max(0, this.locustRemaining - dt);
    if (this.fogRemaining > 0) this.fogRemaining = Math.max(0, this.fogRemaining - dt);
    if (this.plagueRemaining > 0) this.plagueRemaining = Math.max(0, this.plagueRemaining - dt);
    if (this.drumsRemaining > 0) this.drumsRemaining = Math.max(0, this.drumsRemaining - dt);
    if (this.infightingRemaining > 0) this.infightingRemaining = Math.max(0, this.infightingRemaining - dt);
    if (this.inspireRemaining > 0) this.inspireRemaining = Math.max(0, this.inspireRemaining - dt);
    if (this.farmOrderRemaining > 0) this.farmOrderRemaining = Math.max(0, this.farmOrderRemaining - dt);
    if (this.weiWhipRemaining > 0) this.weiWhipRemaining = Math.max(0, this.weiWhipRemaining - dt);

    if (elapsed >= this.nextCheckAt) {
      this.nextCheckAt += 20.0;
      if (Math.random() < 0.3) {
        this.triggerRandomEvent(game);
      }
    }
  }

  public triggerRandomEvent(game: Game): EventDef | null {
    const pool = EVENTS.filter((e) => !this.triggeredIds.has(e.id));
    if (pool.length === 0) return null;

    let totalWeight = 0;
    for (const e of pool) totalWeight += e.weight;
    let roll = Math.random() * totalWeight;
    let chosen = pool[pool.length - 1];
    for (const e of pool) {
      roll -= e.weight;
      if (roll <= 0) {
        chosen = e;
        break;
      }
    }

    this.applyEvent(chosen, game);
    return chosen;
  }

  public triggerEventById(id: string, game: Game): boolean {
    if (this.triggeredIds.has(id)) return false;
    const def = EVENT_MAP[id];
    if (!def) return false;
    this.applyEvent(def, game);
    return true;
  }

  private applyEvent(ev: EventDef, game: Game): void {
    this.triggeredIds.add(ev.id);

    switch (ev.id) {
      case 'locust':
        this.locustRemaining = 30;
        break;
      case 'fog':
        this.fogRemaining = 20;
        break;
      case 'harvest':
        game.playerEco.addFood(60, game.playerEco.getFoodCap(game.cities, 'player'));
        break;
      case 'caravan':
        game.playerEco.addGold(60);
        break;
      case 'refugees':
        this.bonusPopCap += 10;
        break;
      case 'scholar':
        game.playerEco.addStrategy(30);
        for (const [sid, cd] of game.spellCooldowns.entries()) {
          game.spellCooldowns.set(sid, Math.max(0, cd - 10));
        }
        break;
      case 'bandits': {
        const capB = game.getCity('cap_b');
        if (capB) {
          const path = game.getShortestPath('cap_b', 'cap_a');
          for (let i = 0; i < 4; i++) {
            game.spawnUnitDirect(
              UNIT_MAP.militia,
              'enemy',
              'warlord',
              capB.x - 18,
              capB.y + (i - 1.5) * 14,
              path,
              game.level.difficulty,
            );
          }
        }
        break;
      }
      case 'meteor':
        this.siegeAtkMult *= 1.25;
        break;
      case 'plague':
        this.plagueRemaining = 15;
        break;
      case 'volunteers': {
        const capA = game.getCity('cap_a');
        if (capA) {
          for (let i = 0; i < 6; i++) {
            const ang = (i / 6) * Math.PI * 2;
            const sx = capA.x + Math.cos(ang) * 26;
            const sy = capA.y + Math.sin(ang) * 20;
            const u = game.spawnUnitDirect(
              UNIT_MAP.militia,
              'player',
              game.playerFaction,
              sx,
              sy,
              ['cap_a'],
              1.0,
            );
            if (u) {
              u.lifetime = 30;
              u.setStandbyAt(sx, sy);
            }
          }
        }
        break;
      }
      case 'drums':
        this.drumsRemaining = 20;
        break;
      case 'infighting':
        this.infightingRemaining = 15;
        break;
      case 'night_raid':
        this.nightRaidPending = true;
        break;
      case 'oath':
        for (const u of game.units) {
          if (u.owner === 'player' && u.isAlive) {
            u.heal(u.maxHp * 0.3);
          }
        }
        break;
      case 'divine_weapon':
        this.heroAtkMult *= 1.3;
        break;
      default:
        break;
    }

    game.pushToast(ev.name, `${ev.text}（${ev.effect}）`, ev.category);
    game.emitSound('event');
  }
}
