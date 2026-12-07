import { createHash, timingSafeEqual } from 'node:crypto'
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js'
import { WebStandardStreamableHTTPServerTransport } from '@modelcontextprotocol/sdk/server/webStandardStreamableHttp.js'
import { isError, sendWebResponse, toWebRequest, type H3Event } from 'h3'
import { z } from 'zod'
import { instagramDesigns } from '../../utils/instagram-designs'
import { getPublicSiteOrigin } from '../../utils/site-url'
import { prepareSchedulerArtwork, readPreparedArtwork } from '../utils/scheduler-mcp-artwork'
import { checkSchedulerPlayer, suggestSchedulerPlayer } from '../utils/scheduler-mcp-picks'
import { getSchedulerSubmissionStatuses, submitSchedulerPost } from '../utils/scheduler-submission'

const caption = z.string().max(10_000).refine(value => Boolean(value.trim()), 'A caption is required.')
const playerCode = z.number().int().positive().describe('Official FPL player code.')
const [firstDesign, ...otherDesigns] = instagramDesigns
const artworkDesign = z.enum([firstDesign.id, ...otherDesigns.map(design => design.id)])

function createSchedulerMcp(event: H3Event, secret: string) {
  const server = new McpServer({ name: 'sportsync-scheduler', version: '2.0.0' })

  server.registerTool('suggest_scheduler_player', {
    description: 'Call this first when starting a new FPL post without a named player. Suggests one eligible player who is not queued or marked as published this gameweek on either Instagram or X. Returns an official FPL player code for prepare_scheduler_artwork, or no player if there is no eligible match. Does not render or schedule a post.',
    annotations: { readOnlyHint: true, openWorldHint: true },
    inputSchema: z.object({}).strict(),
  }, async () => {
    try {
      return toolResult(await suggestSchedulerPlayer(event))
    } catch (error) {
      return toolError(error, 'Sportsync could not verify player eligibility. Try again before choosing a player.')
    }
  })

  server.registerTool('check_scheduler_player', {
    description: 'Check a specific player before rendering artwork or writing captions. Reports whether the player is queued or was published this gameweek on Instagram and X, and whether they are eligible for a new post. Read-only.',
    annotations: { readOnlyHint: true, openWorldHint: true },
    inputSchema: z.object({ playerCode }).strict(),
  }, async ({ playerCode }) => {
    try {
      return toolResult(await checkSchedulerPlayer(event, playerCode))
    } catch (error) {
      return toolError(error, 'Sportsync could not verify player eligibility. Try again before preparing the post.')
    }
  })

  server.registerTool('prepare_scheduler_artwork', {
    description: 'Render a player spotlight or two-player comparison with a built-in InstaScheduler A–J design. For a named player, call check_scheduler_player before rendering. If no player was named, call suggest_scheduler_player first. Uploads a PNG preview without scheduling anything. Show the preview to the user before scheduling with its artworkToken.',
    annotations: { readOnlyHint: false, destructiveHint: false, openWorldHint: true },
    inputSchema: z.object({
      playerCodes: z.array(playerCode).min(1).max(2).describe('One or two official FPL player codes, in display order.'),
      design: artworkDesign.optional().describe('InstaScheduler design ID. Omit to prefer designs unused in recent Instagram history.'),
    }).strict(),
  }, async ({ playerCodes, design }) => {
    try {
      return toolResult(await prepareSchedulerArtwork(event, secret, playerCodes, design))
    } catch (error) {
      return toolError(error, 'Sportsync could not prepare the selected InstaScheduler artwork. Try again before scheduling.')
    }
  })

  server.registerTool('schedule_buffer_post', {
    description: 'Queue prepared Instagram and X posts for the next available Buffer slot on each channel. Call only for an approved post. Check each returned postId and channelId with get_buffer_post_status until Buffer confirms it.',
    annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: true, openWorldHint: true },
    inputSchema: z.object({
      caption: caption.describe('Final Instagram caption.'),
      xCaption: caption.describe('Final X caption.'),
      artworkToken: z.string().min(1).max(8192).describe('Token returned by prepare_scheduler_artwork for the approved preview.'),
      requestId: z.string().uuid().describe('Generate one UUID per approved post. Reuse it if the same request has to be sent again.'),
      allowRepeat: z.boolean().optional().describe('Set true only when the user approved posting a player who is already queued or was posted this gameweek.'),
    }).strict(),
  }, async ({ artworkToken, ...post }) => {
    try {
      const { imageUrl, draft } = readPreparedArtwork(artworkToken, secret)
      return toolResult(await submitSchedulerPost({ ...post, image_url: imageUrl, draft }))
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

  const server = createSchedulerMcp(event, expected)
  const transport = new WebStandardStreamableHTTPServerTransport({ enableJsonResponse: true })
  try {
    await server.connect(transport)
    await sendWebResponse(event, await transport.handleRequest(toWebRequest(event)))
  } finally {
    await server.close()
  }
})
