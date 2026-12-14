import { getManagerHistory } from '~~/composables/usePremiereLeague'

export default defineCachedEventHandler(async (event) => {
  const raw = getRouterParam(event, 'id') ?? ''
  const id = Number(raw)
  if (!/^\d+$/.test(raw) || !Number.isSafeInteger(id) || id < 1) {
    throw createError({ statusCode: 400, statusMessage: 'Invalid Manager ID.' })
  }

  const history = await getManagerHistory(id).catch(() => null)
  if (!Array.isArray(history?.current)) {
    throw createError({ statusCode: 503, statusMessage: 'Season history is temporarily unavailable.' })
  }

  const rows: Record<'event' | 'points' | 'overall_rank' | 'points_on_bench' | 'event_transfers' | 'event_transfers_cost', number>[] = history.current
  return rows
    .filter(row => Number.isInteger(row?.event) && row.event > 0 && row.event <= 38)
    .map(row => ({
      week: row.event,
      points: Number.isFinite(row.points) ? row.points : null,
      rank: Number.isInteger(row.overall_rank) && row.overall_rank > 0 ? row.overall_rank : null,
      bench: Number.isFinite(row.points_on_bench) ? row.points_on_bench : null,
      transfers: Number.isInteger(row.event_transfers) ? row.event_transfers : null,
      cost: Number.isInteger(row.event_transfers_cost) ? row.event_transfers_cost : null,
    }))
    .sort((a, b) => a.week - b.week)
}, { name: 'manager-season-v1', maxAge: 300, swr: false })
