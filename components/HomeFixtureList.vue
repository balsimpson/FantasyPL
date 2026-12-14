<template>
  <section aria-labelledby="fixtures-title" class="grid w-full min-w-0 gap-4">
    <header class="flex items-end border-b border-white/10 pb-4">
      <div>
        <h2 id="fixtures-title" class="text-2xl font-black tracking-tight text-white sm:text-3xl">Upcoming fixtures</h2>
      </div>
    </header>
    <USkeleton v-if="loading" class="h-64 w-full rounded-xl" />
    <div v-else-if="error" class="flex flex-wrap items-center justify-between gap-3 py-4">
      <p class="text-sm text-stone-300">Fixture data is unavailable right now.</p>
      <UButton color="neutral" variant="outline" @click="$emit('retry')">Try again</UButton>
    </div>
    <p v-else-if="!gameweeks.length" class="text-sm text-stone-300">No upcoming gameweeks are currently published.</p>
    <p v-else-if="!upcomingFixtures.length" class="text-sm text-stone-300">
      No fixtures are currently scheduled in the upcoming gameweeks.
    </p>
    <ul v-else class="divide-y divide-white/10 border-b border-white/10">
      <li v-for="match in upcomingFixtures" :key="match.id" class="game">
        <span class="text-right"
          >{{ match.homeTeam
          }}<small :class="difficultyClass(match.homeDifficulty)"
            >{{ difficultyLabel(match.homeDifficulty) }} · {{ match.homeDifficulty ?? '–' }}/5</small
          ></span
        >
        <img v-if="match.homeCode" :src="crestUrl(match.homeCode)" alt="" loading="lazy" /><span v-else />
        <div class="text-center text-primary">
          <small>GW{{ match.gameweek }}</small>
          <ClientOnly
            ><time v-if="match.kickoff" :datetime="match.kickoff">{{ formatKickoff(match.kickoff) }}</time
            ><span v-else>TBC</span><template #fallback>Kickoff</template></ClientOnly
          >
        </div>
        <img v-if="match.awayCode" :src="crestUrl(match.awayCode)" alt="" loading="lazy" /><span v-else />
        <span
          >{{ match.awayTeam
          }}<small :class="difficultyClass(match.awayDifficulty)"
            >{{ difficultyLabel(match.awayDifficulty) }} · {{ match.awayDifficulty ?? '–' }}/5</small
          ></span
        >
      </li>
    </ul>
    <p v-if="!loading && !error && gameweeks.length" class="text-xs leading-5 text-stone-400">
      Fixture difficulty runs from 1 (easiest) to 5 (hardest). Kickoff times use your local time.
    </p>
  </section>
</template>

<script setup lang="ts">
import { getUpcomingFixtureMatches, type ShortlistFixture } from '~/utils/homepage-shortlist'
const props = withDefaults(
  defineProps<{
    fixtures: ShortlistFixture[]
    teams: Record<string, any>[]
    gameweeks: number[]
    loading?: boolean
    error?: boolean
  }>(),
  { loading: false, error: false },
)
defineEmits(['retry'])
const upcomingFixtures = computed(() => getUpcomingFixtureMatches(props.gameweeks, props.fixtures, props.teams))
const crestUrl = (code: number) => `https://resources.premierleague.com/premierleague/badges/t${code}.png`
const formatKickoff = (value: string) => {
  const date = new Date(value)
  return Number.isNaN(date.getTime())
    ? 'Kickoff TBC'
    : new Intl.DateTimeFormat(undefined, {
        weekday: 'short',
        day: 'numeric',
        month: 'short',
        hour: '2-digit',
        minute: '2-digit',
        hour12: false,
      }).format(date)
}
const difficultyClass = (value: number | null) =>
  value === null ? 'text-stone-500' : value <= 2 ? 'text-lime-200' : value >= 4 ? 'text-rose-200' : 'text-amber-100'
const difficultyLabel = (value: number | null) =>
  value === null ? 'Difficulty TBC' : value <= 2 ? 'Easier' : value >= 4 ? 'Harder' : 'Medium'
</script>
<style scoped>
.game {
  display: grid;
  grid-template-columns: 1fr clamp(20px, 4vw, 44px) 26% clamp(20px, 4vw, 44px) 1fr;
  align-items: center;
  gap: 2%;
  padding: 1em 0;
  font-size: clamp(0.8rem, 1.7vw, 1.35rem);
  font-weight: 700;
  overflow-wrap: anywhere;
}
small {
  display: block;
  font-size: 0.78em;
  font-weight: 500;
}
</style>
