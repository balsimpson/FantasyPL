import satori, { type Font } from 'satori'
import { Resvg, initWasm } from '@resvg/resvg-wasm'
import { formatInstagramStat, instagramStatLabel, type InstagramDraft } from '../../utils/instagram-templates'
import type { InstagramDesignId } from '../../utils/instagram-designs'
import { getInstagramClubTheme } from '../../utils/instagram-designs'

const BG = '#070B09'
const INK = '#F4F7F4'
const MUTED = 'rgba(244, 247, 244, 0.6)'
const FAINT = 'rgba(244, 247, 244, 0.38)'
const ACCENT = '#00DC82'

type Style = Record<string, string | number>
type VNode = { type: string; props: Record<string, unknown> }
type Fonts = { anton: ArrayBuffer; oswaldMedium: ArrayBuffer; oswaldBold: ArrayBuffer }

let fontPromise: Promise<Fonts> | null = null
let resvgPromise: Promise<void> | null = null
const imageCache = new Map<string, string | null>()

function box(style: Style, children?: unknown): VNode {
  return { type: 'div', props: { style: { display: 'flex', ...style }, ...(children === undefined ? {} : { children }) } }
}

function line(style: Style, value: string): VNode {
  return { type: 'div', props: { style: { display: 'flex', ...style }, children: value } }
}

function withAlpha(hex: string, alpha: number) {
  const value = hex.replace('#', '')
  const full = value.length === 3 ? value.split('').map(part => part + part).join('') : value
  const red = Number.parseInt(full.slice(0, 2), 16)
  const green = Number.parseInt(full.slice(2, 4), 16)
  const blue = Number.parseInt(full.slice(4, 6), 16)
  if (![red, green, blue].every(Number.isFinite)) return `rgba(0, 220, 130, ${alpha})`
  return `rgba(${red}, ${green}, ${blue}, ${alpha})`
}

async function loadFonts(): Promise<Fonts> {
  if (!fontPromise) {
    fontPromise = (async () => {
      const storage = useStorage('assets:server')
      const [anton, oswaldMedium, oswaldBold] = await Promise.all([
        storage.getItemRaw('fonts/Anton-Regular.ttf'),
        storage.getItemRaw('fonts/Oswald-Medium.ttf'),
        storage.getItemRaw('fonts/Oswald-Bold.ttf'),
      ])
      if (!anton || !oswaldMedium || !oswaldBold) throw createError({ statusCode: 500, statusMessage: 'Daily artwork fonts are missing.' })
      return { anton, oswaldMedium, oswaldBold }
    })()
  }
  return fontPromise
}

async function ensureResvg(origin: string) {
  if (!resvgPromise) {
    resvgPromise = (async () => {
      const response = await fetch(new URL('/resvg.wasm', origin), { signal: AbortSignal.timeout(15_000) })
      if (!response.ok) throw createError({ statusCode: 500, statusMessage: 'Daily artwork renderer is unavailable.' })
      await initWasm(response)
    })()
  }
  return resvgPromise
}

function sourceUrl(value: string) {
  try {
    const url = new URL(value, 'https://www.sportsync.in')
    return url.searchParams.get('url') || value
  } catch { return value }
}

async function imageData(value: string): Promise<string | null> {
  if (imageCache.has(value)) return imageCache.get(value) ?? null
  const source = sourceUrl(value)
  const headers = {
    Accept: 'image/avif,image/webp,image/apng,image/svg+xml,image/*,*/*;q=0.8',
    'Accept-Language': 'en-US,en;q=0.9',
    Referer: 'https://www.premierleague.com/',
    'User-Agent': 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36',
  }
  try {
    let response = await fetch(source, { headers, redirect: 'follow', signal: AbortSignal.timeout(8_000) })
    if (!response.ok) {
      const code = source.match(/\/photos\/players\/250x250\/p(\d+)\.png$/)?.[1]
      if (!code) throw new Error('Image request failed')
      response = await fetch(`https://resources.premierleague.com/premierleague25/photos/players/110x140/${code}.png`, { headers, signal: AbortSignal.timeout(8_000) })
    }
    if (!response.ok) throw new Error('Image request failed')
    const type = (response.headers.get('content-type') || 'image/png').split(';')[0]
    if (!type?.startsWith('image/')) throw new Error('Image request returned no image')
    const buffer = Buffer.from(await response.arrayBuffer())
    if (!buffer.length || buffer.length > 4_000_000) throw new Error('Image is unusable')
    const data = `data:${type};base64,${buffer.toString('base64')}`
    imageCache.set(value, data)
    return data
  } catch {
    return null
  }
}

async function fadedPhoto(value: string, size: number, origin: string): Promise<string | null> {
  const photo = await imageData(value)
  if (!photo) return null
  const key = `${value}|${size}`
  const cached = imageCache.get(key)
  if (cached !== undefined) return cached
  try {
    await ensureResvg(origin)
    const fade = Math.round(size * 0.45)
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}">
      <defs>
        <linearGradient id="fade" x1="0" y1="0" x2="0" y2="1">
          <stop offset="${(1 - fade / size).toFixed(3)}" stop-color="#ffffff" stop-opacity="1"/>
          <stop offset="1" stop-color="#ffffff" stop-opacity="0"/>
        </linearGradient>
        <mask id="cut"><rect width="${size}" height="${size}" fill="url(#fade)"/></mask>
      </defs>
      <image href="${photo}" width="${size}" height="${size}" preserveAspectRatio="xMidYMax meet" mask="url(#cut)"/>
    </svg>`
    const png = new Resvg(svg, { fitTo: { mode: 'original' }, font: { loadSystemFonts: false } }).render().asPng()
    const data = `data:image/png;base64,${Buffer.from(png).toString('base64')}`
    imageCache.set(key, data)
    return data
  } catch {
    imageCache.set(key, photo)
    return photo
  }
}

function initials(name: string) {
  return name.trim().split(/\s+/).slice(-2).map(part => part[0] || '').join('').toUpperCase() || 'FPL'
}

function nameSize(name: string, max: number, min: number) {
  if (name.length <= 11) return max
  if (name.length <= 15) return Math.round(max * 0.88)
  if (name.length <= 20) return Math.round(max * 0.74)
  return min
}

// Long registry names (for example Brazilian full names) would take three lines
// and swamp the card, so use the FPL short name for those.
function displayName(player: InstagramDraft['players'][number]) {
  return player.fullName.length > 20 ? player.name : player.fullName
}

function header(gameweek: number | null) {
  return box({ position: 'absolute', top: 46, left: 56, right: 56, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }, [
    line({ fontFamily: 'Oswald', fontSize: 25, letterSpacing: 5, color: MUTED }, 'FPL INSIGHTS'),
    box({ flexDirection: 'row', alignItems: 'center', borderRadius: 999, border: `1px solid ${withAlpha(ACCENT, 0.35)}`, backgroundColor: withAlpha(ACCENT, 0.1), padding: '8px 20px' }, [
      line({ fontSize: 21, letterSpacing: 2, color: ACCENT }, gameweek ? `GW ${gameweek}` : 'FPL'),
    ]),
  ])
}

function storyChip(label: string, style: Style = {}) {
  return box({ flexDirection: 'row', alignItems: 'center', ...style }, [
    box({ width: 30, height: 4, borderRadius: 2, backgroundColor: ACCENT, marginRight: 12 }),
    line({ fontSize: 23, letterSpacing: 3.5, color: ACCENT }, label.toUpperCase()),
  ])
}

function footer() {
  return box({ position: 'absolute', left: 56, right: 56, bottom: 32, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }, [
    line({ fontSize: 19, letterSpacing: 2, color: FAINT }, 'SPORTSYNC.IN'),
    line({ fontSize: 19, letterSpacing: 2, color: FAINT }, 'PREMIER LEAGUE DATA'),
  ])
}

function background(primary: string) {
  return [
    box({ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, backgroundImage: `radial-gradient(circle at 80% 32%, ${withAlpha(primary, 0.28)} 0%, rgba(7, 11, 9, 0) 58%)` }),
    box({ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, backgroundImage: `radial-gradient(circle at 18% 92%, ${withAlpha(ACCENT, 0.1)} 0%, rgba(7, 11, 9, 0) 46%)` }),
    box({ position: 'absolute', left: 56, right: 56, top: 108, height: 1, backgroundColor: 'rgba(244, 247, 244, 0.12)' }),
  ]
}

function portrait(player: InstagramDraft['players'][number], photo: string | null, size: number, themePrimary: string): VNode {
  if (photo) {
    return {
      type: 'img',
      props: {
        src: photo,
        width: size,
        height: size,
        style: { width: size, height: size, objectFit: 'contain', objectPosition: 'center bottom' },
      },
    }
  }
  const circle = size * 0.6
  return box({ width: size, height: size, alignItems: 'center', justifyContent: 'flex-end', paddingBottom: 24 }, [
    box({ width: circle, height: circle, borderRadius: circle, alignItems: 'center', justifyContent: 'center', backgroundColor: withAlpha(themePrimary, 0.28), border: `2px solid ${withAlpha(themePrimary, 0.5)}` }, [
      line({ fontFamily: 'Anton', fontSize: Math.round(circle * 0.34), color: INK }, initials(player.fullName)),
    ]),
  ])
}

function spotlight(draft: InstagramDraft, photo: string | null) {
  const player = draft.players[0]!
  const theme = getInstagramClubTheme(player.clubCode, draft.palette)
  const stats = draft.stats.slice(0, 4)
  const label = displayName(player)
  const size = nameSize(label, 118, 82)

  return box({ width: 1080, height: 1080, position: 'relative', flexDirection: 'column', backgroundColor: BG, color: INK, fontFamily: 'Oswald', overflow: 'hidden' }, [
    ...background(theme.primary),
    header(draft.gameweek),
    box({ position: 'absolute', left: 56, top: 150, width: 620, flexDirection: 'column' }, [
      storyChip(draft.story?.label || 'Player spotlight', { marginBottom: 22 }),
      line({ fontFamily: 'Anton', fontSize: size, lineHeight: 0.97, letterSpacing: -1, color: INK }, label.toUpperCase()),
      line({ fontSize: 26, color: MUTED, marginTop: 16 }, `${player.club} · ${player.position}`),
    ]),
    box({ position: 'absolute', left: 56, bottom: 108, width: 640, flexDirection: 'column' }, [
      box({ width: 640, height: 1, backgroundColor: 'rgba(244, 247, 244, 0.14)', marginBottom: 26 }),
      box({ flexDirection: 'row', flexWrap: 'wrap', width: 640 }, stats.map(key => box({ width: 300, flexDirection: 'column', marginBottom: 22, marginRight: 20 }, [
        line({ fontSize: 18, letterSpacing: 2, color: FAINT }, instagramStatLabel(key).toUpperCase()),
        line({ fontFamily: 'Anton', fontSize: 54, lineHeight: 1.05, color: INK, marginTop: 4 }, formatInstagramStat(player, key)),
      ]))),
    ]),
    box({ position: 'absolute', top: 350, right: 8, width: 540, height: 540 }, [
      portrait(player, photo, 540, theme.primary),
    ]),
    footer(),
  ])
}

function comparison(draft: InstagramDraft, photos: (string | null)[]) {
  const theme = getInstagramClubTheme(draft.players[0]!.clubCode, draft.palette)
  const stats = draft.stats.slice(0, 3)

  const column = (player: InstagramDraft['players'][number], photo: string | null, side: 'left' | 'right') => {
    const label = displayName(player)
    return box({
      position: 'absolute', top: 196, [side]: 56, width: 452, height: 730, flexDirection: 'column', justifyContent: 'space-between',
    }, [
      box({ flexDirection: 'column' }, [
        line({ fontFamily: 'Anton', fontSize: nameSize(label, 64, 46), lineHeight: 0.98, letterSpacing: -0.5, color: INK }, label.toUpperCase()),
        line({ fontSize: 21, color: MUTED, marginTop: 10 }, `${player.club} · ${player.position}`),
        box({ flexDirection: 'row', marginTop: 22 }, stats.map(key => box({ width: 150, flexDirection: 'column' }, [
          line({ fontSize: 14, letterSpacing: 1, color: FAINT }, instagramStatLabel(key).toUpperCase()),
          line({ fontFamily: 'Anton', fontSize: 32, color: INK, marginTop: 4 }, formatInstagramStat(player, key)),
        ]))),
      ]),
      box({ width: 452, height: 452, alignItems: side === 'left' ? 'flex-start' : 'flex-end', justifyContent: 'flex-end' }, [
        portrait(player, photo, 452, theme.primary),
      ]),
    ])
  }

  return box({ width: 1080, height: 1080, position: 'relative', flexDirection: 'column', backgroundColor: BG, color: INK, fontFamily: 'Oswald', overflow: 'hidden' }, [
    ...background(theme.primary),
    header(draft.gameweek),
    storyChip(draft.story?.label || 'Player comparison', { position: 'absolute', left: 56, top: 148 }),
    column(draft.players[0]!, photos[0] ?? null, 'left'),
    column(draft.players[1]!, photos[1] ?? null, 'right'),
    box({ position: 'absolute', left: 498, top: 640, width: 84, height: 84, borderRadius: 42, alignItems: 'center', justifyContent: 'center', backgroundColor: BG, border: `2px solid ${withAlpha(ACCENT, 0.6)}` }, [
      line({ fontFamily: 'Anton', fontSize: 30, color: ACCENT }, 'VS'),
    ]),
    footer(),
  ])
}

function designPalette(draft: InstagramDraft, clubCode: number) {
  const club = getInstagramClubTheme(clubCode, draft.palette)
  const designs: Partial<Record<InstagramDesignId, { background: string; ink: string; muted: string; accent: string; panel: string }>> = {
    editorial: { background: '#f5f1e8', ink: '#281b24', muted: '#675b62', accent: '#c95262', panel: '#fffdf7' },
    matchday: { background: '#111622', ink: '#f6f6ee', muted: '#c1c4c9', accent: '#bafa55', panel: '#080d16' },
    scout: { background: '#f1f4f0', ink: '#16251f', muted: '#61736b', accent: '#39845b', panel: '#ffffff' },
    studio: { background: club.paper, ink: club.ink, muted: '#58616a', accent: club.colour, panel: '#fffdf8' },
    club: { background: club.dark, ink: '#ffffff', muted: '#e2e7eb', accent: club.primary, panel: '#f7f6f1' },
    contrast: { background: club.complementary.paper, ink: club.complementary.ink, muted: '#54656a', accent: club.complementary.colour, panel: '#fffdf8' },
    night: { background: '#070b18', ink: '#f7f8fb', muted: '#a7b4c4', accent: club.light, panel: '#111729' },
    profile: { background: '#f5f5f1', ink: '#20242b', muted: '#646d73', accent: club.colour, panel: club.paper },
    analyst: { background: '#151a22', ink: '#f4f6f8', muted: '#a6afb8', accent: '#68d9c1', panel: '#202833' },
    hero: { background: '#101118', ink: '#ffffff', muted: '#c5c7d0', accent: '#ffcf64', panel: '#20212b' },
  }
  return designs[draft.design] ?? { background: BG, ink: INK, muted: MUTED, accent: ACCENT, panel: '#101713' }
}

// The square is also displayed as a centred 810 × 1080 profile tile.
// Keep type within the inner 740px. Only decorative layers bleed past it.
const inset = 170
const span = 1080 - inset * 2
type Player = InstagramDraft['players'][number]
type Stat = InstagramDraft['stats'][number]
type Align = 'left' | 'center' | 'right'

async function composeDaily(draft: InstagramDraft, photos: (string | null)[], crests: (string | null)[], fonts: Font[]) {
  const { design, players } = draft
  const first = players[0]!
  const palette = designPalette(draft, first.clubCode)
  const { ink, muted, background: field, accent } = palette
  const nodes: VNode[] = []
  const labels: Style[] = []
  const probes: VNode[] = []
  const rect = (left: number, top: number, width: number, height: number, backgroundColor: string, radius = 0) =>
    nodes.push(box({ position: 'absolute', left, top, width, height, backgroundColor, borderRadius: radius }))
  const text = (value: string, left: number, top: number, width: number, size: number, align: Align = 'left', color = ink, family = 'Anton') => {
    const style: Style = { position: 'absolute', left, top, width, fontFamily: family, fontSize: size, color,
      justifyContent: align === 'center' ? 'center' : align === 'right' ? 'flex-end' : 'flex-start',
      whiteSpace: 'nowrap', lineHeight: 1.2 }
    const label = line(style, value)
    probes.push(line({ position: 'absolute', fontFamily: family, fontSize: 100, whiteSpace: 'nowrap', top: labels.length }, value))
    labels.push(label.props.style as Style)
    nodes.push(label)
  }
  const caption = (value: string, x: number, y: number, w: number, align: Align = 'left', size = 26) =>
    text(value.toUpperCase(), x, y, w, size, align, muted, 'Oswald')
  const photo = (i: number, x: number, bottom: number, size: number) => {
    nodes.push(box({ position: 'absolute', left: x, top: bottom - size, width: size, height: size },
      [portrait(players[i]!, photos[i] ?? null, size, accent)]))
  }
  const identity = (i: number, x: number, y: number, w: number, size: number, align: Align = 'left') => {
    const p = players[i]!
    text(displayName(p).toUpperCase(), x, y, w, size, align)
    const top = y + Math.ceil(size * 1.23) + 6
    const crest = crests[i]
    if (align === 'right') {
      x += w - 355
      w = 355
    }
    if (crest) nodes.push({ type: 'img', props: { src: crest, width: 40, height: 40,
      style: { position: 'absolute', left: x, top, objectFit: 'contain' } } })
    const offset = crest ? 50 : 0
    caption(p.club + ' · ' + p.position, x + offset, top + 3, w - offset, 'left', 25)
  }
  const stats = draft.stats.slice(0, players.length === 2 ? 3 : 4)
  const rule = (x: number, y: number, w: number) => rect(x, y, w, 2, withAlpha(ink, 0.23))
  const metric = (p: Player, key: Stat, x: number, y: number, w: number, size: number, align: Align = 'left') => {
    caption(instagramStatLabel(key), x, y, w, align, 24)
    text(formatInstagramStat(p, key), x, y + 40, w, size, align)
  }
  const strip = (keys: Stat[], y: number, size = 62) => {
    rule(inset, y, span)
    if (!keys.length) return
    const width = span / keys.length
    keys.forEach((key, i) => metric(first, key, inset + width * i, y + 25, width - 6, size, 'center'))
  }
  const ledger = (x: number, y: number, w: number, step: number) => {
    stats.forEach((key, i) => {
      rule(x, y + i * step, w)
      metric(first, key, x, y + i * step + 12, w, step - 65)
    })
  }
  const disc = (cx: number, cy: number, r: number) => rect(cx - r, cy - r, r * 2, r * 2, withAlpha(accent, 0.26), r)
  const lead = stats[0]
  const story = draft.story?.label || 'Player spotlight'
  caption((players.length > 1 ? 'Head to head  /  ' : '') + story, inset, 48, 570, 'left', 32)
  text(draft.gameweek ? 'GW ' + draft.gameweek : 'FPL', 750, 42, 160, 40, 'right')
  rule(inset, 111, span)
  if (players.length === 1) {
    switch (design) {
      case 'editorial':
        identity(0, inset, 138, span, 100)
        photo(0, 300, 802, 480)
        strip(stats, 802)
        break
      case 'matchday':
      case 'studio': {
        const studio = design === 'studio'
        identity(0, inset, 144, span, 92)
        const x = studio ? 628 : inset
        if (studio) disc(327, 576, 205)
        else rect(506, 370, 574, 420, withAlpha(accent, 0.15))
        photo(0, studio ? 70 : 480, 790, 490)
        rect(x, 417, 82, 10, accent)
        if (lead) metric(first, lead, x, 458, 280, 126)
        strip(stats.slice(1), 790, 76)
        break
      }
      case 'scout':
        photo(0, 580, 477, 338)
        identity(0, inset, 215, 404, 80)
        stats.forEach((key, i) => {
          const y = 477 + i * 124
          rule(inset, y, span)
          caption(instagramStatLabel(key), inset, y + 37, 415, 'left', 34)
          text(formatInstagramStat(first, key), 600, y + 18, 310, 66, 'right')
        })
        break
      case 'club':
        for (let i = 0; i < 6; i++) rect(i * 200, 124, 100, 526, withAlpha(accent, 0.32))
        photo(0, 278, 650, 524)
        identity(0, inset, 665, span, 74)
        strip(stats, 830, 54)
        break
      case 'contrast':
      case 'analyst': {
        const analyst = design === 'analyst'
        const x = analyst ? inset : 610
        const left = analyst ? 478 : 40
        if (analyst) rect(left, 336, 562, 630, palette.panel)
        else disc(313, 650, 266)
        identity(0, inset, 139, span, 87, analyst ? 'left' : 'right')
        photo(0, left, 966, 562)
        ledger(x, 330, 295, 160)
        break
      }
      case 'night':
        disc(540, 472, 298)
        disc(540, 472, 243)
        photo(0, 250, 720, 580)
        rect(0, 720, 1080, 270, palette.panel)
        identity(0, inset, 735, span, 56)
        strip(stats, 866, 45)
        break
      case 'profile':
        rect(390, 417, 690, 552, withAlpha(accent, 0.19))
        photo(0, 404, 969, 674)
        identity(0, inset, 136, span, 78)
        ledger(inset, 329, 220, 160)
        break
      case 'hero':
        identity(0, inset, 140, span, 106, 'center')
        disc(540, 688, 218)
        photo(0, 350, 906, 380)
        rect(350, 906, 380, 6, accent)
        stats.forEach((key, i) => metric(first, key, i % 2 ? 726 : inset, 415 + Math.floor(i / 2) * 246, 184, 61, i % 2 ? 'right' : 'left'))
        break
    }
  } else {
    const stacked = design === 'contrast' || design === 'analyst'
    const compact = design === 'scout'
    const columns = design === 'club' || design === 'profile'
    const bottom = compact ? 500 : design === 'hero' ? 710 : 636
    players.forEach((p, i) => {
      const x = inset + i * 384
      const tint = getInstagramClubTheme(p.clubCode, draft.palette).colour
      if (stacked) {
        const y = 147 + i * 427
        const reverse = design === 'analyst'
        const info = reverse ? inset : 480
        rect(0, y, 1080, 390, withAlpha(tint, 0.16))
        photo(i, reverse ? 620 : 70, y + 390, 390)
        identity(i, info, y + 34, 430, 68)
        stats.forEach((key, j) => metric(p, key, info + j * 145, y + 213, 136, 49))
        return
      }
      if (columns) rect(x - 12, design === 'profile' ? 380 : 130, 380, design === 'profile' ? 600 : 850, withAlpha(tint, 0.21))
      if (design === 'matchday') rect(i * 540, 280, 540, bottom - 280, withAlpha(tint, 0.32))
      if (design === 'studio' || design === 'night') disc(x + 177, 455, design === 'night' ? 177 : 145)
      const size = compact ? 235 : design === 'hero' ? 380 : 350
      photo(i, x + 177 - size / 2, bottom, size)
      identity(i, x, 145, 354, 60)
      if (columns) stats.forEach((key, j) => {
        const y = bottom + j * 113
        rule(x, y, 354)
        caption(instagramStatLabel(key), x, y + 37, 189)
        text(formatInstagramStat(p, key), x + 198, y + 20, 156, 50, 'right')
      })
    })
    if (!stacked && !columns) {
      const step = Math.floor((984 - bottom) / Math.max(1, stats.length))
      stats.forEach((key, i) => {
        const y = bottom + step * i
        const size = Math.min(step * 0.57, design === 'matchday' && !i ? 73 : 56)
        rule(inset, y, span)
        caption(instagramStatLabel(key), 395, y + step / 2 - 17, 290, 'center')
        players.forEach((p, j) => {
          text(formatInstagramStat(p, key), j ? 696 : inset, y + step / 2 - size * 0.6, 214, size, j ? 'right' : 'left')
          if (compact) {
            const max = Math.max(...players.map(player => player.stats[key] ?? 0), 1)
            const width = Math.round(350 * (p.stats[key] ?? 0) / max)
            rect(j ? 910 - width : inset, y + step - 21, width, 9, accent)
          }
        })
      })
    }
  }
  rule(inset, 998, span)
  caption('FPL Insights', inset, 1016, 300, 'left', 22)
  caption('SportSync.in', 610, 1016, 300, 'right', 22)

  // Measure unconstrained text with the actual bundled fonts before laying it
  // out. Character counts cannot distinguish a wide surname from a narrow one.
  await satori(box({ width: 4096, height: 240 }, probes) as never, {
    width: 4096, height: 240, fonts, embedFont: false,
    onNodeDetected(node) {
      if (!node.textContent || !node.width) return
      const style = labels[node.top]!
      const size = Number(style.fontSize)
      const fitted = Math.min(size, Math.floor((Number(style.width) - 5) * 100 / node.width))
      style.top = Number(style.top) + (size - fitted) * 0.6
      style.fontSize = fitted
    },
  })
  return box({ position: 'relative', width: 1080, height: 1080, backgroundColor: field, overflow: 'hidden' }, nodes)
}

/**
 * Renders the daily scheduler artwork to a 1080 x 1080 PNG on the server.
 * Uses the same satori + resvg pipeline as the existing share images, so the
 * cron never needs a browser.
 */
export async function renderDailyArtwork(draft: InstagramDraft, origin: string): Promise<Uint8Array> {
  const [{ anton, oswaldMedium, oswaldBold }, photos, crests] = await Promise.all([
    loadFonts(),
    Promise.all(draft.players.map(player => draft.design === 'daily'
      ? fadedPhoto(player.photoUrl, draft.players.length > 1 ? 452 : 540, origin)
      : imageData(player.photoUrl))),
    Promise.all(draft.players.map(player => draft.design === 'daily' ? null : imageData(player.crestUrl))),
  ])
  const fonts: Font[] = [
    { name: 'Anton', data: anton, weight: 400, style: 'normal' },
    { name: 'Oswald', data: oswaldMedium, weight: 400, style: 'normal' },
    { name: 'Oswald', data: oswaldMedium, weight: 500, style: 'normal' },
    { name: 'Oswald', data: oswaldBold, weight: 700, style: 'normal' },
  ]
  const tree = draft.design !== 'daily' ? await composeDaily(draft, photos, crests, fonts)
    : draft.players.length > 1 ? comparison(draft, photos) : spotlight(draft, photos[0] ?? null)
  const svg = await satori(tree as never, { width: 1080, height: 1080, embedFont: true, fonts })
  await ensureResvg(origin)
  const resvg = new Resvg(svg, { fitTo: { mode: 'original' }, background: BG, font: { loadSystemFonts: false, defaultFontFamily: 'Oswald' } })
  return resvg.render().asPng()
}
