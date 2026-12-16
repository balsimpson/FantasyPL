<template>
  <div class="relative min-h-screen text-stone-50">
    <main id="main-content" class="site-content-rail flex w-full flex-col gap-8 sm:gap-12">
      <h1 class="sr-only">FPL player stats and fixtures</h1>
      <section v-if="bootstrapFailed" class="space-y-4 py-10" role="status">
        <h2 class="text-xl font-semibold text-white">FPL data is taking longer than usual</h2>
        <p class="text-sm text-stone-300">
          The latest player stats are temporarily unavailable. Please try again in a moment.
        </p>
        <UButton color="neutral" variant="outline" @click="retryBootstrap">Try again</UButton>
      </section>
      <template v-else>
        <div class="-mx-4 sm:-mx-6 lg:-mx-8">
          <MatchdayHero :features="features" />
          <HomeDeadlinePanel
            class="deadline-strip"
            :deadline="nextGameweek?.deadline_time"
            :gameweek="nextGameweek?.id"
            :loading="bootstrapPending"
            :error="bootstrapFailed"
            @expired="retryBootstrap"
          />
        </div>
        <section v-if="scorecard?.leaders.length || liveMatches.length" id="scores">
          <h2 class="match-heading">Live scores · GW{{ scorecard.week }}</h2>
          <p v-for="m in liveMatches" :key="m.id" class="mt-3 text-lg font-bold">
            {{ teamName(m.team_h) }}
            <strong class="mx-2 text-primary">{{ m.team_h_score ?? '–' }} : {{ m.team_a_score ?? '–' }}</strong>
            {{ teamName(m.team_a) }}
          </p>
          <NuxtLink
            v-for="p in scorecard.leaders"
            :key="p.id"
            :to="getPlayerRoute(p)"
            class="mt-3 block hover:text-primary"
            >{{ p.web_name }} · {{ p.points }} GW pts · {{ p.bonus ?? '–' }} bonus · {{ p.bps ?? '–' }} BPS</NuxtLink
          >
          <small>Provisional FPL figures · {{ new Date(scorecard.asOf).toUTCString() }}</small>
        </section>
        <section v-if="news" id="news">
          <h2 class="match-heading">Injury news</h2>
          <NuxtLink class="mt-3 block hover:text-primary" :to="getPlayerRoute(news.player)"
            >{{ news.player.web_name }} · {{ news.player.news }} →</NuxtLink
          >
        </section>

        <HomeCaptainPicks
          :players="bootstrap?.elements || []"
          :teams="bootstrap?.teams || []"
          :loading="bootstrapPending"
          :error="bootstrapFailed"
          :gameweek="nextGameweek?.id"
          @retry="retryBootstrap"
        />
      </template>

      <HomeTeamPlanner id="planner" :gameweek="nextGameweek?.id" :players="captainPicks.slice(0, 3)" />

      <div v-if="!bootstrapFailed" ref="recommendationsTarget" class="grid min-w-0 gap-8 sm:gap-12">
        <LazyHomeTransferTargets
          :players="recommendationPlayers"
          :teams="bootstrap?.teams || []"
          :fixtures="fixturesList"
          :gameweeks="shortlistGameweeks"
          :fixtures-available="hasFixtures"
          :fixtures-loading="fixturesPending && !hasFixtures"
          :snapshot="buyRecommendationData?.snapshot"
          :generated-at="buyRecommendationData?.generatedAt"
          :source="buyRecommendationData?.source"
          :loading="bootstrapPending || catalogPending || buysPending"
          :error="bootstrapFailed || Boolean(buyRecommendationError) || (catalogFailed && !buySnapshotIdeas.length)"
          @retry="retryBuyRecommendations"
        />

        <LazyHomeTradeRecommendations
          :players="recommendationPlayers"
          :teams="bootstrap?.teams || []"
          :gameweeks="shortlistGameweeks"
          :snapshot="tradeRecommendationData?.snapshot"
          :generated-at="tradeRecommendationData?.generatedAt"
          :loading="bootstrapPending || catalogPending || tradesPending"
          :error="bootstrapFailed || Boolean(tradeRecommendationError) || (catalogFailed && !tradeSnapshotIdeas.length)"
          @retry="retryTradeRecommendations"
        />
        <HomePlayerTrends
          :gameweek="nextGameweek?.id"
          :players="bootstrap?.elements || []"
          :teams="bootstrap?.teams || []"
          :loading="bootstrapPending"
          :error="bootstrapFailed"
          @retry="retryBootstrap"
        />

        <HomeFixtureList
          id="matches"
          :fixtures="fixturesList"
          :teams="bootstrap?.teams || []"
          :gameweeks="shortlistGameweeks"
          :loading="bootstrapPending || fixturesPending"
          :error="fixturesFailed"
          @retry="refreshFixtures"
        />
      </div>
      <GameweekEdit />
      <GameWeekCardNew v-if="recapGameweek" id="recap" :gameweek="recapGameweek" :teams="bootstrap?.teams || []" />
      <p v-if="bootstrap?.fetchedAt" class="text-xs text-stone-400">
        FPL data updated <time :datetime="bootstrap.fetchedAt">{{ new Date(bootstrap.fetchedAt).toUTCString() }}</time>
      </p>
    </main>
  </div>
</template>

<script setup>
import HomeTeamPlanner from '~/components/HomeTeamPlanner.vue'
import { getPlayerRoute } from '~/composables/usePlayerRoute'
import { useHomepageRecommendations } from '~/composables/useHomepageRecommendations'
import { getHomepageCaptainPicks, getShortlistGameweeks } from '~/utils/homepage-shortlist'
import { getJsonLdScript, getOrganizationSchema, getWebsiteSchema } from '~/utils/structured-data'
import { getPublicSiteOrigin } from '~/utils/site-url'

definePageMeta({
  keepalive: true,
})

const canonicalUrl = useCanonicalUrl()
const siteOrigin = getPublicSiteOrigin(useRuntimeConfig().public.SITE_URL)

useHead({
  link: [{ rel: 'canonical', href: canonicalUrl }],
  script: [
    getJsonLdScript({
      '@graph': [getWebsiteSchema(siteOrigin), getOrganizationSchema(siteOrigin)],
    }),
  ],
})

useSeoMeta({
  title: 'FPL Player Stats, Fixtures & Transfer Trends',
  description:
    'Find your next FPL player. Compare prices, form, ownership and upcoming fixtures, then save your shortlist before the next gameweek deadline.',
  ogTitle: 'Make your next transfer count | SportSync',
  ogDescription:
    'Find your next FPL player. Compare prices, form, ownership and upcoming fixtures, then save your shortlist before the next gameweek deadline.',
  ogUrl: canonicalUrl,
  twitterTitle: 'Make your next transfer count | SportSync',
  twitterDescription:
    'Find your next FPL player. Compare prices, form, ownership and upcoming fixtures, then save your shortlist before the next gameweek deadline.',
})

const { request: bootstrapRequest, pending: bootstrapPending, failed: bootstrapFailed } = useHomepageBootstrap()
await bootstrapRequest
const { data: bootstrap, refresh: refreshBootstrap } = bootstrapRequest
if (import.meta.server && bootstrapRequest.error.value && !Array.isArray(bootstrap.value?.elements)) {
  setResponseStatus(502)
}

const captainPicks = computed(() => getHomepageCaptainPicks(bootstrap.value?.elements || []).captains)
const { features, scorecard } = useMatchday(bootstrap, refreshBootstrap)
const news = computed(() => features.value.find((f) => f.title === 'Injury news'))
const liveMatches = computed(
  () => scorecard.value?.matches.filter((m) => m.started && !m.finished && !m.finished_provisional) || [],
)
const teamName = (id) => bootstrap.value?.teams.find((t) => t.id === id)?.name

useHead(() => {
  const player = features.value[0]?.player
  return {
    link: player?.code
      ? [
          {
            rel: 'preload',
            as: 'image',
            fetchpriority: 'high',
            href: `https://resources.premierleague.com/premierleague25/photos/players/110x140/${player.code}.png`,
          },
        ]
      : [],
  }
})

const {
  target: recommendationsTarget,
  recommendationPlayers,
  catalogPending,
  catalogFailed,
  fixtureData,
  fixturesStatus,
  fixturesRequestError,
  refreshFixtures,
  tradeRecommendationData,
  tradeRecommendationError,
  tradesPending,
  retryTradeRecommendations,
  buyRecommendationData,
  buyRecommendationError,
  buysPending,
  retryBuyRecommendations,
} = useHomepageRecommendations()

// The stored daily reviews carry their own player objects, so a failed shared
// catalogue must not blank a section that already has reviewed picks to show.
const buySnapshotIdeas = computed(() =>
  Array.isArray(buyRecommendationData.value?.snapshot?.ideas) ? buyRecommendationData.value.snapshot.ideas : [])
const tradeSnapshotIdeas = computed(() =>
  Array.isArray(tradeRecommendationData.value?.snapshot?.ideas) ? tradeRecommendationData.value.snapshot.ideas : [])

const hasFixtures = computed(() => Array.isArray(fixtureData.value?.fixtures))
const fixturesPending = computed(() => fixturesStatus.value === 'idle' || fixturesStatus.value === 'pending')
const fixturesList = computed(() => (hasFixtures.value ? fixtureData.value.fixtures : []))
const fixturesFailed = computed(
  () => !fixturesPending.value && !hasFixtures.value && Boolean(fixturesRequestError.value || fixtureData.value),
)
const shortlistGameweeks = computed(() => getShortlistGameweeks(bootstrap.value?.events || []))

const nextGameweek = computed(() => {
  if (!Array.isArray(bootstrap.value?.events)) return null
  return bootstrap.value.events.find((event) => event.is_next) || null
})

const recapGameweek = computed(() => {
  const events = Array.isArray(bootstrap.value?.events) ? bootstrap.value.events : []
  const event = events.find((item) => item.is_current) || [...events].reverse().find((item) => item.finished)

  if (!event) return null

  const captainedPlayer = getPlayerInfo(event.most_captained, bootstrap.value)
  const viceCaptainedPlayer = getPlayerInfo(event.most_vice_captained, bootstrap.value)
  const playerLabel = (player) => {
    if (!player) return null
    return `${player.first_name || ''} ${player.second_name || player.web_name || ''}`.trim()
  }

  return {
    ...event,
    mostCaptained: playerLabel(captainedPlayer),
    mostViceCaptained: playerLabel(viceCaptainedPlayer),
    captainedPlayer,
    viceCaptainedPlayer,
  }
})

const retryBootstrap = async () => {
  await Promise.all([refreshBootstrap(), refreshFixtures()])
}
</script>

<style scoped>
.deadline-strip {
  border-radius: 0;
  border-width: 0 0 1px;
  padding: 1rem 4%;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 0.75rem;
  flex-wrap: wrap;
}
.deadline-strip :deep(> div:first-child) {
  flex: 1;
  min-width: min(100%, 22rem);
  max-width: 38rem;
  flex-direction: row;
  align-items: center;
}
.deadline-strip :deep(> div:last-child) {
  margin: 0;
  padding: 0;
  border: 0;
}
@media (min-width: 960px) {
  .deadline-strip :deep(h2),
  .deadline-strip :deep(time),
  .deadline-strip :deep(h3) {
    font-size: 1rem;
  }
  .deadline-strip :deep(dt) {
    font-size: 0.75rem;
  }
  .deadline-strip :deep(dd) {
    font-size: 1.35rem;
  }
}
</style>
