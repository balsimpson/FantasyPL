const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const ts = require('typescript');

// Exercise the recommendation snapshot fallback without Nuxt or upstream calls.
// Transpiled modules call Nuxt auto-imports, so provide minimal globals and stub
// the neighbouring server modules.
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

const globals = { defineCachedFunction: (fn) => fn, createError: (input) => Object.assign(new Error(input.statusMessage), input) };
const HOUR = 60 * 60 * 1000;

function fakeFixture(overrides = {}) {
  return { id: 1, web_name: 'Player One', team: 1, element_type: 3, now_cost: 60, status: 'a', ep_next: '4', ...overrides };
}

// --- homepage-trades module (owns readFreshHomepageSnapshot / readStoredHomepageTrades) ---
function loadTrades(bootstrap, fetchFpl = async () => []) {
  return load('server/utils/homepage-trades.ts', {
    './homepage-data': { getHomepageBootstrap: bootstrap },
    '../../shared/homepage-trade-form': { fetchHomepageTradeForm: async () => ({}) },
    '../../utils/fpl-fetch': { fetchFplJson: fetchFpl },
  }, globals);
}

const tradeIdea = { id: '1-2', outgoing: { id: 1 }, incoming: { id: 2 }, score: 3.4, confidence: 0.8, reason: 'Better', outgoingRecent: {}, incomingRecent: {} };
function tradeRecord(overrides = {}) {
  return { snapshotJson: JSON.stringify({ version: 2, gameweeks: [16, 17, 18, 19, 20], ideas: [tradeIdea], recentForm: { 1: {} }, completedGameweeks: [15] }), generatedAt: 1_700_000_000_000, gameweek: 16, sourceFetchedAt: Date.now() - HOUR, ...overrides };
}

const buyIdea = { id: 109, code: 489639, player: { id: 109, code: 489639 }, recent: {}, label: 'Good value', reason: 'Averaging 6.7 points a game.', caution: null, evidenceScore: 3.1, score: 3.16 };
function buyRecord(overrides = {}) {
  return { snapshotJson: JSON.stringify({ version: 1, gameweeks: [16, 17, 18], ideas: [buyIdea], recentForm: { 109: {} }, completedGameweeks: [15] }), generatedAt: 1_700_000_000_000, gameweek: 16, sourceFetchedAt: Date.now() - HOUR, ...overrides };
}

test('readFreshHomepageSnapshot rejects missing, future, stale and malformed records', () => {
  const { readFreshHomepageSnapshot } = loadTrades(async () => { throw new Error('offline'); });
  assert.equal(readFreshHomepageSnapshot(null), null);
  assert.equal(readFreshHomepageSnapshot({ snapshotJson: '{}', generatedAt: 0, sourceFetchedAt: Date.now() + HOUR }), null);
  assert.equal(readFreshHomepageSnapshot({ snapshotJson: '{}', generatedAt: 0, sourceFetchedAt: Date.now() - 37 * HOUR }), null);
  assert.equal(readFreshHomepageSnapshot({ snapshotJson: 'not json', generatedAt: 0, sourceFetchedAt: Date.now() - HOUR }), null);
  assert.equal(readFreshHomepageSnapshot({ snapshotJson: '[1,2]', generatedAt: 0, sourceFetchedAt: Date.now() - HOUR }), null);
  const fresh = readFreshHomepageSnapshot({ snapshotJson: '{"version":2}', generatedAt: 5, sourceFetchedAt: Date.now() - HOUR });
  assert.deepEqual(fresh, { saved: { version: 2 }, generatedAt: 5, sourceFetchedAt: fresh.sourceFetchedAt });
});

test('readStoredHomepageTrades validates version, gameweeks and ideas', () => {
  const module = loadTrades(async () => { throw new Error('offline'); });
  const stored = module.readFreshHomepageSnapshot(tradeRecord());
  assert.ok(module.readStoredHomepageTrades(stored));
  assert.equal(module.readStoredHomepageTrades(null), null);
  const wrongVersion = module.readFreshHomepageSnapshot({ ...tradeRecord(), snapshotJson: JSON.stringify({ version: 1, gameweeks: [16], ideas: [tradeIdea], recentForm: {} }) });
  assert.equal(module.readStoredHomepageTrades(wrongVersion), null);
  const noGameweeks = module.readFreshHomepageSnapshot({ ...tradeRecord(), snapshotJson: JSON.stringify({ version: 2, gameweeks: [], ideas: [], recentForm: {} }) });
  assert.equal(module.readStoredHomepageTrades(noGameweeks), null);
  const badIdea = module.readFreshHomepageSnapshot({ ...tradeRecord(), snapshotJson: JSON.stringify({ version: 2, gameweeks: [16], ideas: [{ id: 'x' }], recentForm: {} }) });
  assert.equal(module.readStoredHomepageTrades(badIdea), null);
});

test('getCurrentHomepageTrades serves the stored review when the live feed is down', async () => {
  const module = loadTrades(async () => { throw new Error('FPL is down'); });
  const result = await module.getCurrentHomepageTrades(tradeRecord());
  assert.equal(result.snapshot.ideas.length, 1);
  assert.equal(result.snapshot.ideas[0].id, '1-2');
  assert.deepEqual(result.snapshot.gameweeks, [16, 17, 18, 19, 20]);
  assert.equal(result.snapshot.version, 2);
});

test('getCurrentHomepageTrades rethrows when there is no usable snapshot', async () => {
  const module = loadTrades(async () => { throw new Error('FPL is down'); });
  await assert.rejects(() => module.getCurrentHomepageTrades(null), /FPL is down/);
  await assert.rejects(() => module.getCurrentHomepageTrades(tradeRecord({ sourceFetchedAt: Date.now() - 37 * HOUR })), /FPL is down/);
});

test('getCurrentHomepageTrades rebuilds ideas from live evidence when the feed recovers', async () => {
  const bootstrap = async () => ({
    elements: [
      fakeFixture({ id: 1, web_name: 'Seller', selected_by_percent: '20', ep_next: '3', points_per_game: '4' }),
      fakeFixture({ id: 2, web_name: 'Buyer', selected_by_percent: '1', ep_next: '7', points_per_game: '8' }),
    ],
    events: [{ id: 16, is_next: true, finished: false }, { id: 15, finished: true }],
  });
  const module = loadTrades(bootstrap, async () => [
    { id: 1, event: 16, team_h: 1, team_a: 2, team_h_difficulty: 4, team_a_difficulty: 2 },
  ]);
  const result = await module.getCurrentHomepageTrades(null);
  assert.equal(result.snapshot.version, 2);
  assert.ok(Array.isArray(result.snapshot.ideas));
});

// --- homepage-buys module (owns readStoredHomepageBuys) ---
function loadBuys(tradesModule, bootstrap) {
  return load('server/utils/homepage-buys.ts', {
    './homepage-data': { getHomepageBootstrap: bootstrap },
    './homepage-trades': {
      getHomepageRecentForm: async () => ({ recentForm: {}, fetchedAt: Date.now() }),
      getHomepageTradeFixtures: async () => [],
      readFreshHomepageSnapshot: tradesModule.readFreshHomepageSnapshot,
    },
  }, globals);
}

test('readStoredHomepageBuys validates score range and player identity', () => {
  const trades = loadTrades(async () => { throw new Error('offline'); });
  const module = loadBuys(trades, async () => { throw new Error('offline'); });
  assert.ok(module.readStoredHomepageBuys(trades.readFreshHomepageSnapshot(buyRecord())));
  assert.equal(module.readStoredHomepageBuys(null), null);
  const badScore = trades.readFreshHomepageSnapshot({ ...buyRecord(), snapshotJson: JSON.stringify({ version: 1, gameweeks: [16], ideas: [{ ...buyIdea, score: 2.5 }], recentForm: {} }) });
  assert.equal(module.readStoredHomepageBuys(badScore), null);
  const mismatched = trades.readFreshHomepageSnapshot({ ...buyRecord(), snapshotJson: JSON.stringify({ version: 1, gameweeks: [16], ideas: [{ ...buyIdea, player: { id: 200 } }], recentForm: {} }) });
  assert.equal(module.readStoredHomepageBuys(mismatched), null);
});

test('getCurrentHomepageBuys serves the stored review when the live feed is down', async () => {
  const trades = loadTrades(async () => { throw new Error('offline'); });
  const module = loadBuys(trades, async () => { throw new Error('FPL is down'); });
  const result = await module.getCurrentHomepageBuys(buyRecord());
  assert.equal(result.source, 'reviewed');
  assert.equal(result.snapshot.ideas.length, 1);
  assert.equal(result.snapshot.ideas[0].id, 109);
  assert.deepEqual(result.snapshot.gameweeks, [16, 17, 18]);
});

test('getCurrentHomepageBuys rethrows without a usable snapshot so the backend error state is preserved', async () => {
  const trades = loadTrades(async () => { throw new Error('offline'); });
  const module = loadBuys(trades, async () => { throw new Error('FPL is down'); });
  await assert.rejects(() => module.getCurrentHomepageBuys(null), /FPL is down/);
  await assert.rejects(() => module.getCurrentHomepageBuys(buyRecord({ sourceFetchedAt: Date.now() - 37 * HOUR })), /FPL is down/);
});

test('getCurrentHomepageBuys returns an empty rules snapshot when the feed has no next gameweek', async () => {
  const trades = loadTrades(async () => { throw new Error('offline'); });
  const module = loadBuys(trades, async () => ({ elements: [fakeFixture()], events: [{ id: 15, finished: true }] }));
  const result = await module.getCurrentHomepageBuys(null);
  assert.deepEqual(result.snapshot.ideas, []);
  assert.equal(result.source, 'rules');
  assert.equal(result.generatedAt, null);
});
