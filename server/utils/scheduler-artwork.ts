import satori from 'satori'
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
    if (!type.startsWith('image/')) throw new Error('Image request returned no image')
    const buffer = Buffer.from(await response.arrayBuffer())
    if (!buffer.length || buffer.length > 4_000_000) throw new Error('Image is unusable')
    const data = `data:${type};base64,${buffer.toString('base64')}`
    imageCache.set(value, data)
    return data
  } catch {
    imageCache.set(value, null)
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
        style: { width: size, height: size },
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

function statCell(player: InstagramDraft['players'][number], key: InstagramDraft['stats'][number], palette: ReturnType<typeof designPalette>, width: number, compact = false): VNode {
  return box({ width, flexDirection: 'column', borderTop: `1px solid ${withAlpha(palette.ink, 0.18)}`, paddingTop: compact ? 12 : 18, paddingRight: 12, paddingBottom: 14 }, [
    line({ fontSize: compact ? 16 : 19, letterSpacing: 1.2, color: palette.muted }, instagramStatLabel(key).toUpperCase()),
    line({ fontFamily: 'Anton', fontSize: compact ? 38 : 54, lineHeight: 1.05, color: palette.ink, marginTop: 5 }, formatInstagramStat(player, key)),
  ])
}

function footerStyled(palette: ReturnType<typeof designPalette>) {
  return box({ position: 'absolute', left: 56, right: 56, bottom: 30, flexDirection: 'row', justifyContent: 'space-between' }, [
    line({ fontSize: 18, letterSpacing: 2, color: palette.muted }, 'SPORTSYNC.IN'),
    line({ fontSize: 18, letterSpacing: 2, color: palette.muted }, 'PREMIER LEAGUE DATA'),
  ])
}

function editorialComparison(draft: InstagramDraft, photos: (string | null)[]) {
  const palette = designPalette(draft, draft.players[0]!.clubCode)
  const headings = [draft.players[0]!, draft.players[1]!]
  return box({ width: 1080, height: 1080, position: 'relative', flexDirection: 'column', backgroundColor: palette.background, color: palette.ink, fontFamily: 'Oswald', overflow: 'hidden' }, [
    line({ position: 'absolute', top: 42, left: 56, fontSize: 21, letterSpacing: 4, color: palette.muted }, 'FPL INSIGHTS  /  GAMEWEEK EDITION'),
    line({ position: 'absolute', top: 42, right: 56, fontSize: 22, letterSpacing: 2, color: palette.accent }, `GW ${draft.gameweek ?? ''}`),
    box({ position: 'absolute', top: 98, left: 56, right: 56, height: 2, backgroundColor: withAlpha(palette.ink, 0.18) }),
    line({ position: 'absolute', top: 128, left: 56, fontSize: 23, letterSpacing: 4, color: palette.accent }, draft.story?.label.toUpperCase() || 'PLAYER COMPARISON'),
    line({ position: 'absolute', top: 164, left: 56, right: 56, fontFamily: 'Anton', fontSize: 63, lineHeight: 0.98, color: palette.ink }, 'THE TRANSFER DEBATE'),
    ...headings.map((player, index) => box({ position: 'absolute', top: 254, [index ? 'right' : 'left']: 56, width: 456, height: 420, flexDirection: 'column', alignItems: 'center', backgroundColor: palette.panel, borderTop: `6px solid ${index ? '#3476a8' : palette.accent}`, padding: '18px 18px 0' }, [
      line({ width: 420, textAlign: 'center', fontFamily: 'Anton', fontSize: nameSize(displayName(player), 52, 36), color: palette.ink }, displayName(player).toUpperCase()),
      line({ width: 420, textAlign: 'center', fontSize: 19, color: palette.muted, marginTop: 6 }, `${player.club} · ${player.position}`),
      box({ width: 420, height: 310, justifyContent: 'center', alignItems: 'center', marginTop: 8 }, [portrait(player, photos[index] ?? null, 300, index ? '#3476a8' : palette.accent)]),
    ])),
    box({ position: 'absolute', left: 56, right: 56, bottom: 94, height: 270, flexDirection: 'column', backgroundColor: palette.panel, padding: '16px 24px', borderTop: `4px solid ${palette.accent}` }, draft.stats.slice(0, 3).map((key, index) => box({ flex: 1, flexDirection: 'row', alignItems: 'center', borderTop: index ? `1px solid ${withAlpha(palette.ink, 0.15)}` : 'none' }, [
      line({ width: 245, fontSize: 18, letterSpacing: 1, color: palette.muted }, instagramStatLabel(key).toUpperCase()),
      line({ flex: 1, textAlign: 'right', fontFamily: 'Anton', fontSize: 34, color: palette.ink }, formatInstagramStat(headings[0]!, key)),
      line({ width: 72, textAlign: 'center', fontSize: 17, color: palette.accent }, 'VS'),
      line({ flex: 1, textAlign: 'left', fontFamily: 'Anton', fontSize: 34, color: palette.ink }, formatInstagramStat(headings[1]!, key)),
    ]))),
    footerStyled(palette),
  ])
}

function variedSpotlight(draft: InstagramDraft, photo: string | null): VNode {
  if (draft.design === 'daily') return spotlight(draft, photo)
  const player = draft.players[0]!
  const theme = getInstagramClubTheme(player.clubCode, draft.palette)
  const palette = designPalette(draft, player.clubCode)
  const label = displayName(player)
  const stats = draft.stats.slice(0, 4)
  const portraitSize = ['scout', 'analyst'].includes(draft.design) ? 450 : 540
  const photoLeft = ['contrast', 'analyst'].includes(draft.design)
  const titleWidth = photoLeft ? 500 : 620
  const titleTop = draft.design === 'hero' ? 168 : 122
  const cells = box({ position: 'absolute', left: 56, right: 56, bottom: 94, height: 266, flexDirection: 'row', flexWrap: 'wrap', backgroundColor: ['matchday', 'night', 'analyst'].includes(draft.design) ? palette.panel : 'transparent', padding: 12 }, stats.map(key => statCell(player, key, palette, stats.length > 2 ? 236 : 320, true)))
  const primaryKey = stats[0]!
  const visual = box({
    position: 'absolute', ...(photoLeft ? { left: 0 } : { right: 0 }), top: ['matchday', 'hero'].includes(draft.design) ? 220 : 290,
    width: portraitSize + 65, height: portraitSize + 35, alignItems: 'center', justifyContent: 'flex-end',
    backgroundColor: draft.design === 'club' ? withAlpha(theme.primary, 0.24) : 'transparent',
  }, [portrait(player, photo, portraitSize, palette.accent)])
  const lead = ['matchday', 'studio', 'night'].includes(draft.design)
    ? box({ position: 'absolute', top: 415, left: draft.design === 'studio' ? 624 : 56, width: 390, flexDirection: 'column', backgroundColor: palette.panel, padding: 18, borderLeft: `7px solid ${palette.accent}` }, [
      line({ fontSize: 17, letterSpacing: 2, color: palette.muted }, instagramStatLabel(primaryKey).toUpperCase()),
      line({ fontFamily: 'Anton', fontSize: 94, color: palette.ink, lineHeight: 1, marginTop: 8 }, formatInstagramStat(player, primaryKey)),
    ])
    : null
  const identity = line({ position: 'absolute', top: 42, left: 56, fontSize: 20, letterSpacing: 4, color: palette.muted }, `FPL INSIGHTS  /  ${draft.story?.label.toUpperCase() || 'PLAYER SPOTLIGHT'}  /  GW ${draft.gameweek ?? ''}`)
  const title = line({ position: 'absolute', left: 56, top: titleTop, width: titleWidth, fontFamily: 'Anton', fontSize: nameSize(label, 116, 66), lineHeight: 0.96, color: palette.ink }, label.toUpperCase())
  const club = line({ position: 'absolute', left: 56, top: 330, width: 520, fontSize: 28, letterSpacing: 1, color: palette.muted }, `${player.club}  ·  ${player.position}`)
  return box({ width: 1080, height: 1080, position: 'relative', flexDirection: 'column', backgroundColor: palette.background, color: palette.ink, fontFamily: 'Oswald', overflow: 'hidden' }, [
    ...(['matchday', 'night', 'hero'].includes(draft.design) ? background(palette.accent) : []),
    ...(draft.design === 'hero' ? [line({ position: 'absolute', top: 262, left: 18, right: 18, textAlign: 'center', fontFamily: 'Anton', fontSize: 150, color: withAlpha(palette.accent, 0.18) }, label.toUpperCase())] : []),
    identity, title, club, visual, ...(lead ? [lead] : []), cells, footerStyled(palette),
  ])
}

function variedComparison(draft: InstagramDraft, photos: (string | null)[]): VNode {
  if (draft.design === 'daily') return comparison(draft, photos)
  if (draft.design === 'editorial') return editorialComparison(draft, photos)
  const palette = designPalette(draft, draft.players[0]!.clubCode)
  const top = draft.design === 'scout' ? 180 : 210
  const panelHeight = draft.design === 'profile' ? 540 : 500
  const portraitSize = draft.design === 'scout' ? 270 : 330
  const playerCards = draft.players.map((player, index) => {
    const left = index === 0
    const cardWidth = draft.design === 'studio' ? 370 : 456
    return box({ position: 'absolute', top, [left ? 'left' : 'right']: 56, width: cardWidth, height: panelHeight, flexDirection: 'column', alignItems: 'center', backgroundColor: draft.design === 'club' ? (left ? palette.accent : '#f4f0e8') : palette.panel, padding: 18, borderTop: `5px solid ${left ? palette.accent : '#3476a8'}` }, [
      line({ width: cardWidth - 36, textAlign: 'center', fontFamily: 'Anton', fontSize: nameSize(displayName(player), 46, 32), color: draft.design === 'club' && left ? '#fff' : palette.ink }, displayName(player).toUpperCase()),
      line({ width: cardWidth - 36, textAlign: 'center', fontSize: 18, color: palette.muted, marginTop: 4 }, `${player.club} · ${player.position}`),
      box({ width: portraitSize, height: portraitSize, alignItems: 'center', justifyContent: 'flex-end', marginTop: 6 }, [portrait(player, photos[index] ?? null, portraitSize, left ? palette.accent : '#3476a8')]),
      box({ width: cardWidth - 36, flexDirection: 'row', justifyContent: 'space-between', marginTop: 5 }, draft.stats.slice(0, 2).map(key => box({ width: (cardWidth - 50) / 2, flexDirection: 'column', borderTop: `1px solid ${withAlpha(palette.ink, 0.17)}`, paddingTop: 8 }, [
        line({ fontSize: 13, color: palette.muted }, instagramStatLabel(key).toUpperCase()),
        line({ fontFamily: 'Anton', fontSize: 28, color: palette.ink, marginTop: 3 }, formatInstagramStat(player, key)),
      ]))),
    ])
  })
  return box({ width: 1080, height: 1080, position: 'relative', flexDirection: 'column', backgroundColor: palette.background, color: palette.ink, fontFamily: 'Oswald', overflow: 'hidden' }, [
    ...(['matchday', 'night', 'hero', 'analyst'].includes(draft.design) ? background(palette.accent) : []),
    line({ position: 'absolute', top: 42, left: 56, fontSize: 20, letterSpacing: 4, color: palette.muted }, `FPL INSIGHTS  /  ${draft.story?.label.toUpperCase() || 'PLAYER COMPARISON'}`),
    line({ position: 'absolute', top: 86, left: 56, right: 56, fontFamily: 'Anton', fontSize: 55, color: palette.ink }, draft.headline.toUpperCase()),
    ...playerCards,
    box({ position: 'absolute', left: 56, right: 56, bottom: 94, height: 230, flexDirection: 'column', justifyContent: 'space-between', backgroundColor: palette.panel, padding: 16, borderTop: `4px solid ${palette.accent}` }, draft.stats.slice(0, 3).map(key => box({ flex: 1, flexDirection: 'row', alignItems: 'center', borderTop: `1px solid ${withAlpha(palette.ink, 0.14)}` }, [
      line({ width: 250, fontSize: 16, color: palette.muted }, instagramStatLabel(key).toUpperCase()),
      line({ flex: 1, textAlign: 'right', fontFamily: 'Anton', fontSize: 31, color: palette.ink }, formatInstagramStat(draft.players[0]!, key)),
      line({ width: 72, textAlign: 'center', fontSize: 16, color: palette.accent }, 'VS'),
      line({ flex: 1, textAlign: 'left', fontFamily: 'Anton', fontSize: 31, color: palette.ink }, formatInstagramStat(draft.players[1]!, key)),
    ]))),
    footerStyled(palette),
  ])
}

/**
 * Renders the daily scheduler artwork to a 1080 x 1080 PNG on the server.
 * Uses the same satori + resvg pipeline as the existing share images, so the
 * cron never needs a browser.
 */
export async function renderDailyArtwork(draft: InstagramDraft, origin: string): Promise<Uint8Array> {
  const [{ anton, oswaldMedium, oswaldBold }, photos] = await Promise.all([
    loadFonts(),
    Promise.all(draft.players.map(player => draft.design === 'daily'
      ? fadedPhoto(player.photoUrl, draft.players.length > 1 ? 452 : 540, origin)
      : imageData(player.photoUrl))),
  ])
  const tree = draft.players.length > 1 ? variedComparison(draft, photos) : variedSpotlight(draft, photos[0] ?? null)
  const svg = await satori(tree as never, {
    width: 1080,
    height: 1080,
    embedFont: true,
    fonts: [
      { name: 'Anton', data: anton, weight: 400, style: 'normal' },
      { name: 'Oswald', data: oswaldMedium, weight: 400, style: 'normal' },
      { name: 'Oswald', data: oswaldMedium, weight: 500, style: 'normal' },
      { name: 'Oswald', data: oswaldBold, weight: 700, style: 'normal' },
    ],
  })
  await ensureResvg(origin)
  const resvg = new Resvg(svg, { fitTo: { mode: 'original' }, background: BG, font: { loadSystemFonts: false, defaultFontFamily: 'Oswald' } })
  return resvg.render().asPng()
}
