import { highlights, matchPhase, type MatchdayScores } from '~/utils/matchday'
import { getHomepageCaptainPicks, getHomepagePlayerTrendSections } from '~/utils/homepage-shortlist'
import { getPlayerRoute } from '~/composables/usePlayerRoute'

type Row = Record<string, any>
export function useMatchday(overview: Ref<Row | null | undefined>, refreshOverview: () => Promise<unknown>) {
  const { data, refresh } = useFetch<MatchdayScores>('/api/matchday', { server: false, retry: 0 })
  const now = useState('matchday-clock', () => Date.now())
  let timer: ReturnType<typeof setInterval>
  const tick = () => {
    if (document.hidden) return
    now.value = Date.now()
    refresh()
    if (now.value - Date.parse(overview.value?.fetchedAt) >= 600000) refreshOverview()
  }
  function start() {
    clearInterval(timer)
    timer = setInterval(tick, 60000)
    document.addEventListener('visibilitychange', tick)
  }
  function stop() {
    clearInterval(timer)
    document.removeEventListener('visibilitychange', tick)
  }
  onMounted(start)
  onActivated(start)
  onDeactivated(stop)
  onBeforeUnmount(stop)

  const current = computed(() => overview.value?.events.find((e: Row) => e.is_current))
  const next = computed(() => overview.value?.events.find((e: Row) => e.is_next))
  const scorecard = computed(() =>
    data.value?.week === current.value?.id && now.value - Date.parse(data.value?.asOf || '') < 180000
      ? data.value
      : null,
  )
  const phase = computed(() => matchPhase(now.value, next.value?.deadline_time, scorecard.value?.matches || []))
  const features = computed(() => {
    const players: (Row & { id: number })[] = overview.value?.elements || []
    const { review, price, injury, season } = highlights(players)
    const { captains, differentials } = getHomepageCaptainPicks(players)
    const bought = getHomepagePlayerTrendSections(players).mostBought[0]
    const leader = scorecard.value?.leaders[0]
    const match = scorecard.value?.matches.find((m) => m.started && !m.finished && !m.finished_provisional &&
      (!leader || [m.team_h, m.team_a].includes(leader.team)))
    const team = (id: number) => overview.value?.teams.find((t: Row) => t.id === id)
    const feature = (
      player: Row | undefined,
      title: string,
      metric: string,
      action: string,
      to: string,
      color: string,
      week = next.value?.id,
    ) => {
      if (!player) return
      return { player, title, metric, action, to, color, week, club: team(player.team)?.name }
    }
    const captain =
      next.value &&
      feature(captains[0], 'Captain pick', `${captains[0]?.ep_next} xPts`, 'Compare captains', '#picks', 'blue')
    const diff = feature(
      differentials[0],
      'Differential',
      `${differentials[0]?.selected_by_percent}% owned`,
      'Find differentials',
      '#diff',
      'purple',
    )
    const market = feature(
      bought,
      'Most bought',
      `${Intl.NumberFormat('en-GB', { notation: 'compact', maximumFractionDigits: 1 }).format(bought?.transfers_in_event)} buys`,
      'See transfer trends',
      '#market',
      'teal',
    )
    const change =
      price &&
      feature(
        price,
        'Price change',
        `${price.cost_change_event > 0 ? '+' : '−'}£${(Math.abs(price.cost_change_event) / 10).toFixed(1)}m this GW`,
        'View player',
        getPlayerRoute(price),
        'orange',
      )
    const news =
      injury &&
      feature(injury, 'Injury news', `${injury.selected_by_percent}% owned`, 'Read FPL update', '#news', 'orange')
    const best =
      current.value &&
      feature(
        review,
        'Top scorer',
        `${review?.event_points} GW points`,
        'Gameweek review',
        '#recap',
        'blue',
        current.value.id,
      )
    const live =
      match &&
      feature(
        leader || {
          id: match.id,
          badge: team(match.team_h)?.code,
          first_name: team(match.team_h)?.short_name,
          second_name: team(match.team_a)?.short_name,
        },
        'Live scores',
        `${team(match.team_h)?.short_name} ${match.team_h_score ?? '–'} : ${match.team_a_score ?? '–'} ${team(match.team_a)?.short_name}`,
        'Follow live scores',
        '#scores',
        'red',
        current.value.id,
      )
    const fallback =
      season &&
      feature(season, 'Season leader', `${season.total_points} points`, 'View player', getPlayerRoute(season), 'blue')
    const priorities = {
      live: [live, best, market],
      review: [best, market, diff],
      deadline: [captain, news, diff],
      market: [captain, diff, market, change],
    }
    return [...new Set([...priorities[phase.value], captain, diff, market, change, fallback].filter(Boolean))].slice(
      0,
      phase.value === 'market' && change ? 4 : 3,
    )
  })
  return { features, scorecard }
}
