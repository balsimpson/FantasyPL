import type { H3Event } from 'h3'
import { normalizeInstagramPlayer } from '../../utils/instagram-templates'
import { getSchedulerPickPools, takeSchedulerPickBatch } from '../../utils/scheduler-picks'
import { getCachedFplBootstrap } from './fpl-bootstrap'
import { schedulerApi, schedulerHistoryError, schedulerScope } from './scheduler-history'

type FplEvent = {
  id: number
  deadline_time: string
  is_current?: boolean
  is_next?: boolean
  finished?: boolean
  data_checked?: boolean
}

export function getSchedulerMcpGameweek(events: FplEvent[]) {
  const gameweek = events.find(week => week.is_current) ?? events.find(week => week.is_next) ?? null
  const deadline = new Date(gameweek?.deadline_time ?? '')
  const year = deadline.getUTCFullYear() - (deadline.getUTCMonth() < 6 ? 1 : 0)
  const season = Number.isFinite(year) ? `${year}/${String(year + 1).slice(-2)}` : null
  return { gameweek, season }
}

async function getPlayerCheckContext(event: H3Event) {
  const { data } = await getCachedFplBootstrap(event)
  const { gameweek, season } = getSchedulerMcpGameweek(data.events)
  if (!gameweek || !Number.isSafeInteger(gameweek.id) || gameweek.id < 1 || !season) {
    throw createError({ statusCode: 503, statusMessage: 'The current FPL gameweek is unavailable.' })
  }
  return { data, gameweek, season }
}

async function getPlayerActivity(gameweek: number, season: string, codes: number[]) {
  return Promise.all((['instagram', 'x'] as const).map(async platform => {
    const { client, secret, channel } = await schedulerScope(platform)
    const { players } = await client.query(schedulerApi.schedulerHistory.activity, {
      secret, channelId: channel.id, codes, gameweek, season,
    })
    return { platform, players }
  })).catch(error => { throw schedulerHistoryError(error) })
}

export async function checkSchedulerPlayer(event: H3Event, playerCode: number) {
  const { data, gameweek, season } = await getPlayerCheckContext(event)
  const element = data.elements.find((player: Record<string, unknown>) => player.code === playerCode)
  if (!element) throw createError({ statusCode: 404, statusMessage: `FPL player code ${playerCode} was not found.` })
  const activity = await getPlayerActivity(gameweek.id, season, [playerCode])
  const channels = activity.map(({ platform, players }) => {
    const player = players.find(item => item.code === playerCode)
    if (!player) throw createError({ statusCode: 503, statusMessage: 'Post history could not verify the selected player.' })
    return { platform, queued: player.queued, postedThisGameweek: player.postedThisGameweek }
  })
  return {
    playerCode, gameweek: gameweek.id, season, channels,
    eligible: channels.every(channel => !channel.queued && !channel.postedThisGameweek),
  }
}

export async function suggestSchedulerPlayer(event: H3Event) {
  const { data, gameweek, season } = await getPlayerCheckContext(event)
  const activity = await getPlayerActivity(gameweek.id, season, [])
  const excludedCodes = new Set(activity.flatMap(result => result.players
    .filter(player => player.queued || player.postedThisGameweek)
    .map(player => player.code)))
  const elements: Record<string, unknown>[] = data.elements
  const players = elements.map(element => normalizeInstagramPlayer(element, data.teams))
    .filter(player => Number.isSafeInteger(player.code) && player.code > 0)
  const excludedIds = new Set(players.filter(player => excludedCodes.has(player.code)).map(player => player.id))
  const pools = getSchedulerPickPools(players, { id: gameweek.id, finished: gameweek.finished === true, data_checked: gameweek.data_checked === true })
  const [pick] = takeSchedulerPickBatch(pools, excludedIds, 1)
  const player = pick?.player ?? players
    .filter(player => !excludedIds.has(player.id) && player.status === 'a' && (player.stats.minutes ?? 0) >= 90)
    .sort((a, b) => (b.stats.total_points ?? 0) - (a.stats.total_points ?? 0) || a.code - b.code)[0]
  const scope = { gameweek: gameweek.id, season }
  if (!player) return { ...scope, player: null, reason: 'No eligible unpublished player was found for this gameweek.' }
  const { code, fullName, club, position, stats } = player
  return { ...scope, player: { code, fullName, club, position, stats }, story: pick?.story ?? null }
}
