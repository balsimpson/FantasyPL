type Row = Record<string, any>
export interface MatchdayScores {
  week: number | null
  asOf: string
  matches: Array<{
    id: number
    started: boolean
    finished: boolean
    finished_provisional: boolean
    kickoff_time: string | null
    team_h: number
    team_a: number
    team_h_score: number | null
    team_a_score: number | null
  }>
  leaders: Array<{
    id: number
    code: number
    first_name: string
    second_name: string
    web_name: string
    team: number
    points: number
    bonus: number
    bps: number
  }>
}

export function highlights<T extends Row & { id: number }>(players: T[]) {
  const best = (rows: T[], key: string) =>
    rows.reduce<T | undefined>((leader, p) => (Number(p[key]) > Number(leader?.[key] || 0) ? p : leader), undefined)
  return {
    review: best(players, 'event_points'),
    price:
      best(players, 'cost_change_event') ||
      players.filter((p) => p.cost_change_event < 0).sort((a, b) => a.cost_change_event - b.cost_change_event)[0],
    injury: best(
      players.filter((p) => ['i', 'd'].includes(p.status) && p.news?.trim()),
      'selected_by_percent',
    ),
    season: best(players, 'total_points'),
  }
}

export function matchPhase(now: number, deadline: string | undefined, matches: Row[]) {
  if (matches.some((m) => m.started && !m.finished && !m.finished_provisional)) return 'live'
  const until = Date.parse(deadline || '') - now
  if (until > 0 && until <= 36 * 3600000) return 'deadline'
  const last = Math.max(
    ...matches
      .filter((m) => m.finished || m.finished_provisional)
      .map((m) => Date.parse(m.kickoff_time))
      .filter(Number.isFinite),
  )
  const reviewHours = matches.some((m) => !m.started) ? 8 : 20
  if (!deadline || now - last < reviewHours * 3600000) return 'review'
  return 'market'
}
