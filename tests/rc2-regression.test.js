import test from 'node:test';
import assert from 'node:assert/strict';
import { apply } from '../index.js';

const LEGACY_BASE = ['pwsh', 'read', 'write', 'edit', 'memory_read', 'skill'];
const NEW_PERMANENT = ['timeline_tree', 'timeline_tasks', 'timeline_pull', 'timeline_read', 'job_output'];
const BASE = [...LEGACY_BASE, ...NEW_PERMANENT];
const GLOBAL = ['tool_alpha', 'tool_beta', 'tool_gamma', 'tool_delta', 'document_render', 'document_convert', 'document_recalculate'];
const LATE = ['glob', 'grep', 'subagent'];
const OWN = ['tool_search', 'tool_load', 'tool_unload', 'tool_inventory', 'tool_require'];

function rc2Fixture() {
  const handlers = new Map();
  const agents = new Map();
  const mk = name => ({ name, description: 'Fixture ' + name + ' description.' });
  let order = 0;
  const emit = (name, ...args) => { for (const h of handlers.get(name) ?? []) h(...args); };
  const inherited = (state) => {
    const all = [
      ...GLOBAL.map(mk),
      ...(state.baseAvailable ? LEGACY_BASE.map(mk) : []),
      ...(state.newPermanentAvailable ? NEW_PERMANENT.map(mk) : []),
      ...(state.lateAvailable ? LATE.map(mk) : []),
      mk('run_code'),
    ];
    return all.filter(t => t.name === 'run_code' || state.restrictions.every(mask => !mask || mask.has(t.name)));
  };
  const visibleAll = (state) => [...inherited(state), ...state.own.values()];
  const ctx = {
    tools: {
      getAll: (scope) => {
        if (scope === undefined) return [...GLOBAL.map(mk), mk('run_code')];
        return [mk('run_code')];
      },
      registrations: {
        getAll: (scope) => {
          if (scope === undefined) return GLOBAL.map(mk);
          const state = agents.get(scope);
          return state ? visibleAll(state) : [];
        },
      },
    },
    systemPrompt: { getSectionOrder: () => 5000, section: () => () => {} },
    on: (name, cb) => { if (!handlers.has(name)) handlers.set(name, []); handlers.get(name).push(cb); return () => {}; },
    effect: fn => { const dispose = fn(); if (typeof dispose === 'function') order += 1; return dispose; },
  };
  function event(payload) { emit('session/event', { header: { id: 'sess-1' } }, payload); }
  function create(options = {}) {
    apply(ctx, {
      gatedTools: { document_render: 'office', document_convert: 'office', document_recalculate: 'office' },
      activationSkillByTool: { document_render: 'office', document_convert: 'office', document_recalculate: 'office' },
      requiredToolsBySkill: { office: ['document_render', 'document_convert', 'document_recalculate'] },
      ...options,
    });
    const state = { own: new Map(), restrictions: [], baseAvailable: false, newPermanentAvailable: false, lateAvailable: false };
    const agent = { session: { id: 'sess-1', header: { id: 'sess-1', agentPreset: 'ptc' } } };
    agent.ctx = {
      effect: fn => fn(),
      tools: {
        register: def => { state.own.set(def.name, def); return () => state.own.delete(def.name); },
        restrict: ({ allow }) => {
          const known = new Set([
            ...GLOBAL,
            ...(state.baseAvailable ? LEGACY_BASE : []),
            ...(state.newPermanentAvailable ? NEW_PERMANENT : []),
            ...(state.lateAvailable ? LATE : []),
          ]);
          const unknown = allow.filter(n => !known.has(n));
          if (unknown.length) throw new Error('unknown inherited tools: ' + unknown.join(','));
          const mask = new Set(allow);
          state.restrictions.push(mask);
          return () => { const i = state.restrictions.indexOf(mask); if (i >= 0) state.restrictions.splice(i, 1); };
        },
      },
    };
    agents.set(agent, state);
    emit('agent/created', { agent });
    return { agent, state };
  }
  function attachBase(agent) {
    const state = agents.get(agent);
    state.baseAvailable = true;
    state.newPermanentAvailable = true;
  }
  function attachLegacyBase(agent) { agents.get(agent).baseAvailable = true; }
  function attachNewPermanent(agent) { agents.get(agent).newPermanentAvailable = true; }
  function attachLate(agent) { agents.get(agent).lateAvailable = true; }
  const call = async (agent, name, args = {}) => {
    const state = agents.get(agent);
    const def = state.own.get(name);
    assert.ok(def, 'own tool exists: ' + name);
    return def.execute(args, { agent, signal: new AbortController().signal });
  };
  return { ctx, create, attachBase, attachLegacyBase, attachNewPermanent, attachLate, event, call, visibleAll: agent => visibleAll(agents.get(agent)), stateOf: a => agents.get(a) };
}

test('rc2 contract: deferred base registration installs permanent-only restriction at step start', async () => {
  const f = rc2Fixture();
  const { agent, state } = f.create();
  assert.equal(state.restrictions.length, 0, 'no restriction before inherited base tools exist');
  f.attachBase(agent);
  f.event({ type: 'step/start', data: { turn: 1, step: 1 } });
  assert.equal(state.restrictions.length, 1);
  assert.deepEqual([...state.restrictions[0]].sort(), [...BASE].sort());
  const visible = f.visibleAll(agent).map(t => t.name);
  for (const name of BASE) assert.ok(visible.includes(name), 'permanent visible: ' + name);
  for (const name of OWN) assert.ok(visible.includes(name), 'own control visible: ' + name);
  for (const name of GLOBAL) assert.equal(visible.includes(name), false, 'unloaded hidden: ' + name);
  const inv = await f.call(agent, 'tool_inventory');
  assert.deepEqual(inv.permanent, [...BASE].sort());
  assert.equal(inv.selected.length, 0);
  assert.equal(inv.memoryRead, 'available');
  assert.equal(inv.availableCount, GLOBAL.length);
});

test('rc2 contract: tool_load exposes only permanent plus loaded; unload shrinks SDK again', async () => {
  const f = rc2Fixture();
  const { agent, state } = f.create();
  f.attachBase(agent);
  f.event({ type: 'turn/start', data: { turn: 1 } });
  const loaded = await f.call(agent, 'tool_load', { names: ['tool_alpha', 'tool_beta'] });
  assert.deepEqual(loaded.loaded.sort(), ['tool_alpha', 'tool_beta']);
  let visible = f.visibleAll(agent).map(t => t.name);
  assert.ok(visible.includes('tool_alpha') && visible.includes('tool_beta'));
  for (const name of BASE) assert.ok(visible.includes(name), 'permanent stays visible after load: ' + name);
  assert.equal(visible.includes('tool_gamma'), false);
  assert.equal(state.restrictions.length, 1, 'old restriction released before replacement');
  const unloaded = await f.call(agent, 'tool_unload', { names: ['tool_alpha'] });
  assert.deepEqual(unloaded.unloaded.map(x => x.name), ['tool_alpha']);
  visible = f.visibleAll(agent).map(t => t.name);
  assert.equal(visible.includes('tool_alpha'), false);
  assert.ok(visible.includes('tool_beta'));
  for (const name of BASE) assert.ok(visible.includes(name), 'permanent stays visible after unload: ' + name);
  assert.equal(state.restrictions.length, 1);
});

test('rc2 contract: restricted refresh keeps the unloaded catalog searchable', async () => {
  const f = rc2Fixture();
  const { agent } = f.create();
  f.attachBase(agent);
  f.event({ type: 'step/start', data: { turn: 1, step: 1 } });
  await f.call(agent, 'tool_load', { names: ['tool_alpha'] });
  f.event({ type: 'step/start', data: { turn: 1, step: 2 } });
  const found = await f.call(agent, 'tool_search', { query: 'tool_beta' });
  assert.ok(found.tools.some(t => t.name === 'tool_beta'), 'unloaded global remains searchable');
  assert.equal(found.tools.some(t => t.name === 'tool_alpha'), false, 'loaded tool is not offered');
  const inv = await f.call(agent, 'tool_inventory');
  assert.equal(inv.availableCount, GLOBAL.length - 1, 'all unloaded variable tools remain in catalog');
  assert.deepEqual(inv.selected, ['tool_alpha']);
});

test('rc2 contract: office skill unlocks current document_* tools and they stay unlocked after refresh', async () => {
  const f = rc2Fixture();
  const { agent, state } = f.create();
  f.attachBase(agent);
  f.event({ type: 'step/start', data: { turn: 1, step: 1 } });
  const refused = await f.call(agent, 'tool_load', { names: ['document_convert'] });
  assert.equal(refused.refused[0].reason, 'gated');
  assert.equal(refused.refused[0].activationSkill, 'office');
  f.event({ type: 'tool/ptc-dispatch', data: { name: 'skill', arguments: { name: 'office' }, isError: false, turn: 1, step: 1 } });
  const visible = f.visibleAll(agent).map(t => t.name);
  for (const name of ['document_render', 'document_convert', 'document_recalculate']) assert.ok(visible.includes(name), 'office tool visible: ' + name);
  f.event({ type: 'step/start', data: { turn: 1, step: 2 } });
  const inv = await f.call(agent, 'tool_inventory');
  assert.deepEqual(inv.gated, []);
  assert.ok(inv.selected.includes('document_convert'));
  const again = await f.call(agent, 'tool_search', { query: 'tool_alpha' });
  assert.ok(again.tools.some(t => t.name === 'tool_alpha'), 'other unloaded tools remain searchable');
  assert.equal(state.restrictions.length, 1);
});

test('rc2 contract: inherited base tools registered after the first restriction are discovered and loadable', async () => {
  const f = rc2Fixture();
  const { agent, state } = f.create();
  f.attachBase(agent);
  f.event({ type: 'step/start', data: { turn: 1, step: 1 } });
  assert.equal(state.restrictions.length, 1);
  assert.equal(state.restrictions[0].has('glob'), false);
  f.attachLate(agent);
  f.event({ type: 'step/start', data: { turn: 1, step: 2 } });
  const invBefore = await f.call(agent, 'tool_inventory');
  assert.equal(invBefore.availableCount, GLOBAL.length + LATE.length, 'late base tools enter the visible catalog');
  const found = await f.call(agent, 'tool_search', { query: 'glob' });
  assert.ok(found.tools.some(t => t.name === 'glob'), 'late base tool is discoverable');
  assert.equal(f.visibleAll(agent).some(t => t.name === 'glob'), false, 'still hidden until loaded');
  const loaded = await f.call(agent, 'tool_load', { names: ['glob'] });
  assert.deepEqual(loaded.loaded, ['glob']);
  const visible = f.visibleAll(agent).map(t => t.name);
  assert.ok(visible.includes('glob'), 'loaded late base tool is now visible');
  assert.equal(visible.includes('grep'), false, 'other late base tools stay hidden');
  for (const name of BASE) assert.ok(visible.includes(name), 'permanent tools survive catalog refresh');
  assert.equal(state.restrictions.length, 1, 'mask replacement leaves exactly one active restriction');
});

test('rc2 contract: timeline_* and job_output are permanent and never consume load slots', async () => {
  const f = rc2Fixture();
  const { agent } = f.create();
  f.attachBase(agent);
  f.event({ type: 'step/start', data: { turn: 1, step: 1 } });
  let inv = await f.call(agent, 'tool_inventory');
  assert.deepEqual(inv.permanent, [...BASE].sort());
  for (const name of NEW_PERMANENT) assert.ok(inv.permanent.includes(name), 'permanent includes ' + name);
  assert.equal(inv.selected.length, 0);
  assert.equal(inv.headroom, 16);
  assert.equal(inv.availableCount, GLOBAL.length);
  let visible = f.visibleAll(agent).map(t => t.name);
  for (const name of NEW_PERMANENT) assert.ok(visible.includes(name), 'visible without load: ' + name);
  for (const name of BASE) assert.ok(visible.includes(name), 'visible legacy permanent: ' + name);
  for (const name of GLOBAL) assert.equal(visible.includes(name), false, 'variable tool hidden: ' + name);
  const loaded = await f.call(agent, 'tool_load', { names: ['tool_alpha', 'tool_beta'] });
  assert.deepEqual(loaded.loaded.sort(), ['tool_alpha', 'tool_beta']);
  inv = await f.call(agent, 'tool_inventory');
  assert.equal(inv.selected.length, 2);
  assert.equal(inv.headroom, 14, 'permanent tools do not count against capacity');
  assert.deepEqual(inv.permanent, [...BASE].sort());
  visible = f.visibleAll(agent).map(t => t.name);
  for (const name of NEW_PERMANENT) assert.ok(visible.includes(name), 'visible after load: ' + name);
  const again = await f.call(agent, 'tool_load', { names: ['timeline_tree', 'job_output'] });
  assert.deepEqual(again.alreadyLoaded.sort(), ['job_output', 'timeline_tree']);
  assert.deepEqual(again.loaded, []);
  const unloaded = await f.call(agent, 'tool_unload', { names: ['timeline_tree', 'timeline_pull', 'job_output'] });
  assert.deepEqual(unloaded.unloaded, []);
  assert.deepEqual(unloaded.selected.sort(), ['tool_alpha', 'tool_beta']);
  assert.deepEqual(unloaded.permanent, [...BASE].sort());
  inv = await f.call(agent, 'tool_inventory');
  assert.equal(inv.selected.length, 2);
  assert.equal(inv.headroom, 14);
  visible = f.visibleAll(agent).map(t => t.name);
  for (const name of NEW_PERMANENT) assert.ok(visible.includes(name), 'permanent survives unload attempt: ' + name);
  const searched = await f.call(agent, 'tool_search', { query: 'job_output' });
  assert.equal(searched.matched, 0);
  assert.equal(searched.skippedLoaded, 1, 'permanent tool is not offered as an unloaded match');
  const searchedTimeline = await f.call(agent, 'tool_search', { query: 'timeline_tree' });
  assert.equal(searchedTimeline.matched, 0);
  assert.ok(searchedTimeline.skippedLoaded >= 1, 'permanent timeline tools are not offered as unloaded matches');
  assert.deepEqual(searchedTimeline.tools, []);
});

test('rc2 contract: late-registered timeline and job_output tools become permanent without load', async () => {
  const f = rc2Fixture();
  const { agent, state } = f.create();
  f.attachLegacyBase(agent);
  f.event({ type: 'step/start', data: { turn: 1, step: 1 } });
  let inv = await f.call(agent, 'tool_inventory');
  assert.deepEqual(inv.permanent, [...LEGACY_BASE].sort());
  assert.equal(inv.availableCount, GLOBAL.length);
  let visible = f.visibleAll(agent).map(t => t.name);
  for (const name of NEW_PERMANENT) assert.equal(visible.includes(name), false, 'not registered yet: ' + name);
  f.attachNewPermanent(agent);
  f.event({ type: 'step/start', data: { turn: 1, step: 2 } });
  inv = await f.call(agent, 'tool_inventory');
  assert.deepEqual(inv.permanent, [...BASE].sort());
  assert.equal(inv.selected.length, 0);
  assert.equal(inv.headroom, 16);
  assert.equal(inv.availableCount, GLOBAL.length);
  visible = f.visibleAll(agent).map(t => t.name);
  for (const name of NEW_PERMANENT) assert.ok(visible.includes(name), 'late permanent visible without load: ' + name);
  for (const name of GLOBAL) assert.equal(visible.includes(name), false, 'variable tool remains hidden: ' + name);
  assert.equal(state.restrictions.length, 1, 'mask replacement leaves exactly one active restriction');
  assert.deepEqual([...state.restrictions[0]].sort(), [...BASE].sort());
});
