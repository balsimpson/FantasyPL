import { createHash, timingSafeEqual } from 'node:crypto'
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js'
import { WebStandardStreamableHTTPServerTransport } from '@modelcontextprotocol/sdk/server/webStandardStreamableHttp.js'
import { isError, sendWebResponse, toWebRequest } from 'h3'
import { z } from 'zod'
import { getPublicSiteOrigin } from '../../utils/site-url'
import { getSchedulerSubmissionStatuses, submitSchedulerPost } from '../utils/scheduler-submission'

const caption = z.string().max(10_000).refine(value => Boolean(value.trim()), 'A caption is required.')
const draft = z.object({
  players: z.array(z.object({
    code: z.number().int().positive().describe('Official FPL player code.'),
    fullName: z.string().min(1).max(120).optional(),
    name: z.string().min(1).max(120).optional(),
  }).passthrough()).min(1).max(5),
  template: z.enum(['spotlight', 'comparison', 'shortlist', 'fixtures', 'transfers']),
  design: z.string().min(1).max(40),
  gameweek: z.number().int().min(1).max(100).nullish(),
  season: z.string().regex(/^\d{4}\/\d{2}$/).nullish(),
}).passthrough()

function createSchedulerMcp() {
  const server = new McpServer({ name: 'sportsync-scheduler', version: '1.0.0' })

  server.registerTool('schedule_buffer_post', {
    description: 'Queue prepared Instagram and X posts for the next available Buffer slot on each channel. Call only for an approved post. Check each returned postId and channelId with get_buffer_post_status until Buffer confirms it.',
    annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: true, openWorldHint: true },
    inputSchema: z.object({
      caption: caption.describe('Final Instagram caption.'),
      xCaption: caption.describe('Final X caption.'),
      imageUrl: z.string().url().max(4096).describe('Public HTTPS URL of the prepared artwork.'),
      requestId: z.string().uuid().describe('Generate one UUID per approved post. Reuse it if the same request has to be sent again.'),
      draft: draft.optional().describe('Optional Insta Scheduler draft. Include it for player history and repeat checks. Each player needs a fullName or name.'),
      allowRepeat: z.boolean().optional().describe('Set true only when the user approved posting a player who is already queued or was posted this gameweek.'),
    }).strict(),
  }, async ({ imageUrl, ...post }) => {
    try {
      return toolResult(await submitSchedulerPost({ ...post, image_url: imageUrl }))
    } catch (error) {
      return toolError(error, 'Sportsync could not confirm the request. Check scheduler History before trying again and reuse the same request ID.')
    }
  })

  server.registerTool('get_buffer_post_status', {
    description: 'Read the Convex status of an Instagram or X submission. A submitting status is still pending. If the result is unknown, check Buffer before retrying.',
    annotations: { readOnlyHint: true, openWorldHint: false },
    inputSchema: z.object({
      channelId: z.string().min(1).max(120).describe('Channel ID returned by schedule_buffer_post.'),
      postId: z.string().min(1).max(100).describe('Post ID returned by schedule_buffer_post.'),
    }).strict(),
  }, async ({ channelId, postId }) => {
    try {
      const [post] = await getSchedulerSubmissionStatuses(channelId, [postId])
      if (!post) return toolError(undefined, 'That post was not found for the supplied channel.')
      return toolResult(post)
    } catch (error) {
      return toolError(error, 'Sportsync could not read the post status. Try checking it again.')
    }
  })

  return server
}

function toolResult(result: Record<string, unknown>) {
  return { content: [{ type: 'text' as const, text: JSON.stringify(result) }], structuredContent: result }
}

function toolError(error: unknown, fallback: string) {
  const data = isError(error) ? error.data : null
  const detail = data && typeof data === 'object' && 'message' in data ? data.message : null
  const message = typeof detail === 'string' ? detail : isError(error) ? error.statusMessage : null
  return { isError: true, content: [{ type: 'text' as const, text: message || fallback }] }
}

function tokenDigest(token: string) {
  return createHash('sha256').update(token).digest()
}

export default defineEventHandler(async event => {
  setHeader(event, 'Cache-Control', 'private, no-store')
  setHeader(event, 'X-Robots-Tag', 'noindex, nofollow')
  const config = useRuntimeConfig(event)
  const origin = getHeader(event, 'origin')
  if (origin !== undefined && origin !== getPublicSiteOrigin(config.public.SITE_URL)) {
    throw createError({ statusCode: 403, statusMessage: 'Origin is not allowed.' })
  }

  const expected = config.schedulerMcpToken
  if (typeof expected !== 'string' || !expected) throw createError({ statusCode: 404, statusMessage: 'MCP is not configured.' })
  const token = /^Bearer +([^\s]+)$/i.exec(getHeader(event, 'authorization') || '')?.[1]
  if (!token || !timingSafeEqual(tokenDigest(token), tokenDigest(expected))) {
    setHeader(event, 'WWW-Authenticate', 'Bearer realm="Sportsync Scheduler"')
    throw createError({ statusCode: 401, statusMessage: 'A valid scheduler MCP token is required.' })
  }
  if (event.method !== 'POST') {
    setHeader(event, 'Allow', 'POST')
    throw createError({ statusCode: 405, statusMessage: 'This MCP endpoint accepts POST requests.' })
  }

  const server = createSchedulerMcp()
  const transport = new WebStandardStreamableHTTPServerTransport({ enableJsonResponse: true })
  try {
    await server.connect(transport)
    await sendWebResponse(event, await transport.handleRequest(toWebRequest(event)))
  } finally {
    await server.close()
  }
})
