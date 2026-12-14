import { getCachedFplBootstrap } from '../utils/fpl-bootstrap'
import { fetchFplJson } from '../../utils/fpl-fetch'
import type { MatchdayScores } from '../../utils/matchday'

type Row = Record<string, any>
const api = 'https://fantasy.premierleague.com/api'

export default defineCachedEventHandler(
  async (event): Promise<MatchdayScores> => {
    const { data } = await getCachedFplBootstrap(event)
    const week = data.events.find((e: Row) => e.is_current)?.id
    if (!week) return { week: null, matches: [], leaders: [], asOf: new Date().toISOString() }
    const fixtures = await fetchFplJson(`${api}/fixtures/?event=${week}`, (v): v is Row[] => Array.isArray(v))
    const matches = fixtures.map(
      ({ id, started, finished, finished_provisional, kickoff_time, team_h, team_a, team_h_score, team_a_score }) => ({
        id,
        started,
        finished,
        finished_provisional,
        kickoff_time,
        team_h,
        team_a,
        team_h_score,
        team_a_score,
      }),
    )
    const playing = matches.filter((m) => m.started && !m.finished && !m.finished_provisional)
    const live = playing.length
      ? await fetchFplJson(`${api}/event/${week}/live/`, (v): v is { elements: Row[] } =>
          Array.isArray((v as Row)?.elements),
        ).catch(() => null)
      : null
    const leaders = (live?.elements || [])
      .filter((p) => p.stats?.minutes > 0 && p.explain?.some((s: Row) => playing.some((m) => m.id === s.fixture)))
      .sort((a, b) => b.stats.total_points - a.stats.total_points || b.stats.bps - a.stats.bps)
      .slice(0, 3)
      .flatMap(({ id, stats }) => {
        const p = data.elements.find((item: Row) => item.id === id)
        if (!p) return []
        const { code, first_name, second_name, web_name, team } = p
        return [
          {
            id,
            code,
            first_name,
            second_name,
            web_name,
            team,
            points: stats.total_points,
            bonus: stats.bonus,
            bps: stats.bps,
          },
        ]
      })
    return { week, matches, leaders, asOf: new Date().toISOString() }
  },
  { maxAge: 60, swr: false },
)
