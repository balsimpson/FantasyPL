const { test } = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const ts = require('typescript')

const filename = path.resolve(__dirname, '../server/routes/mcp/articles.ts')
const code = ts.transpileModule(fs.readFileSync(filename, 'utf8'), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
}).outputText
const articleId = 'd3d8fc8e-1672-4a8d-b0ba-219176155c7b'
const requestId = '4d93fb33-269a-450d-bd0b-0887ab05cdaa'
const draft = {
  title: 'A SportSync test draft',
  template: 'evergreen',
  excerpt: 'A summary used by the offline protocol test.',
  body: { type: 'doc', content: [{ type: 'paragraph', content: [{ type: 'text', text: 'A paragraph passed to the existing article service.' }] }] },
}

function setup(configOverrides = {}) {
  const writes = []
  const config = { articlesMcpToken: 'articles-test', schedulerMcpToken: 'buffer-test', public: { SITE_URL: 'https://www.sportsync.in' }, ...configOverrides }
  const headers = {}
  let record
  const mocks = {
    h3: {
      ...require('h3'), toWebRequest: event => event.request,
      sendWebResponse: (event, response) => { event.response = response },
    },
    '../../utils/articles': {
      articleDatabase: () => ({
        secret: 'fake-db',
        api: { articles: { list: 'list', get: 'get', save: 'save', publish: 'publish' } },
        client: {
          query: async tool => tool === 'list' ? { page: [], isDone: true, continueCursor: '' } : record,
          mutation: async (tool, args) => {
            if ((record?.version ?? 0) !== args.expectedVersion) throw { data: { code: 'CONFLICT' } }
            writes.push({ tool, args })
            if (tool === 'publish') return { publishedSlug: record.slug, publishedVersion: record.version, publishedAt: 1 }
            record = { ...args.draft, articleId: args.articleId, version: args.expectedVersion + 1, status: 'draft' }
            return record
          },
        },
      }),
      articleResponse: saved => {
        const { bodyJson, ...other } = saved
        return { ...other, body: JSON.parse(bodyJson) }
      },
      articleStorageError: error => require('h3').createError({ statusCode: error?.data?.code === 'CONFLICT' ? 409 : 503, statusMessage: 'Article changed.' }),
    },
    '../../../shared/articles': {
      articleSlug: () => 'a-sportsync-test-draft',
      validateArticleDraft: input => { if (input.slug === 'invalid slug') throw Error('Invalid slug.'); return input },
    },
    '../../../utils/site-url': { getPublicSiteOrigin: value => value },
  }
  const module = { exports: {} }
  new Function('require', 'exports', 'defineEventHandler', 'setHeader', 'getHeader', 'useRuntimeConfig', 'createError', code)(
    name => mocks[name] ?? require(name), module.exports, handler => handler,
    (_event, key, value) => { headers[key] = value },
    (event, key) => event.request.headers.get(key) ?? undefined,
    () => config, require('h3').createError,
  )

  async function jsonrpc(method, params, { token = 'articles-test', origin, httpMethod = 'POST' } = {}) {
    const request = new Request('https://www.sportsync.in/mcp/articles', {
      method: httpMethod,
      headers: { ...(token ? { Authorization: 'Bearer ' + token } : {}), ...(origin ? { Origin: origin } : {}), 'Content-Type': 'application/json', Accept: 'application/json, text/event-stream' },
      ...(httpMethod === 'POST' ? { body: JSON.stringify({ jsonrpc: '2.0', id: 1, method, params }) } : {}),
    })
    const event = { request, method: httpMethod }
    await module.exports.default(event)
    assert.equal(event.response.status, 200)
    return await event.response.json()
  }
  return { headers, writes, jsonrpc, call: (name, args) => jsonrpc('tools/call', { name, arguments: args }) }
}

test('article MCP is disabled without its own token and rejects the scheduler token or a foreign origin', async () => {
  for (const opts of [{ articlesMcpToken: '' }, { articlesMcpToken: 'buffer-test' }]) {
    await assert.rejects(() => setup(opts).jsonrpc('tools/list'), { statusCode: 404 })
  }
  const h = setup()
  await assert.rejects(() => h.jsonrpc('tools/list', {}, { token: 'buffer-test' }), { statusCode: 401 })
  await assert.rejects(() => h.jsonrpc('tools/list', {}, { origin: 'https://example.com' }), { statusCode: 403 })
  await assert.rejects(() => h.jsonrpc('tools/list', {}, { httpMethod: 'GET' }), { statusCode: 405 })
  assert.equal(h.headers['Cache-Control'], 'private, no-store')
  assert.equal(h.writes.length, 0)
})

test('tools/list exposes five editorial actions and no social tools', async () => {
  const h = setup()
  const { result } = await h.jsonrpc('tools/list')
  assert.deepEqual(result.tools.map(t => t.name), ['list_articles', 'read_article', 'create_draft', 'update_article', 'publish_article'])
  assert.ok(result.tools[0].annotations.readOnlyHint)
  assert.equal(h.writes.length, 0)
})

test('create and update save drafts only; publish requires explicit confirmation and an exact version', async () => {
  const h = setup()
  const create = await h.call('create_draft', { articleId, requestId, draft })
  assert.equal(create.result.structuredContent.version, 1)
  assert.equal(create.result.structuredContent.status, 'draft')
  const update = await h.call('update_article', { articleId, requestId: '14225d55-394d-4ec0-a457-fdab272c9413', expectedVersion: 1, draft })
  assert.equal(update.result.structuredContent.version, 2)
  assert.deepEqual(h.writes.map(x => x.tool), ['save', 'save'])
  const rejected = await h.call('publish_article', { articleId, expectedVersion: 2, confirmPublish: false })
  assert.ok(rejected.result?.isError || rejected.error)
  const stale = await h.call('publish_article', { articleId, expectedVersion: 1, confirmPublish: true })
  assert.equal(stale.result.structuredContent.code, 409)
  assert.equal(h.writes.length, 2)
  const publish = await h.call('publish_article', { articleId, expectedVersion: 2, confirmPublish: true })
  assert.equal(publish.result.structuredContent.url, 'https://www.sportsync.in/blog/a-sportsync-test-draft')
  assert.deepEqual(h.writes.map(x => x.tool), ['save', 'save', 'publish'])
})
