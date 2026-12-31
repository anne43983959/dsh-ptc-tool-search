# PTC Tool Search (030 fork 0.5.5)

Local fork of [hrygo/dsh-ptc-tool-search](https://github.com/hrygo/dsh-ptc-tool-search) for PTC-only progressive tool discovery on DeepSeek Harness **0.3.0-rc.2** (030). Maintained separately from the 0.4.0 copy used by 021/022 and from the 0.5.0–0.5.2 branches in the upstream fork repository. Not published to npm.

> **Remote rollback baseline:** branch `origin/v0.5.5` (pushed 2026-12-31) preserves the accepted 0.5.5 runtime code as the rollback point for the next iteration. The runtime code is unchanged from the 2026-12-15 acceptance; only this self-description was updated before the push.
> **0.4.0-rc.2 status — not yet certified:** 0.5.5 is currently loaded by the 0.4.0-rc.2 stable instance only through the profile's exact-version compatibility exemption; `engines.dsh` still claims `0.3.x` only. Do not treat 0.5.5 as an rc.2-certified release; the next iteration updates compatibility and the permanent tool set.

> **Version 0.5.5 — current 030 running baseline (verified 2026-12-15 12:05 restart).**
> Package: `@hrygo/dsh-ptc-tool-search@0.5.5`. Compatibility manifest accepts `0.3.x`; verified against `0.3.0-rc.2`.
> Verified scope: initial SDK exposes only 12 direct bindings; `tool_inventory` reports permanent `[edit,memory_read,pwsh,read,skill,write]`, `selected=[]`, `availableCount=141` with `file=2`, `jobs=3`, `team=9`, `orchestration=5` restored; `tool_search({query:"grep"})` matched 1; direct no-search `tool_load({names:["glob"]})` succeeded and the next request could call `glob` (9 paths), then unload restored the permanent-only baseline; `tools:sdk` baseline is 13,614 chars, loading `glob` rises only to 14,584, unloading returns to 13,614. Tests: 21 plugin + 9 search + 5 rc2 regression = 35 passing.
> Known limitations / defects: none known that block use on 0.3.0-rc.2. Boundaries: PTC agents only; tool selection is per live agent and is not persisted across restart/resume; tool `when` conditions cannot be evaluated directly (unconfigured gating is discovered after a load attempt); the plugin never alters permissions, sandboxing, or approvals; prompt history snapshots are owned by the host and are not deleted on unload (smaller snapshots accumulate until compaction or a new request series); the local Git repository added on 2026-12-31 tracks `origin` and records `origin/v0.5.5` as this build's rollback baseline; do not run `git reset --hard` on the live linked checkout.

## What 0.5.4 / 0.5.5 fixed for rc.2

- **0.5.4** restored the first restriction: on rc.2 `ctx.tools.getAll(agent)` returns only the PTC root entry (`run_code`), and the unscoped view omits agent/preset base tools, so the old catalog missed permanent tools, never installed `restrict({allow})`, and injected the full tool SDK. The fork now also reads inherited registrations, keeps `permanent ∪ selected` as the idempotent mask key, and uses the current official gated mapping (`document_render`, `document_convert`, `document_recalculate`, plus `office_convert`).
- **0.5.5** closed the late-registration gap: some inherited base tools (`glob`, `grep`, `job_*`, `subagent`, goal/todo/ask-user, etc.) register after the first restriction is installed. `refreshCatalog` now synchronously lifts this plugin's own mask, reads the complete inherited view, updates catalog/permanent/gated/selected state, and reinstalls the updated mask in `finally`; no other tool executes during the lift window. The final visible set is unchanged.
- The plugin still does not write, delete, or rewrite system prompt history; it only changes tool visibility. With an `in-history` provider the host appends changed prompt sections; compaction/new series clears old snapshots.

## Activation and catalog refresh

On `agent/created` the plugin activates only for PTC agents, recognized by either `run_code` being exposed through `ctx.tools.getAll(agent)` or session header `agentPreset: "ptc"`. It gathers the catalog from unscoped `tools.getAll`, scoped `tools.getAll(agent)`, unscoped `registrations.getAll`, and inherited `registrations.getAll(agent)`, excluding `run_code` and its own five control tools. It refreshes the catalog on `turn/start`, `step/start`, and control-plane calls.

## Tools

| Tool | Purpose |
| --- | --- |
| `tool_search({ query })` | Read-only. Returns keyword-matched **not-loaded** tools with descriptions, gated marks, and activation skill. Empty query is rejected because the resident index is already in the SDK. `limit` / `namesOnly` accepted for compatibility but ignored. |
| `tool_load({ names, pin? })` | Load exact names (string or array). Idempotent (`alreadyLoaded`), partial success, per-call batch limit, LRU eviction, gated refusal with activation skill, optional pin. Exact names known from a skill or resident index can be loaded directly without a prior `tool_search`. |
| `tool_unload({ names? })` | Unload named tools or all loaded tools. Does not delete host prompt history. |
| `tool_require({ names?, clear? })` | Compatibility alias: pin loaded tools without loading. Prefer `tool_load({ pin: true })`. |
| `tool_inventory({})` | Read-only snapshot: selected/permanent/loaded/availableCount/availableGroups/evicted/required/gated/gatedSkills, admissionChecked, capacity/headroom/latch, searched/loadCalls/refused/evicted counters. |

`tool_search`, `tool_load`, `tool_unload`, `tool_require` (and `tool_inventory` as a control-plane read) are single-step control-plane calls: end the step after reading the result; the new SDK arrives on the next model request. Loading and calling in the same `run_code` program is not possible.

## Resident index, gating, capacity, configuration

- The resident `tools:index` lists every registered tool grouped by capability, no descriptions or loaded state; gated tools are marked `name[skill]`.
- Gating uses configured `gatedTools` plus reconciliation of `exec.toolSet` against `selected`; invoking the matching skill clears marks and loads `requiredToolsBySkill` entries.
- Default mutable capacity is 16 (`maxLoaded`); calling every loaded tool in a turn latches it to 24 (`exceptionMax`), reset at `turn/start`. `headroom = max(0, capacity - selected.size)`; `loadBatchMax=5`; pinned tools survive inactivity eviction; explicit unload removes them.
- Config keys in `cordis.patch.yml`: `enabled`, `maxLoaded=16`, `exceptionMax=24`, `maxQueryChars=256`, `maxDescriptionChars=160`, `searchDescriptionChars=500`, `loadBatchMax=5`, `permanentTools=pwsh,read,write,edit,memory_read,skill`, `maxPermanent=6`, `requiredToolsBySkill={}` (030 deployment maps `office` to the three `document_*` tools), `activationSkillByTool`, `gatedTools` (030 deployment sets the official office tools). Restart applies configuration changes.


## MCP tools

MCP tools registered by `@deepseek-ai/dsh-mcp-client` in **eager** mode (the default, `toolLoading: "eager"`) are ordinary global registrations. They appear in the catalog and resident index, stay out of the SDK until `tool_load` selects them, count against capacity, and honour `tool_unload` and LRU eviction. Server connections are asynchronous, so tools registered after startup appear from the next catalog refresh (`turn/start`, `step/start`, or a control-plane call).

**Boundary — on-demand MCP servers.** With `toolLoading: "on-demand"` the MCP client registers the tools an agent loads in that agent's own scope. Own-scope registrations are exempt from `ctx.tools.restrict`, so such tools become callable on the next request without `tool_load`, are not counted in `selected`/capacity, and cannot be removed by this plugin. To keep MCP tools under the same load-before-use rule, configure every such server with `toolLoading: "eager"` (or remove the on-demand override). For servers configured through the shared MCP manager entry, set `config.servers.<name>.toolLoading` (Settings or the profile patch). For servers registered by an installed plugin through `ctx.mcpManager.register(...)`, the loading mode follows that plugin's own config and default — for example the official `@deepseek-ai/dsh-tencent-docs` plugin defaults to `on-demand` and can be switched with its plugin config `toolLoading: eager` in the profile patch. This plugin only documents the boundary; it does not rewrite MCP server configuration.

## Install (030 local link + bundle)

The 030 profile uses a local link dependency plus the bundle entry; the bundle applies `cordis.patch.yml`.

```powershell
$launcher='<launcher>'
$home='<home>'
$version='<version>'
$bin="$launcher/versions/$version/node_modules/@deepseek-ai/dsh/lib/bin.js"
$store="$launcher/.pnpm-store"
$env:DSH_HOME=$home
node $bin plugin --profile web add "link:$launcher/plugins/dsh-ptc-tool-search-030" --config.store-dir=$store
```

Ensure `"@hrygo/dsh-ptc-tool-search"` is present in `dsh.profile.bundles`, then restart the instance and open a PTC session.

## Tests

```powershell
node tests/plugin.test.js
node tests/search.test.js
node tests/rc2-regression.test.js
node --check index.js
node --check search.js
```

Run files directly; `node --test` child spawning is blocked by the local sandbox. Expected: 21 + 9 + 5 = 35 passing.

## Rollback and known gaps

- **Remote rollback baseline:** `origin/v0.5.5` is the 0.5.5 rollback baseline; the sibling `plugins/dsh-ptc-tool-search` remains the older 021/022 git worktree (0.4.0 checked out; its remote branches go through 0.5.2) and is not a rollback source for this fork. To roll back without disturbing the live linked checkout, export a clean copy from `git archive origin/v0.5.5` (or check out a separate clone) and repoint the profile link; removal of the profile dependency/bundle entry remains the manual uninstall path.
- Not a finalized release beyond the stated 030 rc.2 acceptance; no npm publish and no stable remote release/tag exists (0.5.5 is a rollback/maintenance baseline branch only).
- Standard/native agents are unchanged; the plugin does not manage permissions, sandboxing, or approvals.

## License

MIT, inherited from the upstream project.
