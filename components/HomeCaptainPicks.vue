<template>
  <div
    v-if="loading"
    :class="CAROUSEL_WIDE_COLUMNS"
    class="grid min-w-0 grid-flow-col gap-4 overflow-hidden"
    role="status"
    aria-label="Loading captain picks"
  >
    <USkeleton v-for="index in 3" :key="index" class="h-64 rounded-xl" />
  </div>

  <div v-else-if="error" class="flex flex-wrap items-center justify-between gap-3 py-4" role="alert">
    <p class="text-sm text-stone-300">Captain and differential picks could not be loaded.</p>
    <UButton color="neutral" variant="outline" @click="$emit('retry')">Try again</UButton>
  </div>

  <div v-else id="picks" class="grid gap-6">
    <section v-for="(list, group) in [picks.captains, picks.viceCaptains]" :key="group">
      <header class="mb-4 flex flex-wrap items-baseline justify-between gap-2">
        <h2 class="match-heading">{{ group ? 'Vice-captain' : 'Captain' }} picks</h2>
        <p class="text-xs text-stone-400 sm:text-base">
          Expected points <template v-if="gameweek">· GW{{ gameweek }}</template>
        </p>
      </header>
      <ol v-if="list.length" class="grid grid-cols-2 gap-3 sm:grid-cols-4 sm:gap-5">
        <li v-for="(player, i) in list" :key="player.id" class="min-w-0">
          <NuxtLink
            :to="getPlayerRoute(player)"
            class="group flex h-full flex-col overflow-hidden rounded-xl bg-[#12213e] hover:text-primary"
          >
            <div class="kit" :style="{ '--club': getInstagramClubTheme(getTeam(player)?.code).primary }">
              <span aria-hidden="true">0{{ i + 1 + group * 4 }}</span>
              <PlayerPortrait :player="player" hover />
              <PlayerDisciplineBadges
                :yellow-cards="player.yellow_cards"
                :red-cards="player.red_cards"
                compact
                class="absolute right-2 top-2"
              />
            </div>
            <div class="flex grow flex-col p-3 lg:p-5">
              <div class="flex flex-wrap items-center gap-2">
                <strong class="text-lg leading-tight [overflow-wrap:anywhere] lg:text-2xl">{{ player.web_name }}</strong
                ><PlayerAge :player="player" compact />
              </div>
              <p class="mt-1 mb-3 text-xs text-stone-400 lg:text-base">
                {{ getTeam(player)?.name }} · {{ ['', 'GKP', 'DEF', 'MID', 'FWD'][player.element_type] }}
              </p>
              <div class="mt-auto flex justify-between border-t border-white/10 pt-2 text-sm lg:text-xl">
                <b class="text-primary">{{ player.ep_next }} pts</b> £{{ (player.now_cost / 10).toFixed(1) }}m
              </div>
            </div>
          </NuxtLink>
        </li>
      </ol>
      <p v-else class="text-stone-400">No further FPL expected points are available.</p>
    </section>
  </div>
</template>

<script setup lang="ts">
import { getPlayerRoute } from '~/composables/usePlayerRoute'
import { getInstagramClubTheme } from '~/utils/instagram-designs'
import { CAROUSEL_WIDE_COLUMNS } from '~/utils/carousel-layout'
import { getHomepageCaptainPicks, type ShortlistPlayer } from '~/utils/homepage-shortlist'

const props = withDefaults(
  defineProps<{
    players: ShortlistPlayer[]
    teams: Record<string, any>[]
    loading?: boolean
    error?: boolean
    gameweek?: number
  }>(),
  { loading: false, error: false },
)

defineEmits(['retry'])

const picks = computed(() => getHomepageCaptainPicks(props.players))
const getTeam = (player: ShortlistPlayer) => props.teams.find((team) => team.id === player.team)
</script>
<style scoped>
.kit {
  position: relative;
  display: grid;
  place-items: center;
  aspect-ratio: 1.4;
  overflow: hidden;
  background: linear-gradient(120deg, #10203d, var(--club));
  container-type: inline-size;
}
.kit > span:first-child {
  position: absolute;
  top: -5%;
  left: 3%;
  color: #fff2;
  font: 400 62cqw/1.2 var(--match-face);
}
</style>
