# Changelog

## 0.6.0 — 2026-12-31

### Changed

- Adapted to DSH 0.4.0-rc.2: `engines.dsh` widened from `>=0.3.0-rc.1 <0.4.0-0` to `>=0.3.0-rc.1 <0.5.0-0`. The rc.2 app-boot `evaluatePluginCompatibility` reports the manifest compatible with `0.4.0-rc.2` (and 0.3.0-rc.1 through 0.4.1) with no exemption; the profile's exact-version exemption for `@hrygo/dsh-ptc-tool-search@0.5.5` is no longer needed by 0.6.0. Profile `compatibility.json` was not modified in this iteration; the stale 0.5.5 entry is unused. Package version/description, README.md and README.zh.md updated.
- Permanent tool set expanded from 6 to 11: `pwsh`, `read`, `write`, `edit`, `memory_read`, `skill`, plus `timeline_tree`, `timeline_tasks`, `timeline_pull`, `timeline_read`, `job_output`. Implemented in `DEFAULT_PERMANENT` and the deployed `cordis.patch.yml`; `maxPermanent` now derives from `DEFAULT_PERMANENT.length` (11).
- The five new permanent tools never enter `selected`, do not consume load slots (`headroom` stays 16 with permanent-only loaded set), cannot be unloaded, and stay visible across catalog refreshes — including when registered after the first restriction. Basis: session `b57bce87-68df-464f-8f76-5239088ab68c` turns 24–26 (44 timeline failures + 8 main-session job_output failures were `tools.X is not a function` because the tools were not loaded; recommended minimal permanent set is these five). `timeline_reply` (present in 0.4.0-rc.2), `job_kill` and `job_list` intentionally remain on demand per the conclusion.
- Added the `timeline` capability group (`/^timeline_/i`) so the resident index, search results and inventory groups no longer report `timeline_*` under `singleton`.

### Tests

- `tests/rc2-regression.test.js` extended from 5 to 7 tests: (1) `timeline_*` + `job_output` are permanent/visible without load, consume zero capacity, survive unload attempts, and are excluded from search matches; (2) late-registered new permanent tools become visible without load after catalog refresh while exactly one restriction mask remains active. The rc2 fixture's permanent base expanded to the 11 names and `job_output` moved out of the late-only set.
- `node --check` clean for `index.js`, `search.js`, `tests/rc2-regression.test.js`; `tests/plugin.test.js` 21/21, `tests/search.test.js` 9/9, `tests/rc2-regression.test.js` 7/7 → **37 passing**.
- Compatibility matrix via rc2 app-boot evaluator (runtime 0.4.0-rc.2): compatible on `0.3.0-rc.1`, `0.3.0-rc.2`, `0.3.0`, `0.3.5`, `0.4.0-rc.1`, `0.4.0-rc.2`, `0.4.0`, `0.4.1`; incompatible on `0.5.0-0` / `0.5.0-rc.1` (outside declared range).

### Remote baseline, live acceptance and release

- Rollback baseline pushed before development: branch `v0.5.5` at `23d5ce8ea04fa4731b769daf144d88faaf3555e7` (accepted 0.5.5 runtime code; only README/README.zh were updated before that push to record the baseline and rc.2-uncertified status).
- Development baseline: branch `v0.6.0`; finalized release tag `v0.6.0` with a GitHub Release.
- **Live acceptance — passed on a restarted 0.4.0-rc.2 instance (2026-12-31):** `tool_inventory.permanent` and `loaded` both contained the 11 tools `[edit, job_output, memory_read, pwsh, read, skill, timeline_pull, timeline_read, timeline_tasks, timeline_tree, write]`; `selected=[]`, `capacity=16`, `headroom=16`, `availableCount=153`; `availableGroups` showed `timeline:1` / `jobs:2` (timeline_reply, job_kill, job_list still on demand) and `office_convert` remained gated. Without `tool_load`, direct calls to `tools.timeline_tree` (created self-check tree `tree-328ae6360b7ff930`), `tools.timeline_tasks` (3/3 tasks), `tools.timeline_pull`, `tools.timeline_read`, and `tools.job_output` (read background job `pwsh-d81074a6b9284677`, output `job-output-selfcheck-ok`, status `completed`) all succeeded. Loading `job_list` returned `loaded=[job_list]`, `headroom=15`, `evicted=[]`; the next request exposed `job_list` while all 11 permanent tools stayed loaded. `tool_unload([job_list, timeline_tree, timeline_pull, job_output])` unloaded only `job_list` (manual), left permanent/loaded at 11, restored `selected=[]` and `headroom=16`; after unload, `timeline_pull` was still directly callable and `job_list` left the SDK.

## 0.5.5 — 2026-12-15

### Fixed

- DSH 0.3.0-rc.2 catalog completeness: some inherited base tools are registered after 0.5.4 installs its first restriction (`glob`, `grep`, `job_*`, `subagent`, goal/todo/ask-user etc.). `registrations.getAll(agent)` honours the active restrict mask, so those late registrations were invisible to `refreshCatalog`; they never entered `state.catalog`, `tool_search` could not find them, and `tool_load` could not load them (a regression from 022, where `ctx.tools.schemas(agent)` covered them).
- `refreshCatalog` now synchronously releases this plugin's own restriction before reading the inherited view, collects the complete catalog (including late base tools), updates permanent/selected/gated state, and reinstalls the updated restriction in `finally`. No other tool executes during the lift window; the final visible set is unchanged (permanent + selected + own controls).
- Added regression test `rc2 contract: inherited base tools registered after the first restriction are discovered and loadable` (rc2-regression suite now 5 tests): late base tools enter catalog/inventory, `tool_search` finds `glob`, `tool_load` exposes it next request, unloaded siblings stay hidden, permanent tools remain visible, one restriction mask remains active.

### Tests

- `tests/plugin.test.js` 21/21, `tests/search.test.js` 9/9, `tests/rc2-regression.test.js` 5/5.

### Live acceptance — 2026-12-15 12:05 (fresh rc.2 process, Web GUI port 61770)

- Initial SDK exposed 12 direct bindings; `grep`/`glob`/`office_read`/`subagent` were `undefined` until loaded. `tool_inventory`: permanent=`[edit,memory_read,pwsh,read,skill,write]`, selected/loaded only permanent, **availableCount=141** (groups singleton55, word8, excel16, ppt2, web39, media2, team9, **file2**, **jobs3**, **orchestration5**), memoryRead=available, gated four office tools.
- `tool_search({query:"grep"})` → matched=1, tools=[grep], selected stayed empty. Direct no-search `tool_load({names:["glob"]})` → loaded `[glob]`, `admissionChecked=true`; next request SDK exposed `glob`, actual `glob({pattern:"*.mjs", path:".sandbox/ptc-tool-search-deploy-20261215"})` returned 9 paths. `tool_unload({names:["glob"]})` → selected empty, loaded restored to six permanent, headroom16/capacity16.
- Prompt stability: T29S1 seq5494 only appended tools:index[2673] update (no full tools:sdk churn from unrestricted read); after glob load seq5526 tools:sdk=14,584 chars (only +970 over baseline 13,614); after unload seq5543 tools:sdk=13,614. Lifting/reinstalling mask in refreshCatalog produced no per-step prompt churn.
- Catalog/regression tests after fix: 21 + 9 + 5 = 35 passed; the new late-registration case fails on the 0.5.4 backup (4/5).

## 0.5.4 — 2026-12-15

### Fixed

- DSH 0.3.0-rc.2 PTC regression: `ctx.tools.getAll(agent)` returns only the root entry (`run_code`) and the unscoped view misses agent/preset-scoped base tools. The catalog therefore dropped `pwsh/read/write/edit/memory_read/skill`, `permanentTools` resolved empty, and `restrict({allow})` was never installed. The un-restricted PTC SDK then declared every registered tool (about 183–186 KB of `tools:sdk`) and every tool_load/tool_unload appended another full snapshot to the in-history system prompt.
- Catalog collection now also reads scoped visible registrations through the rc.2 runtime `ctx.tools.registrations.getAll(...)` when present (public `getAll()` fallbacks kept), filters `run_code` and the plugin's own five control tools, and refreshes before restriction is evaluated.
- Restriction installation is deferred and idempotent: `applyRestriction` keys on sorted `permanent ∪ selected`, releases the previous mask, records success only after `restrict()` returns, logs failure without marking installed, and is retried from catalog refreshes. `installAgentTools` resets state on disposal.
- `refreshCatalog` re-applies restrictions. Gated-tool marks cleared by a successful skill activation are tracked with `skillsActivated` and are no longer re-seeded from `config.gatedTools` on every refresh.
- Mount config and default activation map now use the current official tools `document_render`, `document_convert`, `document_recalculate` (keeping `office_convert`), so loading the `office` skill auto-loads the three document tools.

### Tests

- Added `tests/rc2-regression.test.js` (4 tests) with an rc.2 contract fixture: `getAll(agent)` exposes only `run_code`, base tools register after `agent/created`, `registrations.getAll(agent)` is the visible registration view, and `restrict({allow})` filters inherited tools while keeping own registrations.
- Draft verification: existing `tests/plugin.test.js` 21/21, `tests/search.test.js` 9/9, new rc.2 regression 4/4. The same new tests fail 3/4 against the live 0.5.3 implementation.

### Scope

- Only `plugins/dsh-ptc-tool-search-030` (030 local version) was modified; the original `plugins/dsh-ptc-tool-search` 0.4.0 used by 021/022 was not touched.

### Live acceptance — 2026-12-15 11:51 (fresh rc.2 process, Web GUI port 52247)

- Initial system snapshot: 16,406 chars, 14 parts; `tools:sdk` 13,614 chars (was 185,961), `tools:index` 2,369 chars. SDK exposed 12 direct bindings: `read/write/edit/skill/pwsh/memory_read/tool_search/tool_load/tool_unload/tool_inventory/tool_require/cua`; `office_read/excel_open/session_search/grep/terminal_list` were `undefined`.
- `tool_inventory`: permanent=`[edit,memory_read,pwsh,read,skill,write]`, selected/loaded only permanent, availableCount=116, memoryRead=available, gated=`[document_convert,document_recalculate,document_render,office_convert]` with activationSkill `office`.
- Load/unload probe: `tool_load([terminal_list])` → next SDK had 13 keys including `terminal_list`; call returned `[]`; unloaded tools stayed hidden. `tool_unload([terminal_list])` → next SDK had 12 keys, `terminal_list` undefined, headroom 16, capacity 16, exceptionLatched false. System snapshot after load: 14,066 chars `tools:sdk` 14,003; after unload: 13,677 chars `tools:sdk` 13,614 (only loaded set emitted).
- Gate probe: `tool_load([document_convert])` refused `{reason:"gated", activationSkill:"office"}`. `skill({name:"office"})` → next SDK exposed `document_render/document_convert/document_recalculate` (15 keys total), inventory selected/required all three, gated `[]`, `document_recalculate(sample.xlsx)` succeeded in 1,427 ms returning 6,645 B temp xlsx. `office_read` remained `undefined`.
- Post-restart snapshot sizes: baseline 16,406 chars → after office activation 18,994 chars total (`tools:index` 2,225 + `tools:sdk` 16,641); each load/unload still appends one snapshot of the current loaded-only SDK (~3.5–5k tokens) due DSH rc.2 in-history system prompt updates. Old pre-restart snapshots remain in this resumed session's history until compaction/new session; new snapshots themselves are small.

## 0.5.3 — 2026-12-14

- `engines.dsh` widened from exact `0.3.0-rc.1` to `>=0.3.0-rc.1 <0.4.0-0`, so a future 0.3.0-rc.2 home passes the compatibility gate without a profile exemption. Runtime code unchanged from 0.5.2.

## 0.5.2 — 2026-12-14

- Refresh the catalog on every `step/start` and on every `tool_search` execution, not only at `turn/start` and not only when empty: the agent's base tools (pwsh/read/write/skill/web_*) are assembled after `turn/start`, so the index stayed at app-scope tools only.

## 0.5.1 — 2026-12-14

0.3.0-rc.1 PTC surface fix: discovery tools are program bindings, not top-level tools.

### Fixed

- Catalog refresh on `turn/start` and lazily in `tool_search`: `agent/created` can see only `run_code`, so the catalog was empty even though the tools registered.
- Registration no longer calls `restrict` with an empty allow list.
- Registration is retried at `turn/start` if the initial `agent/created` install failed.

### Added

- A `tools:discovery` system-prompt section: if `tool_search` is not a top-level tool (DSH 0.3.0-rc.1 PTC), call `tools.tool_search(...)` / `tools.tool_load(...)` inside `run_code` programs.

## 0.5.0 — 2026-12-13

0.3.0-rc.1 build in a separate directory; the 0.4.0 tree stays untouched for 0.2.x.

### Changed

- Catalog and PTC detection now use `ctx.tools.getAll(agent)` (was `ctx.tools.schemas(agent)`).
- Catalog unions the unscoped view (`ctx.tools.getAll()`) with the agent view: a 0.3 PTC root lists only the program entry, so the agent view alone yields an empty searchable catalog.
- Admission reconciliation reads `exec.toolStep.declarations` (was `exec.toolSet`).
- `isPtcAgent` no longer probes `ctx.tools.selectExecutor` (removed upstream); `run_code` presence and `agentPreset` remain.
- Tests mock `getAll` and `toolStep`.

## 0.4.0 — 2026-11-17

Breaking change: discovery no longer loads tools, and a resident index names every registered tool.

### Added

- Resident `tools:index` systemPrompt section: names grouped by capability, known gated tools marked with their
  activation skill, and a three-line discovery policy. No descriptions, no loaded state, no per-request churn.
- `tool_load({ names, pin? })`: exact-name loading, idempotent (`alreadyLoaded`), partial success,
  per-call batch limit, LRU eviction, gated refusal, and optional pinning.
- Admission reconciliation: when `exec.toolSet` is available, a selected tool missing from the admitted step view
  is unloaded with `reason: "gated"`, recorded in `knownGated`, and refused on the next load.
- Inventory now reports `gated`, `gatedSkills`, `admissionChecked`, and searched/loadCalls/refused/evicted counters.
- `gatedTools` config (tool → activation skill) for pre-marking known gated tools; `activationSkillByTool` hints.
- `skill` is now a permanent slot by default (5 → 6) so "check the skill catalog first" is always executable.

### Changed

- `tool_search` is read-only: returns only keyword matches that are not loaded, never loads, never counts against
  capacity, and no longer returns the whole catalog. Empty query is rejected.
- Search ranking uses word boundaries (so "vision" no longer matches "revision") and weights exact names above
  name tokens above description tokens.
- `tool_require` remains as a compatibility alias for pinning; prefer `tool_load({ pin: true })`.
- `requiredToolsBySkill` now loads (not only pins) the mapped tools when the skill is invoked, and clears matching
  gated marks.

### Tests

- 29 tests: 20 plugin-level (activation, index section, read-only search, load/idempotency/batch/capacity,
  gated refusal, reconcile discovery, skill activation, unload, pin, schema subset) and 9 ranking tests.

## 0.3.1 — 2026-11-09


### Fixed

- `tool_search` and `tool_inventory` output schemas no longer use an object-form `additionalProperties`. DeepSeek Harness 0.2.2 enforces a JSON-schema subset where `additionalProperties` must be a boolean; creating a session rejects the whole agent when any tool output schema falls outside it (`JsonSchemaError: ... availableGroups.additionalProperties must be a boolean`).
- `availableGroups` keeps its `{ group: count }` shape; counts still come from the plugin catalog and are integers at runtime.

### Added

- Schema-subset guard test: walks every registered output schema and enforces the host subset (boolean `additionalProperties`, one scalar `type`, declared `required` names, keyword whitelist).

### Tests

- 25 tests: 21 plugin-level and 4 search-ranking.

## 0.3.0 — 2026-11-09

### Added

- Permanent slots: a small configured permanentTools set (default pwsh, read, write, edit, memory_read, present-only; max 6) is always allowed, does not consume the 16/24 capacity, and is never auto-unloaded.
- tool_inventory exposes permanent, availableCount, availableGroups, controlViolation; loaded is the permanent+selected union.
- tool_search({ namesOnly: true }) returns a compact names/groups index without loading; notLoaded excludes permanent tools.
- Control-plane results (tool_search, tool_unload, tool_require) now carry controlPlane, nextRequest, and instruction; the static contract tells the model to call them alone and use the new SDK on the next request.
- Same-step control/business mixing is audited in controlViolation (warning only, not blocking).

### Tests

- 24 tests: 20 plugin-level and 4 search-ranking.

## 0.2.1 — 2026-11-08

### Fixed

- Activate on DeepSeek Harness 0.2.2 PTC agents where `run_code` is supplied by the PTC tool executor and is no longer present in `ctx.tools.schemas(agent)`. The plugin now also recognises `agentPreset: "ptc"` and the selected executor's `describe()` output.
- Replace the exact `engines.dsh` pin with `>=0.2.1-rc.5 <0.2.3-0`, so 0.2.1-rc.5 and 0.2.2-rc.1 pass without a profile-level exact-version exemption.

### Added

- `requiredToolsBySkill` config mapping: pin catalog tools when a matching `skill` call is observed.

### Changed

- Add regression tests for the 0.2.2 registry shape, standard-agent non-activation, executor-based detection, and `requiredToolsBySkill` pinning (19 tests total).
- Rewrite README / README.zh.md for the local fork: activation, tools, capacity rules, configuration, install, tests, rollback, limitations.

## 0.2.0 — 2026-11-08

### Added

- Complete tool index with `catalogComplete`, `totalTools`, groups and one-line descriptions.
- `tool_unload({ names? })` for explicit unload.
- `tool_inventory({})` read-only snapshot.
- `tool_require({ names?, clear? })` pins that survive inactivity auto-unload.
- 16/24 capacity latch, `autoUnloadMax`, headroom-driven loading, LRU auto-unload with `autoUnloaded` warnings.
- Resident `TOOL DISCOVERY CONTRACT` facts in the tool descriptions.

## 0.1.1 — 2026-10-18

### Changed

- Replace the plugin icon with a transparent 36×36 code-search glyph, reviewed in both themes.
- Expand live GPT/Muse A/B coverage to repeated four-turn workflows with multiple tools and image generation; publish token, latency and charge-availability measurements.

Discovery runtime code and Harness compatibility are unchanged.

## 0.1.0 — 2026-10-18

### Added

- Per-agent PTC discovery through the official Harness scoped registry.
- Bounded lexical search with exact-name ranking and configurable result summaries.
- Existing policy enforcement and cleanup when an agent or plugin is disposed.
- English and Chinese display metadata, documentation and an original SVG icon.
- Tests and documented GPT/Muse compatibility and context measurements.

This initial public release supports Harness 0.2.1-rc.2. Selections are not persisted across recreated agents.