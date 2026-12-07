import { createHmac, randomUUID, timingSafeEqual } from 'node:crypto'
import type { H3Event } from 'h3'
import { instagramDesigns, type InstagramDesignId } from '../../utils/instagram-designs'
import { normalizeInstagramPlayer, type InstagramDraft } from '../../utils/instagram-templates'
import { getPublicSiteOrigin } from '../../utils/site-url'
import { getCachedFplBootstrap } from './fpl-bootstrap'
import { schedulerApi, schedulerScope } from './scheduler-history'

const artworkPath = '/admin/scheduler-artwork'
const artworkSize = 1080
const activeStatuses = new Set(['submitting', 'scheduled', 'published', 'unknown'])
let bundledChromiumPath: Promise<string> | undefined

type PreparedArtwork = {
  imageUrl: string
  draft: Pick<InstagramDraft, 'design' | 'template' | 'gameweek' | 'season'> & {
    players: { code: number, fullName: string }[]
  }
  expiresAt: number
}

async function chooseDesign() {
  const { client, secret, channel } = await schedulerScope('instagram')
  const { page } = await client.query(schedulerApi.schedulerHistory.list, {
    secret, channelId: channel.id, search: '', paginationOpts: { numItems: 20, cursor: null },
  })
  const recentDesigns = [...new Set(page.filter(post => activeStatuses.has(post.status)).map(post => post.design))]
  return instagramDesigns.find(design => !recentDesigns.includes(design.id))
    ?? instagramDesigns.reduce((oldest, design) => recentDesigns.indexOf(design.id) > recentDesigns.indexOf(oldest.id) ? design : oldest)
}

async function buildArtworkDraft(event: H3Event, playerCodes: number[], designId?: InstagramDesignId) {
  if (new Set(playerCodes).size !== playerCodes.length) {
    throw createError({ statusCode: 400, statusMessage: 'Choose different players for the comparison.' })
  }
  const [{ data }, design] = await Promise.all([
    getCachedFplBootstrap(event),
    designId ? instagramDesigns.find(item => item.id === designId)! : chooseDesign(),
  ])
  const players = playerCodes.map(code => {
    const element = data.elements.find((player: Record<string, unknown>) => player.code === code)
    if (!element) throw createError({ statusCode: 404, statusMessage: `FPL player code ${code} was not found.` })
    return normalizeInstagramPlayer(element, data.teams)
  })
  const events = data.events as { id: number, deadline_time: string, is_current: boolean, is_next: boolean }[]
  const gameweek = events.find(week => week.is_current) ?? events.find(week => week.is_next)
  const deadline = new Date(gameweek?.deadline_time ?? '')
  const year = deadline.getUTCFullYear() - (deadline.getUTCMonth() < 6 ? 1 : 0)
  const season = Number.isFinite(year) ? `${year}/${String(year + 1).slice(-2)}` : null
  const draft: InstagramDraft = {
    design: design.id,
    palette: 'club',
    template: players.length === 2 ? 'comparison' : 'spotlight',
    headline: players.map(player => player.name).join(' vs '),
    players,
    stats: ['now_cost', 'form', 'total_points', 'selected_by_percent', 'points_per_game', 'minutes'],
    gameweek: gameweek?.id ?? null,
    season,
    fixtures: [],
  }
  return { draft, design }
}

async function renderArtwork(draft: InstagramDraft, origin: string, chromiumPath: string) {
  const { launch } = await import('puppeteer-core')
  const chromium = chromiumPath ? null : (await import('@sparticuz/chromium')).default
  if (chromium) {
    bundledChromiumPath ??= chromium.executablePath().catch(error => {
      bundledChromiumPath = undefined
      throw error
    })
  }
  const browser = await launch({
    executablePath: chromiumPath || await bundledChromiumPath,
    args: chromium?.args,
    headless: chromium ? 'shell' : true,
    defaultViewport: { width: artworkSize, height: artworkSize, deviceScaleFactor: 1 },
    timeout: 12_000,
  })
  try {
    const page = await browser.newPage()
    const url = new URL(artworkPath, origin).href
    await page.evaluateOnNewDocument((expectedUrl, data) => {
      if (window.location.href === expectedUrl) Object.defineProperty(window, 'schedulerArtworkDraft', { value: data })
    }, url, draft)
    const response = await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 12_000 })
    if (!response?.ok() || page.url() !== url) throw new Error('The artwork page could not be opened.')
    const selector = `[data-post-artwork][data-design-id="${draft.design}"]`
    await page.waitForFunction((selector, size) => {
      const artwork = document.querySelector<HTMLElement>(selector)
      return artwork?.offsetWidth === size && artwork.offsetHeight === size && document.fonts.status === 'loaded'
        && !artwork.querySelector('[data-asset-state="loading"]')
    }, { timeout: 12_000 }, selector, artworkSize)
    const ready = await page.$eval(selector, artwork => !artwork.querySelector('[data-player-code][data-asset-state="missing"]'))
    if (!ready) throw createError({ statusCode: 502, statusMessage: 'The player photo could not be loaded. Try again before scheduling.' })
    const artwork = await page.$(selector)
    if (!artwork) throw new Error('The selected artwork could not be found.')
    return await artwork.screenshot({ type: 'png' })
  } finally {
    await browser.close()
  }
}

async function uploadArtwork(event: H3Event, png: Uint8Array, filename: string) {
  const { CLOUDINARY_UPLOAD_URL, CLOUDINARY_UPLOAD_PRESET } = useRuntimeConfig(event).public
  if (!CLOUDINARY_UPLOAD_URL) throw createError({ statusCode: 503, statusMessage: 'Image upload is not configured on the server.' })
  if (png.byteLength > 5_000_000) throw createError({ statusCode: 422, statusMessage: 'The card exceeds the 5 MB limit for X. Choose another design.' })
  const form = new FormData()
  form.append('file', new Blob([new Uint8Array(png)], { type: 'image/png' }), filename)
  form.append('upload_preset', String(CLOUDINARY_UPLOAD_PRESET || 'fpl-preset'))
  form.append('folder', 'fpl-posts')
  const response = await fetch(String(CLOUDINARY_UPLOAD_URL), { method: 'POST', body: form, signal: AbortSignal.timeout(12_000) })
  const upload = await response.json().catch(() => null) as { secure_url?: unknown } | null
  if (!response.ok || typeof upload?.secure_url !== 'string' || !upload.secure_url.startsWith('https://')) {
    throw createError({ statusCode: 502, statusMessage: 'The scheduler artwork could not be uploaded.' })
  }
  return upload.secure_url
}

function artworkSignature(payload: string, secret: string) {
  return createHmac('sha256', secret).update('scheduler-artwork:').update(payload).digest()
}

export function readPreparedArtwork(token: string, secret: string) {
  const [payload, signature, extra] = token.split('.')
  const invalid = createError({ statusCode: 400, statusMessage: 'The artwork token is invalid or expired. Prepare and review a new preview before scheduling.' })
  if (!payload || !signature || extra !== undefined) throw invalid
  const supplied = Buffer.from(signature, 'base64url')
  const expected = artworkSignature(payload, secret)
  if (supplied.length !== expected.length || !timingSafeEqual(supplied, expected)) throw invalid
  const prepared = JSON.parse(Buffer.from(payload, 'base64url').toString()) as PreparedArtwork
  if (prepared.expiresAt <= Date.now()) throw invalid
  return prepared
}

export async function prepareSchedulerArtwork(event: H3Event, secret: string, playerCodes: number[], designId?: InstagramDesignId) {
  const { draft, design } = await buildArtworkDraft(event, playerCodes, designId)
  const config = useRuntimeConfig(event)
  const origin = getPublicSiteOrigin(config.schedulerArtworkOrigin || config.public.SITE_URL)
  const png = await renderArtwork(draft, origin, config.schedulerChromiumPath)
  const players = draft.players.map(({ code, fullName }) => ({ code, fullName }))
  const imageUrl = await uploadArtwork(event, png, `fpl-${design.id}-${playerCodes.join('-')}-${randomUUID()}.png`)
  const expiresAt = Date.now() + 24 * 60 * 60 * 1000
  const prepared: PreparedArtwork = {
    imageUrl, expiresAt,
    draft: { design: draft.design, template: draft.template, players, gameweek: draft.gameweek, season: draft.season },
  }
  const payload = Buffer.from(JSON.stringify(prepared)).toString('base64url')
  const artworkToken = `${payload}.${artworkSignature(payload, secret).toString('base64url')}`
  return { imageUrl, artworkToken, expiresAt: new Date(expiresAt).toISOString(), design, draft }
}
