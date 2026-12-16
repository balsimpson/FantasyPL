import { createHash, timingSafeEqual } from 'node:crypto'
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js'
import { WebStandardStreamableHTTPServerTransport } from '@modelcontextprotocol/sdk/server/webStandardStreamableHttp.js'
import { isError, sendWebResponse, toWebRequest } from 'h3'
import { z } from 'zod'
import { articleDatabase, articleResponse, articleStorageError } from '../../utils/articles'
import { articleSlug, validateArticleDraft } from '../../../shared/articles'
import { getPublicSiteOrigin } from '../../../utils/site-url'

const id = z.string().uuid()
const version = z.number().int().min(1).max(Number.MAX_SAFE_INTEGER)
const draftInput = z.object({
  title: z.string().trim().min(1).max(200),
  slug: z.string().max(160).optional(),
  excerpt: z.string().max(600),
  template: z.enum(['transfers', 'fixtures', 'budget', 'comparison', 'guide', 'evergreen']),
  season: z.string().max(7).default(''),
  gameweek: z.number().int().min(1).max(38).nullable().default(null),
  sources: z.array(z.object({ title: z.string().max(200), url: z.string().max(2000) }).strict()).max(20).default([]),
  body: z.object({ type: z.literal('doc'), content: z.array(z.record(z.unknown())).max(8000) }).strict()
    .describe('SportSync rich-text document. Each paragraph is {type:"paragraph",content:[{type:"text",text:"Paragraph"}]}. Heading nodes require attrs.level 2 or 3. Do not pass raw HTML.'),
}).strict()
type DraftInput = z.infer<typeof draftInput>

function result(value: Record<string, unknown>) {
  return { content: [{ type: 'text' as const, text: JSON.stringify(value) }], structuredContent: value }
}

async function respond(work: () => Promise<Record<string, unknown>>) {
  try { return result(await work()) }
  catch (error) {
    const status = isError(error) ? error : articleStorageError(error)
    const data = isError(status) ? status : null
    const code = data?.statusCode ?? 503
    return { ...result({ code, message: code < 500 ? data?.statusMessage || 'Invalid article request.' : 'SportSync article storage is unavailable.' }), isError: true }
  }
}

async function saveArticle(articleId: string, requestId: string, expectedVersion: number, input: DraftInput) {
  let draft
  try { draft = validateArticleDraft({ ...input, slug: input.slug ?? articleSlug(input.title) }) }
  catch (error) { throw createError({ statusCode: 400, statusMessage: error instanceof Error ? error.message : 'Invalid draft.' }) }
  const { body, ...metadata } = draft
  const { client, secret, api } = articleDatabase()
  const saved = articleResponse(await client.mutation(api.articles.save, {
    secret, articleId, requestId, expectedVersion, savedBy: 'sportsync-articles-mcp', draft: { ...metadata, bodyJson: JSON.stringify(body) },
  }))
  return { ...saved, hasUnpublishedChanges: saved.version !== saved.publishedVersion }
}

function createArticleMcp(origin: string) {
  const server = new McpServer({ name: 'sportsync-articles', version: '1.0.0' })

  server.registerTool('list_articles', {
    description: 'List SportSync drafts and published articles. Pass the returned continuation cursor to see more.',
    annotations: { readOnlyHint: true, openWorldHint: false },
    inputSchema: z.object({ cursor: z.string().max(4000).optional() }).strict(),
  }, ({ cursor }) => respond(async () => {
    const { client, secret, api } = articleDatabase()
    return await client.query(api.articles.list, { secret, paginationOpts: { numItems: 30, cursor: cursor ?? null } })
  }))

  server.registerTool('read_article', {
    description: 'Get an article’s current editable text and version. Read this before editing or asking for approval to publish.',
    annotations: { readOnlyHint: true, openWorldHint: false },
    inputSchema: z.object({ articleId: id }).strict(),
  }, ({ articleId }) => respond(async () => {
    const { client, secret, api } = articleDatabase()
    const record = await client.query(api.articles.get, { secret, articleId })
    if (!record) throw createError({ statusCode: 404, statusMessage: 'Article not found.' })
    const saved = articleResponse(record)
    return { ...saved, hasUnpublishedChanges: saved.version !== saved.publishedVersion }
  }))

  server.registerTool('create_draft', {
    description: 'Save a new private draft, never publish it. Supply a fresh article UUID and save request UUID. Reuse both on a retry.',
    annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: true, openWorldHint: false },
    inputSchema: z.object({ articleId: id, requestId: id, draft: draftInput }).strict(),
  }, ({ articleId, requestId, draft }) => respond(() => saveArticle(articleId, requestId, 0, draft)))

  server.registerTool('update_article', {
    description: 'Save changes to an existing article draft. The live version is unchanged. Pass the version from read_article and a fresh request UUID; reuse the request UUID on a retry.',
    annotations: { readOnlyHint: false, destructiveHint: true, idempotentHint: true, openWorldHint: false },
    inputSchema: z.object({ articleId: id, requestId: id, expectedVersion: version, draft: draftInput }).strict(),
  }, ({ articleId, requestId, expectedVersion, draft }) => respond(() => saveArticle(articleId, requestId, expectedVersion, draft)))

  server.registerTool('publish_article', {
    description: 'Make one saved article version public. Show the exact draft and get explicit owner approval before setting confirmPublish to true. Never publish a different version on conflict. No social post is scheduled.',
    annotations: { readOnlyHint: false, destructiveHint: true, idempotentHint: true, openWorldHint: true },
    inputSchema: z.object({ articleId: id, expectedVersion: version, confirmPublish: z.literal(true) }).strict(),
  }, ({ articleId, expectedVersion, confirmPublish }) => respond(async () => {
    if (confirmPublish !== true) throw createError({ statusCode: 400, statusMessage: 'Publishing must be explicitly confirmed.' })
    const { client, secret, api } = articleDatabase()
    const article = await client.mutation(api.articles.publish, { secret, articleId, expectedVersion, publishedBy: 'SportSync' })
    return { slug: article.publishedSlug, url: new URL('/blog/' + article.publishedSlug, origin).href, publishedAt: article.publishedAt, publishedVersion: article.publishedVersion }
  }))

  return server
}

function tokenDigest(token: string) {
  return createHash('sha256').update(token).digest()
}

export default defineEventHandler(async event => {
  setHeader(event, 'Cache-Control', 'private, no-store')
  setHeader(event, 'X-Robots-Tag', 'noindex, nofollow')
  const config = useRuntimeConfig(event)
  const expected = config.articlesMcpToken
  if (typeof expected !== 'string' || !expected || expected === config.schedulerMcpToken) {
    throw createError({ statusCode: 404, statusMessage: 'Article MCP is not configured.' })
  }
  const origin = getPublicSiteOrigin(config.public.SITE_URL)
  const requestOrigin = getHeader(event, 'origin')
  if (requestOrigin !== undefined && requestOrigin !== origin) throw createError({ statusCode: 403, statusMessage: 'Origin is not allowed.' })
  const token = /^Bearer +([^\s]+)$/i.exec(getHeader(event, 'authorization') || '')?.[1]
  if (!token || !timingSafeEqual(tokenDigest(token), tokenDigest(expected))) {
    setHeader(event, 'WWW-Authenticate', 'Bearer realm="SportSync Articles"')
    throw createError({ statusCode: 401, statusMessage: 'A valid articles MCP token is required.' })
  }
  if (event.method !== 'POST') {
    setHeader(event, 'Allow', 'POST')
    throw createError({ statusCode: 405, statusMessage: 'This MCP endpoint accepts POST requests.' })
  }

  const server = createArticleMcp(origin)
  const transport = new WebStandardStreamableHTTPServerTransport({ enableJsonResponse: true })
  try {
    await server.connect(transport)
    await sendWebResponse(event, await transport.handleRequest(toWebRequest(event)))
  } finally { await server.close() }
})
