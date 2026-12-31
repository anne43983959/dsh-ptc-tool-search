# PTC Tool Search (0.6.0 — 030 fork, DSH 0.4.0-rc.2 adaptation)

Local fork of [hrygo/dsh-ptc-tool-search](https://github.com/hrygo/dsh-ptc-tool-search) for PTC-only progressive tool discovery on DeepSeek Harness **0.3.x–0.4.x**, developed for the current **0.4.0-rc.2** stable instance while keeping the 030 0.3.0-rc.2 lineage. Maintained separately from the 0.4.0 copy used by 021/022 and from the 0.5.0–0.5.2 branches in the upstream fork repository. Not published to npm.

> **Version 0.6.0 — finalized release: rc.2 adaptation + permanent timeline/job_output tools; live-verified on DSH 0.4.0-rc.2 after restart (2026-12-31).**
> Package: `@hrygo/dsh-ptc-tool-search@0.6.0`. Compatibility manifest: `engines.dsh = ">=0.3.0-rc.1 <0.5.0-0"`; the 0.4.0-rc.2 app-boot evaluator (`evaluatePluginCompatibility`, prereleases included) reports **no unmet requirements** against `0.4.0-rc.2`, so the profile's exact-version exemption for `@hrygo/dsh-ptc-tool-search@0.5.5` is no longer needed by 0.6.0. Profile `compatibility.json` was not edited in this iteration; the stale 0.5.5 entry is simply unused.
> Verified scope (2026-12-31): offline `node --check` clean; tests **21 plugin + 9 search + 7 rc2 regression = 37 passing**; the rc2 fixture covers deferred base registration, load/unload restriction lifecycle, gated office tools, late-registered base tools, **timeline_* + job_output as permanent with zero slot usage**, and **late-registered new permanent tools becoming visible without load**. **Live acceptance passed on the restarted 0.4.0-rc.2 instance**: `tool_inventory.permanent` = `[edit, job_output, memory_read, pwsh, read, skill, timeline_pull, timeline_read, timeline_tasks, timeline_tree, write]` (11 tools), `selected=[]`, `capacity=16`, `headroom=16`, `availableCount=153`; direct calls to `tools.timeline_tree` / `tools.timeline_tasks` / `tools.timeline_pull` / `tools.timeline_read` / `tools.job_output` succeeded without `tool_load`; loading `job_list` produced `selected=[job_list]`, `headroom=15`, `evicted=[]`; unloading `[job_list, timeline_tree, timeline_pull, job_output]` removed only `job_list`, leaving all 11 permanent tools intact; `timeline_reply`, `job_kill` and `job_list` remained on-demand.
> Known limitations / defects: none known; live acceptance passed as above. Boundaries: PTC agents only; tool selection is per live agent and is not persisted across restart/resume; tool `when` conditions cannot be evaluated directly (unconfigured gating is discovered after a load attempt); the plugin never alters permissions, sandboxing, or approvals; prompt history snapshots are owned by the host and are not deleted on unload (smaller snapshots accumulate until compaction or a new request series); permanent tool schemas add prompt tokens on every request (the five new tools are permanent by design and do not consume load slots).
> **Remote baselines and release:** branch `origin/v0.5.5` (`23d5ce8ea04fa4731b769daf144d88faaf3555e7`) is the rollback point for the accepted 0.5.5 build (pushed before development; only this README/README.zh were updated before that push). `v0.6.0` is the finalized release tag on branch `origin/v0.6.0`, with a GitHub Release.

## What 0.6.0 changed for 0.4.0-rc.2

- **Permanent tool set expanded from 6 to 11**: `pwsh`, `read`, `write`, `edit`, `memory_read`, `skill` plus `timeline_tree`, `timeline_tasks`, `timeline_pull`, `timeline_read`, `job_output`. The five additions follow the 2026-12-31 analysis in session `b57bce87-68df-464f-8f76-5239088ab68c` (turns 24–26): timeline workflow tools and background-job output were failing with `tools.X is not a function` because they were not loaded, despite being required/high-frequency. They are added to `DEFAULT_PERMANENT`, the deployed `cordis.patch.yml`, and `maxPermanent` now derives from `DEFAULT_PERMANENT.length` (11).
- **Permanent tools do not occupy load slots**: they live in `state.permanent`, are never added to `state.selected`, do not affect `headroom = capacity - selected.size`, cannot be unloaded (`tool_unload` returns them unchanged), and are not offered by `tool_search` as unloaded matches. They remain visible through `restrict({ allow })` across catalog refreshes, including when registered after the first restriction (the 0.5.5 lift/read/reinstall path).
- **`timeline_reply` stays on demand**: the 0.4.0-rc.2 runtime exposes five timeline tools; only the four named by the conclusion (`timeline_tree`, `timeline_tasks`, `timeline_pull`, `timeline_read`) are permanent. `timeline_reply` remains searchable/loadable like other mutable tools; `job_kill` and `job_list` likewise remain on demand per the conclusion's minimal set.
- **Timeline grouping**: `tools:index` / `tool_search` / `tool_inventory.availableGroups` recognize the `timeline` group (`/^timeline_/i`) instead of reporting those tools under `singleton`.
- **rc.2 compatibility**: `engines.dsh` widened from `<0.4.0-0` to `>=0.3.0-rc.1 <0.5.0-0`; package description/README/CHANGELOG updated. No host API changes were required beyond 0.5.5: the 0.4.0-rc.2 runtime retains the scoped `ctx.tools.registrations.getAll(agent)`, `ctx.tools.restrict({allow})`, and `systemPrompt.section()` contracts that 0.5.4/0.5.5 already use. Verified by reading the rc.2 `dsh-tools` / `dsh-tool-registry-ptc` documentation and the `dsh-app-boot` compatibility source, plus the offline contract fixture and live restart acceptance.

## What 0.5.4 / 0.5.5 fixed

- **0.5.4** restored the first restriction: on 0.3.0-rc.2 `ctx.tools.getAll(agent)` returned only the PTC root entry (`run_code`), and the unscoped view omitted agent/preset base tools, so the old catalog missed permanent tools, never installed `restrict({allow})`, and injected the full tool SDK. The fork now also reads inherited registrations, keeps `permanent ∪ selected` as the idempotent mask key, and uses the current official gated mapping (`document_render`, `document_convert`, `document_recalculate`, plus `office_convert`).
- **0.5.5** closed the late-registration gap: some inherited base tools (`glob`, `grep`, `job_*`, `subagent`, goal/todo/ask-user, etc.) register after the first restriction is installed. `refreshCatalog` now synchronously lifts this plugin's own mask, reads the complete inherited view, updates catalog/permanent/gated/selected state, and reinstalls the updated mask in `finally`; no other tool executes during the lift window. The final visible set is unchanged.
- The plugin still does not write, delete, or rewrite system prompt history; it only changes tool visibility. With an `in-history` provider the host appends changed prompt sections; compaction/new series clears old snapshots.

## Activation and catalog refresh

On `agent/created` the plugin activates only for PTC agents, recognized by either `run_code` being exposed through `ctx.tools.getAll(agent)` or session header `agentPreset: "ptc"`. It gathers the catalog from unscoped `tools.getAll`, scoped `tools.getAll(agent)`, unscoped `registrations.getAll`, and inherited `registrations.getAll(agent)`, excluding `run_code` and its own five control tools. It refreshes the catalog on `turn/start`, `step/start`, and control-plane calls.

## Tools

| Tool | Purpose |
| --- | --- |
| `tool_search({ query })` | Read-only. Returns keyword-matched **not-loaded** tools with descriptions, gated marks, and activation skill. Empty query is rejected because the resident index is already in the SDK. `limit` / `namesOnly` accepted for compatibility but ignored. Permanent tools are excluded from results as already available. |
| `tool_load({ names, pin? })` | Load exact names (string or array). Idempotent (`alreadyLoaded`), partial success, per-call batch limit, LRU eviction, gated refusal with activation skill, optional pin. Exact names known from a skill or resident index can be loaded directly without a prior `tool_search`. Permanent names return `alreadyLoaded` and are never selected. |
| `tool_unload({ names? })` | Unload named tools or all loaded tools. Permanent tools are not affected. Does not delete host prompt history. |
| `tool_require({ names?, clear? })` | Compatibility alias: pin loaded tools without loading. Prefer `tool_load({ pin: true })`. |
| `tool_inventory({})` | Read-only snapshot: selected/permanent/loaded/availableCount/availableGroups/evicted/required/gated/gatedSkills, admissionChecked, capacity/headroom/latch, searched/loadCalls/refused/evicted counters. |

`tool_search`, `tool_load`, `tool_unload`, `tool_require` (and `tool_inventory` as a control-plane read) are single-step control-plane calls: end the step after reading the result; the new SDK arrives on the next model request. Loading and calling in the same `run_code` program is not possible. Permanent tools (`permanent`) are already declared in the SDK and need no control-plane call.

## Resident index, gating, capacity, configuration

- The resident `tools:index` lists every registered tool grouped by capability, no descriptions or loaded state; gated tools are marked `name[skill]`. Groups include `timeline` for `timeline_*`.
- Gating uses configured `gatedTools` plus reconciliation of `exec.toolStep.declarations` against `selected` (the current rc.2 contract; 0.5.x changelog entries mentioning `exec.toolSet` are historical); invoking the matching skill clears marks and loads `requiredToolsBySkill` entries.
- Default mutable capacity is 16 (`maxLoaded`); calling every loaded tool in a turn latches it to 24 (`exceptionMax`), reset at `turn/start`. `headroom = max(0, capacity - selected.size)`; `loadBatchMax=5`; pinned tools survive inactivity eviction; explicit unload removes them. **Permanent tools do not count toward `selected` or capacity/headroom.**
- Config keys: `enabled`, `maxLoaded=16`, `exceptionMax=24`, `maxQueryChars=256`, `maxDescriptionChars=160`, `searchDescriptionChars=500`, `loadBatchMax=5`, `permanentTools` default = the 11 names above, `maxPermanent=11` (defaults to `permanentTools.length`), `requiredToolsBySkill` (deployment maps `office` to the three `document_*` tools), `activationSkillByTool`, `gatedTools` (deployment sets the official office tools). The deployed `cordis.patch.yml` sets `maxPermanent: 11` and the 11 `permanentTools` explicitly. Restart applies configuration changes.

## MCP tools

MCP tools registered by `@deepseek-ai/dsh-mcp-client` in **eager** mode (the default, `toolLoading: "eager"`) are ordinary global registrations. They appear in the catalog and resident index, stay out of the SDK until `tool_load` selects them, count against capacity, and honour `tool_unload` and LRU eviction. Server connections are asynchronous, so tools registered after startup appear from the next catalog refresh (`turn/start`, `step/start`, or a control-plane call).

**Boundary — on-demand MCP servers.** With `toolLoading: "on-demand"` the MCP client registers the tools an agent loads in that agent's own scope. Own-scope registrations are exempt from `ctx.tools.restrict`, so such tools become callable on the next request without `tool_load`, are not counted in `selected`/capacity, and cannot be removed by this plugin. To keep MCP tools under the same load-before-use rule, configure every such server with `toolLoading: "eager"` (or remove the on-demand override). For servers configured through the shared MCP manager entry, set `config.servers.<name>.toolLoading` (Settings or the profile patch). For servers registered by an installed plugin through `ctx.mcpManager.register(...)`, the loading mode follows that plugin's own config and default — for example the official `@deepseek-ai/dsh-tencent-docs` plugin defaults to `on-demand` and can be switched with its plugin config `toolLoading: eager` in the profile patch. This plugin only documents the boundary; it does not rewrite MCP server configuration.

## Install (local link + bundle)

The profile uses a local link dependency plus the bundle entry; the bundle applies `cordis.patch.yml`.

```powershell
$launcher='<launcher>'
$home='<home>'
$version='<version>'
$bin="$launcher/versions/$version/node_modules/@deepseek-ai/dsh/lib/bin.js"
$store="$launcher/.pnpm-store"
$env:DSH_HOME=$home
node $bin plugin --profile web add "link:$launcher/plugins/dsh-ptc-tool-search-030" --config.store-dir=$store
```

Ensure `"@hrygo/dsh-ptc-tool-search"` is present in `dsh.profile.bundles`, then restart the instance and open a PTC session. For the current rc2 stable instance the link already points at `plugins/dsh-ptc-tool-search-030`; the new source is loaded on the next instance restart.

## Tests

```powershell
node tests/plugin.test.js
node tests/search.test.js
node tests/rc2-regression.test.js
node --check index.js
node --check search.js
```

Run files directly; `node --test` child spawning is blocked by the local sandbox. Expected: **21 + 9 + 7 = 37 passing**.

Compatibility check readback (rc2 app-boot evaluator, `runtime=0.4.0-rc.2`): the manifest evaluates **compatible** on `0.3.0-rc.1`, `0.3.0-rc.2`, `0.3.0`, `0.3.5`, `0.4.0-rc.1`, `0.4.0-rc.2`, `0.4.0`, `0.4.1`; `0.5.0-0` / `0.5.0-rc.1` are outside the declared `<0.5.0-0` range.

## Rollback and known gaps

- **Remote rollback baseline:** `origin/v0.5.5` (`23d5ce8ea04fa4731b769daf144d88faaf3555e7`) is the accepted 0.5.5 rollback baseline; the finalized 0.6.0 release is tag `v0.6.0` on branch `origin/v0.6.0`. The sibling `plugins/dsh-ptc-tool-search` remains the older 021/022 git worktree (0.4.0 checked out; its remote branches go through 0.5.5 now fetched) and is not the rollback source for this fork. To roll back without disturbing the live linked checkout, export a clean copy with `git archive origin/v0.5.5` (or check out a separate clone) and repoint the profile link; removal of the profile dependency/bundle entry remains the manual uninstall path.
- **Finalized release:** `v0.6.0` is the finalized release for DSH 0.4.0-rc.2 (Git tag + GitHub Release); 0.5.5 remains the prior rollback branch baseline. No npm publish; the GitHub Release is the remote release artifact.
- Standard/native agents are unchanged; the plugin does not manage permissions, sandboxing, or approvals.

## License

MIT, inherited from the upstream project.
