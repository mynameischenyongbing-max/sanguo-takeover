import type { FactionId, Owner } from '../types';
import { CAPITAL_LEVELS, TOWN_LEVELS } from '../data/buildings';
import type { CityNode } from './City';

export interface IncomeModifiers {
  faction: FactionId;
  hasCaoCao: boolean;
  goldIncomeMult: number;
  foodIncomeMult: number;
  incomeScale: number;
}

export interface ResourceRates {
  goldPerSec: number;
  foodPerSec: number;
  strategyPerSec: number;
}

export const STRATEGY_CAP = 100;

export class EconomyState {
  public gold: number;
  public food: number;
  public strategy: number;
  private incomeAccum = 0;

  constructor(startGold: number, startFood: number, startStrategy: number) {
    this.gold = startGold;
    this.food = startFood;
    this.strategy = startStrategy;
  }

  public get goldDisplay(): number {
    return Math.floor(this.gold);
  }

  public get foodDisplay(): number {
    return Math.floor(this.food);
  }

  public get strategyDisplay(): number {
    return Math.floor(this.strategy);
  }

  public getFoodCap(cities: CityNode[], owner: Owner): number {
    let farms = 0;
    for (const c of cities) {
      if (c.owner !== owner || c.type !== 'town' || c.isRuins) continue;
      for (const s of c.slots) {
        if (s && s.type === 'farm' && s.buildRemaining <= 0) farms++;
      }
    }
    return 200 + 40 * farms;
  }

  public getPopCap(cities: CityNode[], owner: Owner, bonusPop = 0): number {
    let controlledCities = 0;
    let farms = 0;
    let levelBonus = 0;

    for (const c of cities) {
      if (c.owner !== owner) continue;
      if (c.type === 'capital') {
        controlledCities++;
        levelBonus += CAPITAL_LEVELS[c.level].popBonus;
      } else if (c.type === 'town' && !c.isRuins) {
        controlledCities++;
        levelBonus += TOWN_LEVELS[c.level].popBonus;
        for (const s of c.slots) {
          if (s && s.type === 'farm' && s.buildRemaining <= 0) farms++;
        }
      }
    }

    return 20 + 10 * controlledCities + 8 * farms + levelBonus + bonusPop;
  }

  public computeRates(
    cities: CityNode[],
    owner: Owner,
    mods: IncomeModifiers,
  ): ResourceRates {
    let gold = 0;
    let food = 0;
    let strategy = 0;

    for (const c of cities) {
      if (c.owner !== owner) continue;
      if (c.type === 'capital') {
        gold += 2;
        food += 2;
        strategy += 1;
      } else if (c.type === 'town' && !c.isRuins) {
        gold += 1;
        // 战略奇观据点经济加成（屯田粮仓 +6粮/s、烽火斥候台 +4计谋/s）
        if (c.landmark === 'granary') food += 6;
        if (c.landmark === 'beacon') strategy += 4;
        for (const s of c.slots) {
          if (!s || s.buildRemaining > 0) continue;
          if (s.type === 'market') {
            let marketRate = 4;
            if (mods.faction === 'wei') marketRate *= 1.2;
            if (mods.hasCaoCao) marketRate *= 1.15;
            gold += marketRate;
          } else if (s.type === 'farm') {
            food += 4;
          } else if (s.type === 'altar') {
            strategy += 2;
          }
        }
      }
    }

    return {
      goldPerSec: gold * mods.goldIncomeMult * mods.incomeScale,
      foodPerSec: food * mods.foodIncomeMult * mods.incomeScale,
      strategyPerSec: strategy,
    };
  }

  public tick(
    dt: number,
    cities: CityNode[],
    owner: Owner,
    mods: IncomeModifiers,
  ): void {
    this.incomeAccum += dt;
    while (this.incomeAccum >= 1.0 - 1e-9) {
      this.incomeAccum -= 1.0;
      if (this.incomeAccum < 0) this.incomeAccum = 0;
      const rates = this.computeRates(cities, owner, mods);
      const foodCap = this.getFoodCap(cities, owner);
      this.gold += rates.goldPerSec;
      this.food = Math.min(foodCap, this.food + rates.foodPerSec);
      this.strategy = Math.min(STRATEGY_CAP, this.strategy + rates.strategyPerSec);
    }
  }

  public canAfford(goldCost: number, foodCost = 0): boolean {
    return this.gold + 1e-6 >= goldCost && this.food + 1e-6 >= foodCost;
  }

  public spend(goldCost: number, foodCost = 0): boolean {
    if (!this.canAfford(goldCost, foodCost)) return false;
    this.gold -= goldCost;
    this.food -= foodCost;
    return true;
  }

  public canAffordStrategy(cost: number): boolean {
    return this.strategy + 1e-6 >= cost;
  }

  public spendStrategy(cost: number): boolean {
    if (!this.canAffordStrategy(cost)) return false;
    this.strategy -= cost;
    return true;
  }

  public addGold(amount: number): void {
    this.gold += amount;
  }

  public addFood(amount: number, cap: number): void {
    this.food = Math.min(cap, this.food + amount);
  }

  public addStrategy(amount: number): void {
    this.strategy = Math.min(STRATEGY_CAP, this.strategy + amount);
  }
}
