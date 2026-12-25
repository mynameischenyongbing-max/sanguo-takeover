# 《三国·城邦争霸》施工实施计划

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 在 `d:\哈机米` 构建完整可运行的 2D 单机网页策略攻防游戏《三国·城邦争霸》，严格满足参考施工文档的 16 关内容、数值规则、程序化 Q 版国风美术、WebAudio 合成音效与性能验收指标。

**Architecture:** 采用 Vite 5 + TypeScript 5 + 原生 Canvas 2D 战场 + HTML/CSS 覆盖层 UI 的分离架构。`src/data/*` 存放全部静态配置表与剧情文本；`src/game/*` 实现 60Hz 固定步长无头模拟（可独立在 Vitest 中测试）与 Canvas/WebAudio 表现层；`src/ui/*` 渲染 1280×720 等比自适应舞台上的羊皮纸国风 HUD、城镇面板、技能栏、对话与多级菜单。

**Tech Stack:** TypeScript 5, Vite 5, HTML5 Canvas 2D, WebAudio API, Vitest (逻辑与性能测试), `localStorage`

**Spec:**
- 已确认工程设计：`docs/superpowers/specs/2026-12-23-sanguo-takeover-design.md`
- 唯一核心需求源：`C:\Users\34909\Desktop\城邦争霸\三国城邦争霸-反重力施工文档.md`

## Global Constraints

- 2D 单机浏览器实时攻防（Takeover 占城—生产—推线），非固定路径塔防；玩家不手动微操单个士兵。
- 全界面简体中文；无后端、无外网请求、无外部图片/音频文件；全部美术 Canvas 程序化绘制、音效 WebAudio 合成。
- 基准分辨率 `1280×720` 自适应；世界坐标 `2000×600`；顶部 HUD `72px`、底部技能栏 `64px`，战场视口 `y=72–656`，水平卷轴 `x ∈ [0, 720]`。
- 同屏单位上限 `200`；60Hz 固定步长模拟；倍速 `1x/2x/3x` 通过每帧多次模拟实现；200 单位同屏平均逻辑帧耗时 `≤ 8ms`。
- 所有数据字段与 `src/types.ts` 必须严格对齐施工文档 6.3 接口；所有数值来自 `src/data/*`，不得硬编码在 `Game.ts`。
- 存档键固定为 `sanguo_cbzb_save_v1`，版本号为 `1`，不匹配或损坏时安全重置。
- 本机无独立 `npm`，通过 `node "C:\Users\34909\AppData\Local\Programs\DeepSeek Harness\resources\runtime\primary-runtime\dependencies\pnpm\bin\pnpm.cjs"` 安装依赖并运行脚本，`package.json` 保持标准 `npm` 兼容。

## Review Focus

1. **损坏或旧版本 `localStorage` 存档**：首屏读取非法 JSON 或 `version !== 1` 时不得抛异常，自动回退默认存档（见 Task 1 `tests/save.test.ts`）。
2. **出兵边界防呆**：人口已满、队列已达 5、或金/粮不足时点击兵种卡，不得扣资源也不得入队（见 Task 3 `tests/simulation.test.ts`）。
3. **中立城/废墟争夺与箭塔独立性**：城中心 70px 内同时存在敌我单位时暂停占领/重建进度；已有箭塔在关联城镇易主后仍可被敌军攻击摧毁并回归空槽（见 Task 3 `tests/simulation.test.ts`）。
4. **法术/武将技能边界与复活**：冷却中、策不足、武将已阵亡时施放无效且不扣策；武将阵亡保留主动技冷却，允许 40 策 / 40s 在主城重新召唤；右键或 `Esc` 取消瞄准不扣策（见 Task 4 `tests/strategy.test.ts`）。
5. **200 单位上限、`3x` 模拟、0 武将开局与终章解锁**：满 200 单位时出兵/召唤不突破上限；首关允许 0 武将开局；15 关全通自动置 `trueEndingUnlocked = true`；200 单位同屏 60Hz 平均逻辑帧 `≤ 8ms`（见 Task 4 `tests/strategy.test.ts`）。

---

### Task 1: M0 项目骨架、核心类型契约与存档系统

**Files:**
- Create: `package.json`, `tsconfig.json`, `vite.config.ts`, `index.html`, `src/style.css`
- Create: `src/types.ts`, `src/save.ts`, `src/main.ts`
- Test: `tests/save.test.ts`

**Interfaces:**
- Produces `src/types.ts`: 完整导出施工文档 6.3 全部类型（`FactionId`, `UnitClass`, `NodeType`, `BuildingType`, `Theme`, `UnitDef`, `HeroDef`, `SpellDef`, `BuildingDef`, `MapNodeDef`, `MapTemplateDef`, `LevelDef`, `StoryDef`, `EventDef`, `SaveData`）以及运行时状态类型（`GameState`, `Owner`, `VisualFaction`, `ActiveBuff`, `HudSnapshot`）。
- Produces `src/save.ts`:
  - `SAVE_KEY = 'sanguo_cbzb_save_v1'`
  - `createDefaultSave(): SaveData`
  - `loadSave(storage?: Storage): SaveData`
  - `writeSave(data: SaveData, storage?: Storage): void`
  - `recordLevelVictory(save: SaveData, level: LevelDef, starsEarned: number): SaveData`
  - `isLevelUnlocked(save: SaveData, level: LevelDef, allLevels: LevelDef[]): boolean`

- [ ] **Step 1: 初始化工程配置并安装依赖**
  创建 `package.json`（scripts: `dev`, `build`, `typecheck`, `test`；devDependencies: `typescript`, `vite`, `vitest`）、`tsconfig.json`、`vite.config.ts`、`index.html`、`src/style.css` 与最小占位 `src/main.ts`，并用 `pnpm.cjs install` 安装依赖。

- [ ] **Step 2: 编写 `src/types.ts` 精确实现施工文档 6.3 全部接口与运行时类型**
  保证每个字段名、联合字面量完全一致（如 `FactionId = 'shu' | 'wei' | 'wu' | 'huang'`、`UnitDef.cls`、`HeroDef.active`、`SaveData.version: 1`）。

- [ ] **Step 3: 编写 `tests/save.test.ts` 覆盖默认存档、坏数据回退、星级取最大值、解锁与 15 关全通开启终章**
  ```ts
  it('discards corrupt or mismatched-version save and returns default', () => { ... });
  it('keeps max stars, unlocks hero/units, and unlocks trueEndingUnlocked after all 15 levels', () => { ... });
  it('unlocks level i+1 only after level i has >= 1 star and true_1 only after trueEndingUnlocked', () => { ... });
  ```

- [ ] **Step 4: 运行测试确认红灯**
  Run: `node ./node_modules/vitest/vitest.mjs run tests/save.test.ts`
  Expected: FAIL（`src/save.ts` 尚未实现）

- [ ] **Step 5: 实现 `src/save.ts` 并验证测试与构建全绿**
  实现默认初始已解锁兵种（蜀/魏/吴各自盾卫、长枪、弓兵）、版本校验、容错 JSON 解析、星级与解锁更新逻辑。
  Run: `node ./node_modules/vitest/vitest.mjs run tests/save.test.ts` 与 `node ./node_modules/typescript/bin/tsc --noEmit` 与 `node ./node_modules/vite/bin/vite.js build`
  Expected: 全部 PASS 且 `dist/` 生成无报错。

---

### Task 2: 完整数据层（势力、兵种、武将、法术、建筑、事件、地图、16 关与剧情）

**Files:**
- Create: `src/data/factions.ts`, `src/data/units.ts`, `src/data/heroes.ts`, `src/data/spells.ts`, `src/data/buildings.ts`, `src/data/events.ts`, `src/data/maps.ts`, `src/data/levels.ts`, `src/data/story.ts`
- Test: `tests/data.test.ts`

**Interfaces:**
- Consumes: `src/types.ts`
- Produces:
  - `FACTIONS`, `WARLORD_COLOR = '#8C5A2B'` (`factions.ts`)
  - `UNITS`, `UNIT_MAP`, `FACTION_UNITS` (`units.ts`)
  - `HEROES`, `HERO_MAP`, `BOSS_ZHANG_JIAO` (`heroes.ts`)
  - `SPELLS`, `SPELL_MAP`, `getFactionSpells(faction: FactionId): SpellDef[]` (`spells.ts`)
  - `BUILDINGS`, `BUILDING_MAP`, `CAPITAL_LEVELS`, `TOWN_LEVELS`, `TOWER_STATS` (`buildings.ts`)
  - `EVENTS`, `EVENT_MAP` (`events.ts`)
  - `MAP_TEMPLATES`, `MAP_TEMPLATE_MAP` (`maps.ts`)
  - `LEVELS`, `LEVEL_MAP` (`levels.ts`)
  - `CAMPAIGN_STORIES`, `LEVEL_STORIES`, `TRUE_ENDING_UNLOCK_TEXT`, `TRUE_ENDING_TEXT` (`story.ts`)

- [ ] **Step 1: 编写 `tests/data.test.ts` 校验全数据表完整性与施工文档精确数值**
  断言：
  - 26 个兵种（蜀 7 + 魏 7 + 吴 7 + 民兵 1 + 黄天 4）数值抽检（如 `shu_shield` HP 275/护甲 35、`wei_unique` 移速 125、`wu_siege` 攻 46/对建筑 3.0、`ht_mage` aoeRadius 70）。
  - 9 名武将 + BOSS 张角（HP 2500 / 攻 50 / 射程 160 / 护甲 30 / 对建筑 1.2）。
  - 7 个法术（4 通用 + 3 势力专属）、15 个事件（权重与持续时间全匹配 5.3）、3 套地图模板 A/B/C 节点与边连通性及 `near` 引用有效。
  - 16 个关卡（蜀 5 / 魏 5 / 吴 5 / 终章 1），每关 `template`、`enemyRoster`、`unlockHero`、`unlockUnits`、`story` 全部可解析无悬空引用。

- [ ] **Step 2: 运行测试确认红灯**
  Run: `node ./node_modules/vitest/vitest.mjs run tests/data.test.ts`
  Expected: FAIL（数据文件不存在）

- [ ] **Step 3: 逐项录入 `src/data/*.ts` 全部 9 个数据模块**
  严格抄录施工文档第 2、3、4、5 章全部数值与文案；为 16 关补全贴合角色的 `mid` 中场对话（每关 2 句）；`levels.ts` 按 5.5 补充规则将群雄非民兵类型映射为蜀对应兵种 ID，并标注 `visualEnemyFaction`（群雄使用独立 `'warlord'` 配色）。

- [ ] **Step 4: 运行数据校验与类型检查**
  Run: `node ./node_modules/vitest/vitest.mjs run tests/data.test.ts` 与 `node ./node_modules/typescript/bin/tsc --noEmit`
  Expected: 全部 PASS。

---

### Task 3: M1–M2 核心战斗、寻路、经济、城池与兵种克制系统

**Files:**
- Create: `src/game/Pathfinding.ts`, `src/game/Combat.ts`, `src/game/Economy.ts`, `src/game/City.ts`, `src/game/Unit.ts`, `src/game/Projectile.ts`
- Test: `tests/simulation.test.ts`

**Interfaces:**
- Consumes: `src/types.ts`, `src/data/*`
- Produces:
  - `findShortestPath(template: MapTemplateDef, fromNodeId: string, toNodeId: string): string[]` (`Pathfinding.ts`)
  - `getCounterMultiplier(attacker: UnitClass, defender: UnitClass): number`, `calculateDamage(atk: number, counterMult: number, buildingMult: number, targetArmor: number, damageMult?: number): number` (`Combat.ts`)
  - `EconomyState` 类（`tick(dt, cities, modifiers)`, `canAfford(gold, food, pop)`, `spend(gold, food)`, `spendStrategy(cost)`, `getPopCap(cities, bonusPop)`）(`Economy.ts`)
  - `CityNode` 类（主城/城镇/箭塔运行时状态、队列最多 5、升级、3 槽建造、守军与 35s 补兵、2s 占领 / 3s 废墟重建、箭塔 170px 自动射击）(`City.ts`)
  - `UnitEntity` 类（沿 BFS 节点直线行走、0.2s 索敌 `range + 30px`、建筑攻击距离 `range + 50px`、全部兵种特殊词条与增益/灼烧/减速状态、限时召唤消失）(`Unit.ts`)
  - `ProjectileEntity` 类（320px/s 飞行、命中单体或 AOE 半径结算、附带减速/灼烧效果）(`Projectile.ts`)

- [ ] **Step 1: 编写 `tests/simulation.test.ts` 覆盖核心玩法规则与 Review Focus #2/#3**
  测试断言包括：
  - BFS 寻路在模板 A/B/C 上返回最短路径。
  - 伤害公式与全克制矩阵（长枪→骑兵 1.75、骑兵→弓 1.6/术 1.5/械 1.5、弓→枪 1.4/术 1.2、盾→弓 1.35、术→盾 1.5/枪 1.4、器械→建筑 3.0）。
  - 资源收入公式：主城金2/粮2/策1、城镇金+1、市集+4（魏 +20% → 4.8，曹操再 +15%，屯田令 +30%）、农田粮+4 且粮上限+40、祭坛策+2；人口上限 `20 + 10*城池数 + 8*农田数 + 城池等级加成`；小数累计向下取整。
  - 队列上限 5 / 人口满 / 资金不足时拒绝入队且不扣款（Review Focus #2）。
  - 中立城守军清零后己方停留 2s 占领（50% HP Lv1）；敌我同在 70px 内暂停占领；敌城 HP 归零变废墟、停留 3s 重建并清空建筑槽；箭塔在 `near` 归己方时可 50 金建且可自动攻击并被摧毁回归空位（Review Focus #3）。
  - 兵种特殊词条：藤甲盾卫每秒回 1%、白毦兵每 5 次攻击 60px AOE 25 伤、魏术士减速 20% 2s、虎豹骑接敌首击 +50%、火术士灼烧 3s×4/s、解烦卫击杀加速 30% 3s。

- [ ] **Step 2: 运行测试确认红灯**
  Run: `node ./node_modules/vitest/vitest.mjs run tests/simulation.test.ts`
  Expected: FAIL

- [ ] **Step 3: 实现 `Pathfinding.ts`、`Combat.ts`、`Economy.ts`、`City.ts`、`Unit.ts`、`Projectile.ts`**
  保持全部纯逻辑不依赖 `window`/DOM，便于测试与 60Hz 零分配高性能运行。

- [ ] **Step 4: 运行测试与类型检查确认全绿**
  Run: `node ./node_modules/vitest/vitest.mjs run tests/simulation.test.ts` 与 `node ./node_modules/typescript/bin/tsc --noEmit`
  Expected: 全部 PASS。

---

### Task 4: M3–M4 武将/BOSS、7 法术、15 事件、AI 状态机与 Game 60Hz 主控

**Files:**
- Create: `src/game/Hero.ts`, `src/game/Events.ts`, `src/game/AI.ts`, `src/game/Game.ts`
- Test: `tests/strategy.test.ts`

**Interfaces:**
- Consumes: `src/types.ts`, `src/save.ts`, `src/data/*`, Task 3 全部模块
- Produces:
  - `HeroController` (`Hero.ts`): 9 名武将实体/被动/主动技、死亡保留技能 CD 与 40 策/40s 主城复活、BOSS 张角行为（250px 巡逻、15s 五目标 80 伤落雷、25s 主城召唤 2 尸卫）。
  - `EventManager` (`Events.ts`): `t=30s` 起每 20s 30% 权重不重复抽取 15 事件、生效全部 15 效果并产出 Toast 回调。
  - `AIController` (`AI.ts`): 1s 周期执行守家（250px 最便宜兵种 5s CD）、波次出兵（60% 前排 / 40% 远程，目标优先级中立城→玩家前线城→玩家主城）、10s 经济建造/30s 主城升级，受 `infighting`/`night_raid` 与 `difficulty` 影响。
  - `Game` (`Game.ts`): 60Hz 固定步长与 `1x/2x/3x` 步进、状态机（`menu/campaign_select/level_select/dialogue/playing/paused/result/ending`）、7 法术施放（含郭嘉法术 CD -20%）、中场 `parTime * 0.5` 对话触发、胜负三星判定与写档、200 单位硬上限保护、对外暴露只读快照与操作命令接口供 UI/Input 调用。

- [ ] **Step 1: 编写 `tests/strategy.test.ts` 覆盖 9 武将、7 法术、15 事件、AI、BOSS、边界防呆与 200 单位压测**
  测试断言包括：
  - 9 名武将主动技能耗策、冷却、范围效果与被动（关羽+30%对武将/专属、张飞<50%护甲+20、诸葛亮己城200px+10甲、曹操市集+15%金、张辽对弓/术+20%、郭嘉法术CD-20%不影响武将技、孙策击杀+30%攻速5s、周瑜火攻+25%、甘宁移速+20%免疫减速）。
  - 武将阵亡保留主动技冷却，消耗 40 策且满 40s 后可主城复活；冷却中或策不足拒绝施放（Review Focus #4）。
  - 7 个法术（援军4民兵30s消失、鼓舞、落雷对建筑×0.5、回春、仁德之光护盾30、屯田令+80金与20s+30%金、火船夜袭持续灼烧）。
  - 15 个事件逐一触发效果正确且单局绝不重复。
  - AI 守家/波次出兵/建造/升级逻辑与 BOSS 张角双技能触发。
  - 0 武将开局可正常开始 `shu_1` 并触发胜负三星写档；200 单位满编时拒绝继续新增单位；200 单位同屏运行 300 个 60Hz 逻辑帧平均单帧 `< 8ms`（Review Focus #5）。

- [ ] **Step 2: 运行测试确认红灯**
  Run: `node ./node_modules/vitest/vitest.mjs run tests/strategy.test.ts`
  Expected: FAIL

- [ ] **Step 3: 实现 `Hero.ts`、`Events.ts`、`AI.ts`、`Game.ts`**
  将 `Game` 的渲染/UI 通知做成回调/订阅接口，确保 `Game.step(dt)` 可无头独立运行于测试与浏览器双环境。

- [ ] **Step 4: 运行全量单元测试与性能压测**
  Run: `node ./node_modules/vitest/vitest.mjs run` 与 `node ./node_modules/typescript/bin/tsc --noEmit`
  Expected: 全部测试 PASS，200 单位平均逻辑帧 `≤ 8ms`。

---

### Task 5: M5 视觉表现层、WebAudio 音效、输入交互与全套国风 UI

**Files:**
- Create: `src/game/Camera.ts`, `src/game/Input.ts`, `src/game/Audio.ts`, `src/game/MapRenderer.ts`
- Create: `src/ui/Hud.ts`, `src/ui/CityPanel.ts`, `src/ui/SkillBar.ts`, `src/ui/Dialogue.ts`, `src/ui/Toast.ts`, `src/ui/Menus.ts`
- Modify: `src/main.ts`, `src/style.css`, `index.html`

**Interfaces:**
- Consumes: `src/game/Game.ts`, `src/types.ts`, `src/data/*`, `src/save.ts`
- Produces: 完整可交互浏览器应用，包含：
  - `Camera`: `x ∈ [0, 720]`，拖拽、WASD、滚轮、小地图点击定位、坐标互转。
  - `Input`: 点击选城、点击目标节点设出征目标（点己方主城清除）、点击箭塔位建造、法术/技能地图点选及右键/`Esc` 取消、快捷键 `1–7` / `Q-Y` / `Space` / `Tab` / `Esc`。
  - `Audio`: WebAudio 程序化合成 7 类音效（点击、出兵啵、近战咚、弓弦、爆炸低音、胜利琶音、事件提示音），遵守 `settings.muted`。
  - `MapRenderer`: 4 套地貌主题（草地土路、碧水木桥、土黄山隘、焦土紫黑残垣）、融合草图 `(4)(7)` 特征的阵营城池（蜀木栅竹林寨、魏青瓦石城、吴栈桥楼船、黄天暗紫黑雾）与 Lv1–3 升级外观/废墟/箭塔/3 槽图标、Y 排序 Q 版 2 头身单位（36×48）与武将（48×64，含披风/武器/头饰/血条/状态光环）、弹道、AOE 范围预警与技能特效、右下/顶部嵌入小地图。
  - 6 个 UI 组件：顶部 72px 羊皮纸 HUD、城镇建造/升级/出兵面板（终章支持蜀/魏/吴 3 页签切换）、底部 64px 技能栏、半透明对话框、3s 事件横幅、标题/战役/关卡+武将配置/暂停/三星结算/战役与真结局菜单。

- [ ] **Step 1: 实现 `Camera.ts`、`Audio.ts`、`MapRenderer.ts` 与 `Input.ts`**
  确保 Canvas 渲染严格限定在 1280×720 舞台内，战场视口清晰展示道路连通、出征目标虚线箭头、占领/重建进度环形条与技能瞄准指示圈。

- [ ] **Step 2: 实现 `Hud.ts`、`CityPanel.ts`、`SkillBar.ts`、`Dialogue.ts`、`Toast.ts`、`Menus.ts` 并在 `src/main.ts` 装配主循环**
  确保所有按钮带明确中文名称、消耗、冷却遮罩与置灰状态；所有文本 100% 简体中文并严格取自 `src/data/*`。

- [ ] **Step 3: 执行 TypeScript 编译、生产打包与全量测试**
  Run: `node ./node_modules/typescript/bin/tsc --noEmit` 与 `node ./node_modules/vite/bin/vite.js build` 与 `node ./node_modules/vitest/vitest.mjs run`
  Expected: 零 TS 错误、生产包构建成功、全部单元测试 PASS。

---

### Task 6: 端到端浏览器实测与第 7 章全量验收

**Files:**
- Modify: 按浏览器实测反馈修复任何 UI/渲染/交互瑕疵

- [ ] **Step 1: 启动本地 Vite 开发服务器并通过浏览器子代理执行全流程端到端验证**
  验证项：
  1. 标题页 → 战役选择（蜀/魏/吴/终章锁态）→ 关卡选择 → 选武将 → `shu_1` 开场对话 → 战斗界面渲染（1280×720 无遮挡/无错位）。
  2. 选城出兵（含数字键 `1–7`）、设置出征目标、占领中立城、建市集/农田/祭坛、升级城池、建箭塔、放法术（含取消瞄准）、切换 `1x/2x/3x` 倍速、触发事件横幅、暂停/重开。
  3. 验证 `shu_1` 通关三星结算与刷新页面后 `localStorage` 进度保留；验证控制台 0 错误。
  4. 抽查河网（`shu_3`/`wu_3`）、山隘（`shu_5`）与终章废墟（`true_1` + 张角 BOSS + 真结局）渲染与流程。

- [ ] **Step 2: 修复实测发现的问题并复跑全量回归**
  Run: `node ./node_modules/typescript/bin/tsc --noEmit` 与 `node ./node_modules/vite/bin/vite.js build` 与 `node ./node_modules/vitest/vitest.mjs run`
  Expected: 全部绿灯，第 7 章 14 项验收清单逐项打勾后交付。
