const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const ts = require('typescript');

const source = fs.readFileSync(path.join(__dirname, '../server/routes/sitemap.xml.ts'), 'utf8');
const code = ts.transpileModule(source, {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
}).outputText;

function setup({ players, articles, configured = true }) {
  const controller = new AbortController();
  const config = {
    public: { SITE_URL: 'https://www.sportsync.in' },
    contentConvexUrl: configured ? 'https://example.convex.cloud' : '',
    contentServiceToken: configured ? 'test' : '',
  };
  let fetchSignal;
  const module = { exports: {} };
  const mocks = {
    '~/composables/usePlayerRoute': { getPlayerRoute: (player) => '/player/' + player.id },
    '~/utils/site-url': { getPublicSiteOrigin: (url) => url },
    '../utils/fpl-bootstrap': { getCachedFplBootstrap: players },
    '../utils/articles': {
      articleDatabase: (options) => ({
        client: { query: () => articles(() => options.fetch('unused')) },
        api: { articles: { listPublished: 'listPublished' } },
      }),
      publishedArticleResponse: (record) => record,
    },
  };
  const headers = {};
  new Function('require', 'exports', 'defineCachedEventHandler', 'useRuntimeConfig',
    'AbortSignal', 'createError', 'setHeader', 'fetch', code)(
    (name) => mocks[name], module.exports, (fn) => fn, () => config,
    { timeout: () => controller.signal }, (error) => Object.assign(new Error(error.statusMessage), error),
    (_event, key, value) => { headers[key] = value; },
    (_input, init) => { fetchSignal = init.signal; },
  );
  return { run: module.exports.default, headers, controller, getFetchSignal: () => fetchSignal };
}

test('starts both sitemap sources in parallel and renders unique canonical entries', async () => {
  let resolvePlayers;
  let startedArticles = false;
  const route = setup({
    players: () => new Promise((resolve) => { resolvePlayers = resolve; }),
    articles: async (fetch) => {
      startedArticles = true;
      fetch();
      return [{ slug: 'gameweek&notes', updatedAt: Date.UTC(2026, 11, 3) }];
    },
  });
  const pending = route.run({});
  assert.ok(startedArticles);
  assert.equal(route.getFetchSignal(), route.controller.signal);
  resolvePlayers({ data: { elements: [{ id: 123 }, { id: 123 }] } });
  const xml = await pending;
  assert.equal(route.headers['content-type'], 'application/xml; charset=utf-8');
  assert.equal(xml.match(/\/player\/123<\/loc>/g).length, 1);
  assert.match(xml, /https:\/\/www\.sportsync\.in\/blog\/gameweek&amp;notes/);
  assert.match(xml, /<lastmod>2026-12-03T00:00:00.000Z<\/lastmod>/);
});

test('returns a temporary error instead of incomplete XML if either source fails', async () => {
  const healthyPlayers = async () => ({ data: { elements: [{ id: 123 }] } });
  const fail = async () => { throw new Error('upstream unavailable'); };
  for (const route of [
    setup({ players: healthyPlayers, articles: fail }),
    setup({ players: fail, articles: async () => [] }),
  ]) {
    await assert.rejects(route.run({}), { statusCode: 503 });
    assert.equal(route.headers['content-type'], undefined);
  }
});

test('bounds the wait even if a shared refresh never settles', async () => {
  const route = setup({ players: () => new Promise(() => {}), articles: async () => [] });
  const pending = route.run({});
  route.controller.abort();
  await assert.rejects(pending, { statusCode: 503 });
});

test('an environment with no article storage still serves player URLs', async () => {
  const route = setup({
    configured: false,
    players: async () => ({ data: { elements: [{ id: 123 }] } }),
    articles: () => assert.fail('unconfigured article service called'),
  });
  assert.match(await route.run({}), /\/player\/123<\/loc>/);
});
