# PTC Tool Search（0.6.0 — 030 分支，适配 DSH 0.4.0-rc.2）

[hrygo/dsh-ptc-tool-search](https://github.com/hrygo/dsh-ptc-tool-search) 的本地分支，用于 DeepSeek Harness **0.3.x–0.4.x** 的 PTC 渐进式工具发现；面向当前 **0.4.0-rc.2** 稳定实例迭代，同时延续 030 的 0.3.0-rc.2 血脉。与 021/022 使用的 0.4.0 副本、以及上游分支仓库中的 0.5.0–0.5.2 分支分开维护，不发布到 npm。

> **版本 0.6.0｜定稿发行：rc.2 适配 + timeline/job_output 永久常驻；2026-12-31 重启后在 DSH 0.4.0-rc.2 上实机验收通过**
> 包名 `@hrygo/dsh-ptc-tool-search@0.6.0`；兼容声明 `engines.dsh = ">=0.3.0-rc.1 <0.5.0-0"`。0.4.0-rc.2 的 app-boot 评估器（`evaluatePluginCompatibility`，含预发布版本）判定对 `0.4.0-rc.2` **无未满足要求**，因此 profile 里针对 `@hrygo/dsh-ptc-tool-search@0.5.5` 的精确版本豁免对 0.6.0 已不再需要（本次迭代未修改 profile 的 `compatibility.json`，旧的 0.5.5 条目只是不再被使用）。
> 已验范围（2026-12-31）：离线 `node --check` 通过；测试 **plugin 21 + search 9 + rc2 regression 7 = 37 项全过**；rc2 夹具覆盖延迟注册基础工具、装载/卸载限制生命周期、office 门控工具、晚期注册基础工具、**timeline_* 与 job_output 永久常驻且不占槽位**，以及**晚期注册的新常驻工具无需装载即可见**。**重启 0.4.0-rc.2 实例后实机验收通过**：`tool_inventory.permanent` = `[edit, job_output, memory_read, pwsh, read, skill, timeline_pull, timeline_read, timeline_tasks, timeline_tree, write]`（11 项）、`selected=[]`、`capacity=16`、`headroom=16`、`availableCount=153`；直接调用 `tools.timeline_tree` / `tools.timeline_tasks` / `tools.timeline_pull` / `tools.timeline_read` / `tools.job_output` 无需 `tool_load` 即成功；装载 `job_list` 后 `selected=[job_list]`、`headroom=15`、`evicted=[]`；卸载 `[job_list, timeline_tree, timeline_pull, job_output]` 仅移除 `job_list`，11 项常驻完好；`timeline_reply`、`job_kill`、`job_list` 保持按需。
> 已知缺陷/边界：未发现已知缺陷；实机验收已通过（见上）。边界：仅作用于 PTC agent；已装载选择按存活 agent 保存，重启/resume 不持久化；`when` 条件不能直接求值，未配置的 gated 工具需装载尝试后发现；不改变权限/沙箱/审批；系统提示词历史由宿主管理，卸载不会删除旧快照（更小的快照在压缩或新请求序列前继续追加）；永久工具的 schema 会随每个请求进入上下文（五项新增常驻是设计取舍，它们不占装载槽位）。
> **远端基线与发行：** 分支 `origin/v0.5.5`（`23d5ce8ea04fa4731b769daf144d88faaf3555e7`）是已验收 0.5.5 的回滚基线（开发前推送；推送前只更新了本 README 与 README.zh）；`v0.6.0` 是分支 `origin/v0.6.0` 上的定稿发行标签，并附 GitHub Release。

## 0.6.0 为 0.4.0-rc.2 改了什么

- **永久常驻工具集从 6 项扩到 11 项：** `pwsh`、`read`、`write`、`edit`、`memory_read`、`skill`，新增 `timeline_tree`、`timeline_tasks`、`timeline_pull`、`timeline_read`、`job_output`。这五项依据 2026-12-31 会话 `b57bce87-68df-464f-8f76-5239088ab68c`（第 24–26 轮）的结论加入：timeline 工作流工具与后台任务输出虽然被强制使用/高频调用，却因调用时未装载而反复报 `tools.X is not a function`。它们已加入 `DEFAULT_PERMANENT` 与部署用的 `cordis.patch.yml`，`maxPermanent` 改为由 `DEFAULT_PERMANENT.length` 派生（11）。
- **永久常驻不占用装载槽位：** 它们位于 `state.permanent`，从不进入 `state.selected`，不影响 `headroom = capacity - selected.size`，不能被卸载（`tool_unload` 原样返回），也不会作为未装载结果出现在 `tool_search` 中。它们通过 `restrict({ allow })` 在目录刷新之间保持可见，包括在首次限制安装之后才注册的工具（沿用 0.5.5 的释放/读取/重装路径）。
- **`timeline_reply` 保持按需装载：** 0.4.0-rc.2 运行时暴露五个 timeline 工具，但按结论只把四个（`timeline_tree`、`timeline_tasks`、`timeline_pull`、`timeline_read`）设为永久常驻；`timeline_reply` 仍像其他可变工具一样可搜索/装载；`job_kill`、`job_list` 同样按结论的最小集合保持按需。
- **timeline 分组：** `tools:index` / `tool_search` / `tool_inventory.availableGroups` 新增 `timeline` 组（`/^timeline_/i`），不再把这些工具归入 `singleton`。
- **rc.2 兼容声明：** `engines.dsh` 从 `<0.4.0-0` 放宽为 `>=0.3.0-rc.1 <0.5.0-0`；同步更新包描述、README 与 CHANGELOG。除 0.5.5 已有适配外无需改动宿主 API 调用：0.4.0-rc.2 运行时仍保持 0.5.4/0.5.5 使用的 scoped `ctx.tools.registrations.getAll(agent)`、`ctx.tools.restrict({allow})` 与 `systemPrompt.section()` 契约。该判断来自阅读 rc.2 的 `dsh-tools` / `dsh-tool-registry-ptc` 文档与 `dsh-app-boot` 兼容评估源码，以及离线契约夹具与重启后的实机验收。

## 0.5.4 / 0.5.5 修复了什么

- **0.5.4** 恢复首次限制：在 0.3.0-rc.2 上 `ctx.tools.getAll(agent)` 只返回 PTC 根条目 `run_code`，unscoped 视图又不含 agent/preset 基础工具，导致旧 catalog 漏常驻工具、从未安装 `restrict({allow})`、注入全量 SDK。本分支改为同时读取继承注册表，按 `permanent ∪ selected` 计算幂等掩码键，并更新为官方门控映射（`document_render`、`document_convert`、`document_recalculate` 以及 `office_convert`）。
- **0.5.5** 补齐晚期注册基础工具（`glob`、`grep`、`job_*`、`subagent`、goal/todo/ask-user 等）：这些工具在首次限制安装之后才注册。`refreshCatalog` 现同步释放本插件自己的掩码，读取完整继承视图，更新 catalog/permanent/gated/selected，并在 `finally` 重装最新掩码；释放窗口内无其他工具执行，最终可见集合不变。
- 插件不直接写入、删除或重写系统提示词历史，只改变工具可见性；在 `in-history` 宿主上，提示词变化以追加快照体现，压缩/新请求序列才清理。

## 激活与 catalog 刷新

`agent/created` 时只对 PTC agent 生效：`ctx.tools.getAll(agent)` 暴露 `run_code` 或会话头 `agentPreset: "ptc"`。catalog 合并 unscoped `tools.getAll`、scoped `tools.getAll(agent)`、unscoped `registrations.getAll` 与继承的 `registrations.getAll(agent)`，排除 `run_code` 与自身五个控制工具；在 `turn/start`、`step/start` 与各控制面调用时刷新。

## 工具

| 工具 | 用途 |
| --- | --- |
| `tool_search({ query })` | 只读。返回关键词命中且**未装载**的工具、描述、gated 标记与激活技能。空查询被拒（索引已常驻 SDK）；`limit` / `namesOnly` 为兼容接受但忽略；永久常驻工具按已可用排除，不出现在结果中。 |
| `tool_load({ names, pin? })` | 按精确名装载（字符串或数组）。幂等（`alreadyLoaded`）、部分成功、单次批量上限、LRU 淘汰、gated 拒绝并提示技能、可 pin。技能或常驻索引已给出精确名字时可直接 load，不必先 search；永久常驻名字返回 `alreadyLoaded`，不会进入 selected。 |
| `tool_unload({ names? })` | 卸载指定工具或全部已装载工具；永久常驻工具不受影响；不删除宿主提示词历史。 |
| `tool_require({ names?, clear? })` | 兼容别名：只对已装载工具设 pin，不装载；优先用 `tool_load({ pin: true })`。 |
| `tool_inventory({})` | 只读快照：selected/permanent/loaded/availableCount/availableGroups/evicted/required/gated/gatedSkills、admissionChecked、capacity/headroom/latch，以及 searched/loadCalls/refused/evicted 计数。 |

`tool_search`、`tool_load`、`tool_unload`、`tool_require`（以及只读的 `tool_inventory`）是控制面调用：读完结果结束本步，下一模型请求才携带新 SDK；不能在同一个 `run_code` 程序内装载后立即调用新工具。永久常驻工具（`permanent`）已直接声明在 SDK 中，无需控制面调用。

## 常驻索引、门控与容量

- 常驻 `tools:index` 按能力组列出全部已注册工具，不含描述/装载状态；已知 gated 工具标为 `name[skill]`；`timeline_*` 归入 `timeline` 组。
- 门控来自配置 `gatedTools` 与对 `exec.toolStep.declarations` 和 `selected` 的对账（当前 rc.2 契约；0.5.x 历史条目中的 `exec.toolSet` 为旧称）；调用对应技能会清除标记，并自动装载 `requiredToolsBySkill` 映射的工具（部署配置为 `office` → 三个 `document_*` 工具）。
- 默认可变容量 16（`maxLoaded`）；一回合内所有已装载工具都被调用后闩锁到 24（`exceptionMax`），`turn/start` 复位；`headroom = max(0, capacity - selected.size)`；`loadBatchMax=5`；pin 工具不因非活动被淘汰，显式 unload 仍可移除。**永久常驻工具不计入 `selected`、容量与 headroom。**
- 配置键：`enabled`、`maxLoaded=16`、`exceptionMax=24`、`maxQueryChars=256`、`maxDescriptionChars=160`、`searchDescriptionChars=500`、`loadBatchMax=5`、`permanentTools` 默认即上述 11 个名字、`maxPermanent=11`（默认取 `permanentTools.length`）、`requiredToolsBySkill`（部署配置 `office`）、`activationSkillByTool`、`gatedTools`（部署配置官方 office 工具）。部署用 `cordis.patch.yml` 已显式写入 `maxPermanent: 11` 与 11 项 `permanentTools`。修改配置后需重启。

## MCP 工具

`@deepseek-ai/dsh-mcp-client` 在 **eager** 模式（默认，`toolLoading: "eager"`）下注册的 MCP 工具是普通的全局注册：会进入目录与常驻索引，未被 `tool_load` 选中前不进入 SDK，计入容量，`tool_unload` 与 LRU 淘汰照常生效。MCP 服务连接是异步的，启动后才注册的工具会在下一次目录刷新（`turn/start`、`step/start` 或控制面调用）时出现。

**边界——on-demand MCP 服务。** 使用 `toolLoading: "on-demand"` 时，MCP 客户端把已加载的工具注册进该 agent 自己的作用域（own-scope registration）；这类注册不受 `ctx.tools.restrict` 约束，因此下一次请求即可调用、无需 `tool_load`，不计入 `selected`/容量，本插件也无法卸载它们。要让 MCP 工具同样遵循“先装载后使用”，需把每个此类服务设为 `toolLoading: "eager"`（或删除 on-demand 覆盖）：经共享 MCP manager 条目配置的服务改 `config.servers.<name>.toolLoading`（Settings 或 profile patch）；由已安装插件通过 `ctx.mcpManager.register(...)` 注册的服务，加载模式跟随该插件自身的配置与默认值——例如官方 `@deepseek-ai/dsh-tencent-docs` 默认 `on-demand`，可在 profile patch 中给该插件配置 `toolLoading: eager` 覆盖。本插件只记录这一边界，不代改 MCP 服务配置。

## 安装（本地 link + bundle）

profile 使用本地 link 依赖与 bundle 条目，由 bundle 应用 `cordis.patch.yml`。

```powershell
$launcher='<launcher>'
$home='<home>'
$version='<version>'
$bin="$launcher/versions/$version/node_modules/@deepseek-ai/dsh/lib/bin.js"
$store="$launcher/.pnpm-store"
$env:DSH_HOME=$home
node $bin plugin --profile web add "link:$launcher/plugins/dsh-ptc-tool-search-030" --config.store-dir=$store
```

确认 `"@hrygo/dsh-ptc-tool-search"` 在 `dsh.profile.bundles` 中，重启实例并新建 PTC 会话。当前 rc2 稳定实例的 link 已指向 `plugins/dsh-ptc-tool-search-030`，新源码在下次实例重启后装载。

## 测试

```powershell
node tests/plugin.test.js
node tests/search.test.js
node tests/rc2-regression.test.js
node --check index.js
node --check search.js
```

沙箱禁止 `node --test` 子进程，直接逐文件运行；预期 **21 + 9 + 7 = 37 项全过**。

兼容性回读（rc2 app-boot 评估器，`runtime=0.4.0-rc.2`）：清单在 `0.3.0-rc.1`、`0.3.0-rc.2`、`0.3.0`、`0.3.5`、`0.4.0-rc.1`、`0.4.0-rc.2`、`0.4.0`、`0.4.1` 上评估为 **compatible**；`0.5.0-0` / `0.5.0-rc.1` 超出 `<0.5.0-0` 声明范围。

## 回滚与已知缺口

- **远端回滚基线：** `origin/v0.5.5`（`23d5ce8ea04fa4731b769daf144d88faaf3555e7`）是已验收 0.5.5 的回滚基线；定稿 0.6.0 发行是分支 `origin/v0.6.0` 上的标签 `v0.6.0`。兄弟目录 `plugins/dsh-ptc-tool-search` 仍是旧 021/022 的 git 工作树（签出 0.4.0，已 fetch 到远端 0.5.5 引用），不是本分支的回滚来源。回滚时不要扰动活动 linked checkout，可用 `git archive origin/v0.5.5` 导出干净副本（或另建 clone）后改指向 profile link；当前手动卸载路径仍是移除 profile 依赖与 bundle 条目。
- **定稿发行：** `v0.6.0` 是针对 DSH 0.4.0-rc.2 的定稿发行（Git tag + GitHub Release）；0.5.5 继续作为此前的回滚分支基线。无 npm 发布，GitHub Release 即远端发行产物。
- 标准/native agent 不受影响；不改变权限、沙箱与审批。

## License

MIT，继承上游。
