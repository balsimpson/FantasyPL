const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const ts = require('typescript');

// Exercise the actual TypeScript utilities and handler without Nuxt or provider calls.
function load(relative, mocks = {}, globals = {}) {
  const filename = path.resolve(__dirname, '..', relative);
  const code = ts.transpileModule(fs.readFileSync(filename, 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  }).outputText;
  const module = { exports: {} };
  const localRequire = (name) => {
    if (Object.hasOwn(mocks, name)) return mocks[name];
    if (!name.startsWith('.')) return require(name);
    return load(path.relative(path.resolve(__dirname, '..'), path.resolve(path.dirname(filename), `${name}.ts`)), mocks, globals);
  };
  new Function('require', 'module', 'exports', ...Object.keys(globals), code)(localRequire, module, module.exports, ...Object.values(globals));
  return module.exports;
}

test('daily preview rotates designs and comparisons without a query override', async () => {
  let now
  const players = [1, 2, 3].map(code => ({
    id: code, code, team: 1, element_type: 2, status: 'a', minutes: 900,
    first_name: 'Test', second_name: String(code), web_name: String(code),
    form: '6', now_cost: 42, total_points: 61, points_per_game: '5',
    selected_by_percent: '2', transfers_in_event: 100, transfers_out_event: 120,
  }))
  const handler = load('server/api/cron/daily-post.get.ts', {
    './fpl-bootstrap': { getCachedFplBootstrap: async () => ({ data: { elements: players, teams: [] } }) },
    './scheduler-history': {
      schedulerApi: { schedulerHistory: { activity: 'activity' } },
      schedulerScope: async id => ({ channel: { id }, client: { query: async () => ({ excludedCodes: [1] }) } }),
    },
    './scheduler-caption': {},
    '../../utils/admin': { requireAdmin: async () => {} },
    '../../utils/scheduler-artwork': { renderDailyArtwork: async draft => draft },
  }, {
    Date: class extends Date { constructor() { super(now) } },
    process: { env: { CRON_SECRET: 'test' } }, getHeader: () => 'Bearer test',
    console: { log() {} }, defineEventHandler: fn => fn, assertMethod() {}, setHeader() {},
    getQuery: event => event, getRequestURL: () => new URL('https://example.invalid'),
  }).default
  const designs = new Set()
  let pairs = 0
  for (let day = 1; day <= 30; day++) {
    now = Date.UTC(2026, 11, day, 11)
    const draft = await handler({ preview: '1' })
    assert.ok(draft.players.every(p => p.code !== 1))
    if (draft.players.length === 2) pairs++
    if (day % 3 === 0) {
      assert.equal(pairs, 1)
      pairs = 0
    }
    designs.add(draft.design)
    if (day % 10 === 0) {
      assert.equal(designs.size, 10)
      designs.clear()
    }
  }
  assert.equal((await handler({ preview: '1', compare: '0' })).players.length, 1)
  assert.equal((await handler({ preview: '1', compare: '1' })).players.length, 2)
})
