# PTC Tool Search（030 本地分支 0.5.5）

[hrygo/dsh-ptc-tool-search](https://github.com/hrygo/dsh-ptc-tool-search) 的 030 独立分支，用于 DeepSeek Harness **0.3.0-rc.2** 的 PTC 渐进式工具发现；与 021/022 使用的 0.4.0 副本、以及上游分支仓库中的 0.5.0–0.5.2 分支分开维护，不发布到 npm。

> **远端回滚基线：** 分支 `origin/v0.5.5`（2026-12-31 推送）保存已验收的 0.5.5 运行代码，作为下一次迭代的回滚点。运行代码与 2026-12-15 验收版一致；推送前只更新了本自述。
> **0.4.0-rc.2 状态——尚未认证：** 0.5.5 目前仅凭 profile 的精确版本兼容豁免被 0.4.0-rc.2 稳定实例加载；`engines.dsh` 仍只声明 `0.3.x`。不要把 0.5.5 当作 rc.2 认证版本；下一次迭代才更新兼容声明与常驻工具集。

> **版本 0.5.5｜030 当前运行基线（2026-12-15 12:05 重启实测）**
> 包名 `@hrygo/dsh-ptc-tool-search@0.5.5`；兼容声明接受 `0.3.x`，实测 DSH `0.3.0-rc.2`。
> 已验证范围：初始 SDK 仅 12 个直接绑定；`tool_inventory` permanent=`[edit,memory_read,pwsh,read,skill,write]`、`selected=[]`、`availableCount=141`（恢复 `file=2`、`jobs=3`、`team=9`、`orchestration=5`）；`tool_search({query:"grep"})` matched=1；不先 search 直接 `tool_load({names:["glob"]})` 成功，下一请求可调用 `glob` 并返回 9 个路径，卸载后恢复六常驻基线；`tools:sdk` 基线 13,614 字符，装载 `glob` 为 14,584，卸载回到 13,614。测试 21+9+5=35 全过。
> 已知缺陷/边界：未发现阻断 0.3.0-rc.2 使用的已知缺陷；仅作用于 PTC agent；已装载选择按存活 agent 保存，重启/resume 不持久化；`when` 不能直接求值，未配置的 gated 工具需装载尝试后发现；不改变权限/沙箱/审批；系统提示词历史由宿主管理，卸载不会删除旧快照（更小的快照在压缩或新请求序列前继续追加）；2026-12-31 新增的本地 Git 仓库跟踪 `origin`，并以 `origin/v0.5.5` 记录本构建的回滚基线；不要在活动 linked checkout 上执行 `git reset --hard`。

## 0.5.4 / 0.5.5 为 rc.2 修复了什么

- **0.5.4** 恢复首次限制：rc.2 上 `ctx.tools.getAll(agent)` 只返回 PTC 根条目 `run_code`，unscoped 视图又不含 agent/preset 基础工具，导致旧 catalog 漏常驻工具、从未安装 `restrict({allow})`、注入全量 SDK。现同时读取继承注册表，按 `permanent ∪ selected` 计算幂等掩码键，并更新为官方门控映射（`document_render`、`document_convert`、`document_recalculate` 以及 `office_convert`）。
- **0.5.5** 补齐晚期注册基础工具（`glob`、`grep`、`job_*`、`subagent`、goal/todo/ask-user 等）漏出 catalog：这些工具在首次限制安装之后才注册。`refreshCatalog` 现同步释放本插件自己的掩码，读取完整继承视图，更新 catalog/permanent/gated/selected，并在 `finally` 重装最新掩码；释放窗口内无其他工具执行，最终可见集合不变。
- 插件不直接写入、删除或重写系统提示词历史，只改变工具可见性；在 `in-history` 宿主上，提示词变化以追加快照体现，压缩/新请求序列才清理。

## 激活与 catalog 刷新

`agent/created` 时只对 PTC agent 生效：`ctx.tools.getAll(agent)` 暴露 `run_code` 或会话头 `agentPreset: "ptc"`。catalog 合并 unscoped `tools.getAll`、scoped `tools.getAll(agent)`、unscoped `registrations.getAll` 与继承的 `registrations.getAll(agent)`，排除 `run_code` 与自身五个控制工具；在 `turn/start`、`step/start` 与各控制面调用时刷新。

## 工具

| 工具 | 用途 |
| --- | --- |
| `tool_search({ query })` | 只读。返回关键词命中且**未装载**的工具、描述、gated 标记与激活技能。空查询被拒（索引已常驻 SDK）；`limit` / `namesOnly` 为兼容接受但忽略。 |
| `tool_load({ names, pin? })` | 按精确名装载（字符串或数组）。幂等（`alreadyLoaded`）、部分成功、单次批量上限、LRU 淘汰、gated 拒绝并提示技能、可 pin。技能或常驻索引已给出精确名字时可以直接 load，不必先 search。 |
| `tool_unload({ names? })` | 卸载指定工具或全部已装载工具；不删除宿主提示词历史。 |
| `tool_require({ names?, clear? })` | 兼容别名：只对已装载工具设 pin，不装载；优先用 `tool_load({ pin: true })`。 |
| `tool_inventory({})` | 只读快照：selected/permanent/loaded/availableCount/availableGroups/evicted/required/gated/gatedSkills、admissionChecked、capacity/headroom/latch，以及 searched/loadCalls/refused/evicted 计数。 |

`tool_search`、`tool_load`、`tool_unload`、`tool_require`（以及只读的 `tool_inventory`）是控制面调用：读完结果结束本步，下一模型请求才携带新 SDK；不能在同一个 `run_code` 程序内装载后立即调用新工具。

## 常驻索引、门控与容量

- 常驻 `tools:index` 按能力组列出全部已注册工具，不含描述/装载状态；已知 gated 工具标为 `name[skill]`。
- 门控来自配置 `gatedTools` 与对 `exec.toolSet`/`selected` 的对账；调用对应技能会清除标记，并自动装载 `requiredToolsBySkill` 映射的工具（030 为 `office` → 三个 `document_*` 工具）。
- 默认可变容量 16（`maxLoaded`）；一回合内所有已装载工具都被调用后闩锁到 24（`exceptionMax`），`turn/start` 复位；`headroom = max(0, capacity - selected.size)`；`loadBatchMax=5`；pin 工具不因非活动被淘汰，显式 unload 仍可移除。
- `cordis.patch.yml` 配置键：`enabled`、`maxLoaded=16`、`exceptionMax=24`、`maxQueryChars=256`、`maxDescriptionChars=160`、`searchDescriptionChars=500`、`loadBatchMax=5`、`permanentTools=pwsh,read,write,edit,memory_read,skill`、`maxPermanent=6`、`requiredToolsBySkill={}`（030 配置 `office`）、`activationSkillByTool`、`gatedTools`（030 配置官方 office 工具）。修改配置后需重启。


## MCP 工具

`@deepseek-ai/dsh-mcp-client` 在 **eager** 模式（默认，`toolLoading: "eager"`）下注册的 MCP 工具是普通的全局注册：会进入目录与常驻索引，未被 `tool_load` 选中前不进入 SDK，计入容量，`tool_unload` 与 LRU 淘汰照常生效。MCP 服务连接是异步的，启动后才注册的工具会在下一次目录刷新（`turn/start`、`step/start` 或控制面调用）时出现。

**边界——on-demand MCP 服务。** 使用 `toolLoading: "on-demand"` 时，MCP 客户端把已加载的工具注册进该 agent 自己的作用域（own-scope registration）；这类注册不受 `ctx.tools.restrict` 约束，因此下一次请求即可调用、无需 `tool_load`，不计入 `selected`/容量，本插件也无法卸载它们。要让 MCP 工具同样遵循“先装载后使用”，需把每个此类服务设为 `toolLoading: "eager"`（或删除 on-demand 覆盖）：经共享 MCP manager 条目配置的服务改 `config.servers.<name>.toolLoading`（Settings 或 profile patch）；由已安装插件通过 `ctx.mcpManager.register(...)` 注册的服务，加载模式跟随该插件自身的配置与默认值——例如官方 `@deepseek-ai/dsh-tencent-docs` 默认 `on-demand`，可在 profile patch 中给该插件配置 `toolLoading: eager` 覆盖。本插件只记录这一边界，不代改 MCP 服务配置。

## 安装（030 本地 link + bundle）

030 profile 使用本地 link 依赖与 bundle 条目，由 bundle 应用 `cordis.patch.yml`。

```powershell
$launcher='<launcher>'
$home='<home>'
$version='<version>'
$bin="$launcher/versions/$version/node_modules/@deepseek-ai/dsh/lib/bin.js"
$store="$launcher/.pnpm-store"
$env:DSH_HOME=$home
node $bin plugin --profile web add "link:$launcher/plugins/dsh-ptc-tool-search-030" --config.store-dir=$store
```

确认 `"@hrygo/dsh-ptc-tool-search"` 在 `dsh.profile.bundles` 中，重启实例并新建 PTC 会话。

## 测试

```powershell
node tests/plugin.test.js
node tests/search.test.js
node tests/rc2-regression.test.js
node --check index.js
node --check search.js
```

沙箱禁止 `node --test` 子进程，直接逐文件运行；预期 21+9+5=35 通过。

## 回滚与已知缺口

- **远端回滚基线：** `origin/v0.5.5` 是 0.5.5 的回滚基线；兄弟目录 `plugins/dsh-ptc-tool-search` 仍是旧 021/022 的 git 工作树（签出 0.4.0，远端分支到 0.5.2），不是本分支的回滚来源。回滚时不要扰动活动 linked checkout，可用 `git archive origin/v0.5.5` 导出干净副本（或另建 clone）后改指向 profile link；当前手动卸载路径仍是移除 profile 依赖与 bundle 条目。
- 未声明为超出上述 030 rc.2 验收范围的定稿版本；无 npm 发布，也无稳定远端 release/tag（0.5.5 仅作为回滚/维护基线分支）。
- 标准/native agent 不受影响；不改变权限、沙箱与审批。

## License

MIT，继承上游。
