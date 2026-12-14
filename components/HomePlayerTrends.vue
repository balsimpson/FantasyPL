<template>
  <div v-if="loading" class="grid min-w-0 gap-6 lg:grid-cols-3" role="status" aria-label="Loading player trends">
    <USkeleton v-for="index in 3" :key="index" class="h-72 rounded-xl" />
  </div>

  <div v-else-if="error" class="flex flex-wrap items-center justify-between gap-3 py-4" role="alert">
    <p class="text-sm text-stone-300">Player trend rankings could not be loaded.</p>
    <UButton color="neutral" variant="outline" @click="$emit('retry')">Try again</UButton>
  </div>

  <section v-else id="market" class="min-w-0">
    <header class="mb-5 flex items-center justify-between gap-2">
      <h2 class="match-heading">Transfer trends</h2>
      <span v-if="gameweek" class="text-stone-400">GW{{ gameweek }}</span>
    </header>
    <div class="grid gap-7 md:grid-cols-2">
      <section
        v-for="item in sections"
        :key="item.id"
        :id="item.id"
        :class="item.id === 'diff' ? 'md:col-span-2' : item.id === 'most-sold' ? 'sales' : 'buys'"
      >
        <header class="flex flex-wrap items-center justify-between gap-2 border-b border-white/15 pb-3">
          <h2 v-if="item.id === 'diff'" class="match-heading">Differentials</h2>
          <h3 v-else class="text-xl font-bold">{{ item.title }}</h3>
          <span v-if="item.id === 'diff'" class="text-sm text-stone-400">Up to 10% ownership</span>
        </header>
        <ul v-if="item.players.length" class="divide-y divide-white/10" :aria-label="item.title">
          <HomePlayerDiscoveryRow
            v-for="(player, index) in item.players"
            :key="player.id"
            :player="player"
            :team="getTeam(player)"
            :rank="index + 1"
            compact
            :show-availability="item.id === 'most-sold'"
            :metric-label="item.metricLabel"
            :metric-value="formatMetric(player, item.metricKey)"
            :metric-title="formatExactMetric(player, item.metricKey)"
          />
        </ul>
        <p v-else class="py-4 text-sm text-stone-400">{{ emptyMessage(item) }}</p>
      </section>
    </div>
  </section>
</template>

<script setup lang="ts">
import { getHomepagePlayerTrendSections, type ShortlistPlayer } from '~/utils/homepage-shortlist'
import { compactInstagramNumber } from '~/utils/instagram-designs'

const props = withDefaults(
  defineProps<{
    players: ShortlistPlayer[]
    teams: Record<string, any>[]
    gameweek?: number
    loading?: boolean
    error?: boolean
  }>(),
  { loading: false, error: false },
)

defineEmits(['retry'])

const rankedPlayers = computed(() => getHomepagePlayerTrendSections(props.players))
const sections = computed(() => [
  {
    id: 'most-bought',
    title: '↑ Most bought',
    metricKey: 'transfers_in_event',
    metricLabel: 'transfers in',
    players: rankedPlayers.value.mostBought,
  },
  {
    id: 'most-sold',
    title: '↓ Most sold',
    metricKey: 'transfers_out_event',
    metricLabel: 'transfers out',
    players: rankedPlayers.value.mostSold,
  },
  {
    id: 'diff',
    title: 'Differentials',
    metricKey: 'selected_by_percent',
    metricLabel: 'owned',
    players: rankedPlayers.value.differentials.slice(0, 4),
  },
])

const getTeam = (player: ShortlistPlayer) => props.teams.find((team) => team.id === player.team) || null

const formatMetric = (player: ShortlistPlayer, key: string) => {
  const value = Number(player[key])
  if (!Number.isFinite(value)) return 'Unavailable'
  if (key === 'selected_by_percent') {
    return `${new Intl.NumberFormat('en-GB', { maximumFractionDigits: 1 }).format(value)}%`
  }
  return compactInstagramNumber(value)
}

const formatExactMetric = (player: ShortlistPlayer, key: string) =>
  new Intl.NumberFormat('en-GB').format(Number(player[key]))

const hasMetricData = (key: string) =>
  props.players.some(
    (player) =>
      player[key] !== null && player[key] !== undefined && player[key] !== '' && Number.isFinite(Number(player[key])),
  )

const emptyMessage = (section: (typeof sections.value)[number]) => {
  if (section.metricKey === 'selected_by_percent')
    return hasMetricData(section.metricKey)
      ? 'No low-owned players with recent form are available.'
      : 'Ownership data is not available right now.'
  return hasMetricData(section.metricKey)
    ? 'No transfers have been recorded in this gameweek yet.'
    : 'Gameweek transfer data is not available right now.'
}
</script>

<style scoped>
.sales {
  --trend: #ff9087;
}
.buys {
  --trend: #57edbf;
}
h3,
section :deep(.text-lime-100) {
  color: var(--trend, var(--match-yellow));
}
</style>
