<template>
  <section aria-labelledby="manager-planner-title" class="min-w-0 space-y-3">
    <header class="flex items-center justify-between gap-2">
      <h2 id="manager-planner-title" class="match-heading">Fixture planner</h2>
      <span class="text-right text-xs text-stone-400">Based on GW {{ publishedGameweek }} squad</span>
    </header>
    <div v-if="pending && !plans.length" role="status"><USkeleton class="h-20 w-full rounded-xl" /><span class="sr-only">Loading fixtures</span></div>
    <div v-else-if="error" class="space-y-2">
      <p class="text-sm text-stone-300">Fixtures could not load.</p>
      <UButton color="neutral" variant="outline" icon="i-lucide-refresh-cw" :loading="pending" @click="$emit('retry')">Retry fixtures</UButton>
    </div>
    <p v-else-if="!gameweeks.length" class="text-sm text-stone-400">No upcoming gameweeks.</p>
    <template v-else-if="selectedPlan">
      <div class="flex min-w-0 gap-1 sm:gap-2" role="group" aria-label="Choose a gameweek to preview on the pitch">
        <button v-for="plan in plans" :key="plan.gameweek" type="button"
          class="min-w-0 flex-1 rounded-md border-b-3 px-1 py-2 text-center motion-safe:transition-colors sm:px-3 sm:py-3 sm:text-left"
          :class="selectedPlan.gameweek === plan.gameweek ? 'border-primary bg-[#244fdc] text-white' : 'border-transparent bg-[#12213e] text-stone-300 hover:bg-[#283958]'"
          :aria-pressed="selectedPlan.gameweek === plan.gameweek" :aria-label="`Preview GW ${plan.gameweek}. ${plan.hardFixtures} tough matchups. ${plan.rotations} lineup changes.`" @click="$emit('select', plan.gameweek)">
          <span class="block text-xs font-black sm:text-base">GW {{ plan.gameweek }}</span>
          <span class="my-2 flex h-2 gap-px sm:gap-0.5" aria-hidden="true"><span v-for="(tone, index) in weekBands[plan.gameweek] || []" :key="index" class="min-w-0 flex-1" :class="bandColors[tone]" /></span>
          <span class="block text-[0.65rem] sm:text-xs">{{ plan.hardFixtures }} tough<span class="hidden md:inline"> · {{ plan.canPreview ? `${plan.rotations} ${plan.rotations === 1 ? 'change' : 'changes'}` : 'Review squad' }}</span></span>
        </button>
      </div>
      <div class="flex flex-wrap items-center justify-between gap-x-3 text-xs">
        <p class="flex flex-wrap gap-x-3 text-stone-400">
          <span v-for="(label, i) in ['Easy', 'Mixed / moderate', 'Tough', 'Blank', 'Unrated']" v-show="i < 3 || Object.values(weekBands).some(bands => bands.includes(i))" :key="label" class="flex items-center gap-1.5"><i class="size-2" :class="bandColors[i]" />{{ label }}</span>
        </p>
        <div class="flex flex-wrap gap-x-4 font-semibold text-primary">
          <button type="button" class="flex min-h-10 items-center gap-1 hover:underline" :aria-expanded="fixturesOpen" aria-controls="manager-upcoming-fixtures" @click="fixturesOpen = !fixturesOpen">
            GW {{ selectedPlan.gameweek }} fixtures
            <UIcon name="i-lucide-chevron-down" class="size-4 motion-safe:transition-transform" :class="{ 'rotate-180': fixturesOpen }" />
          </button>
          <button v-if="gameweeks.length > 1" type="button" class="min-h-10 hover:underline" @click="tableOpen = true">Compare {{ gameweeks.length }} weeks</button>
        </div>
      </div>
      <ManagerUpcomingFixtures :gameweek="selectedPlan.gameweek" :rows="rows" :expanded="fixturesOpen" />
      <UModal v-model:open="tableOpen" title="Squad fixtures" :description="`GW ${gameweeks[0]}–${gameweeks.at(-1)}`" :ui="{ content: 'max-w-5xl bg-[#12213e] divide-white/10 ring-white/10', title: 'text-white', description: 'text-stone-400', overlay: 'bg-black/70', close: 'bg-transparent text-stone-300 hover:bg-lime-300/10 hover:text-lime-200 focus-visible:bg-lime-300/10 focus-visible:outline-2 focus-visible:outline-lime-300' }">
        <template #body>
      <div id="manager-fixture-table" class="min-w-0 space-y-3">
        <p class="text-xs leading-5 text-stone-400">Scroll across to compare gameweeks. Difficulty runs from 1, easiest, to 5, hardest.</p>
        <div tabindex="0" role="region" aria-label="Upcoming squad fixtures" class="max-h-[36rem] overflow-auto rounded-xl border border-white/10 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-lime-300">
          <table class="w-full min-w-[52rem] border-separate border-spacing-0 text-left text-xs">
            <caption class="sr-only">Published squad players, upcoming opponents and official fixture difficulty.</caption>
            <thead>
              <tr>
                <th scope="col" class="sticky left-0 top-0 z-30 w-44 border-b border-white/10 bg-[#12213e] p-3 font-semibold text-stone-300">Player</th>
                <th v-for="week in gameweeks" :key="week" scope="col" class="sticky top-0 z-20 border-b border-white/10 bg-[#12213e] p-3">
                  <button type="button" class="rounded px-1 py-1 font-semibold hover:text-lime-200 focus-visible:outline-2 focus-visible:outline-lime-300" :class="selectedPlan.gameweek === week ? 'text-lime-300' : 'text-stone-300'" :aria-label="`Preview GW ${week} on the pitch`" @click="$emit('select', week)">GW {{ week }}</button>
                </th>
                <th scope="col" class="sticky top-0 z-20 border-b border-white/10 bg-[#12213e] p-3 font-semibold text-stone-300">Run average</th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="row in rows" :key="row.pick.element.id">
                <th scope="row" class="sticky left-0 z-10 border-b border-white/5 bg-[#12213e] p-3 align-top font-normal">
                  <NuxtLink :to="getPlayerRoute(row.pick.element)" class="block font-semibold leading-5 text-white hover:text-lime-200 focus-visible:outline-2 focus-visible:outline-lime-300 [overflow-wrap:anywhere]">{{ plannerPlayerName(row.pick.element) }}</NuxtLink>
                  <span class="mt-1 block text-[0.65rem] leading-4 text-stone-400">{{ row.pick.element_type }} · {{ row.pick.position > 11 ? 'Bench' : 'Starting XI' }}</span>
                </th>
                <td v-for="week in row.run" :key="week.gameweek" class="border-b border-white/5 p-2 align-top" :class="selectedPlan.gameweek === week.gameweek ? 'bg-white/[0.03]' : ''">
                  <p v-if="!week.matches.length" class="p-1 leading-5 text-stone-400">No scheduled match</p>
                  <ul v-else class="space-y-1">
                    <li v-for="match in week.matches" :key="match.id" class="rounded-md px-2 py-1.5" :class="difficultyClass(match.difficulty)" :title="`${match.opponent}, ${match.venue.toLowerCase()}. ${match.difficulty === null ? 'Difficulty unavailable' : `Difficulty ${match.difficulty} out of 5`}.`">
                      <span class="flex items-center justify-between gap-2 font-semibold leading-4"><span>{{ match.shortName }}</span><span class="tabular-nums">{{ match.difficulty === null ? '—' : match.difficulty }}<span class="sr-only"> out of 5 difficulty</span></span></span>
                      <span class="mt-0.5 block text-[0.65rem] opacity-80">{{ match.venue }}</span>
                    </li>
                  </ul>
                </td>
                <td class="border-b border-white/5 p-3 align-top tabular-nums text-stone-300">
                  {{ row.summary.averageDifficulty === null ? 'Unrated' : `${row.summary.averageDifficulty.toFixed(1)}/5` }}
                  <span class="mt-1 block text-[0.65rem] leading-4 text-stone-400">{{ row.summary.matches }} matches<span v-if="row.summary.blanks"> · {{ row.summary.blanks }} without a fixture</span></span>
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>
        </template>
      </UModal>
    </template>
  </section>
</template>

<script setup>
import { getPlayerRoute } from '~/composables/usePlayerRoute';
import { plannerPlayerName } from '~/utils/manager-planner';
const props = defineProps({
  publishedGameweek: { type: Number, required: true }, gameweeks: { type: Array, default: () => [] },
  plans: { type: Array, default: () => [] }, rows: { type: Array, default: () => [] }, selectedPlan: { type: Object, default: null },
  pending: { type: Boolean, default: false }, error: { type: [Boolean, Object], default: false },
});
defineEmits(['select', 'retry']);
const tableOpen = ref(false);
const fixturesOpen = ref(false);
const bandColors = ['bg-[#57edbf]', 'bg-amber-200', 'bg-[#ff9087]', 'bg-stone-500', 'bg-sky-300'];
const weekBands = computed(() => Object.fromEntries(props.plans.map((plan) => [plan.gameweek,
  props.rows.filter((row) => Number(row.pick.position) <= 11).map((row) => {
    const matches = row.run.find((week) => week.gameweek === plan.gameweek)?.matches ?? [];
    if (!matches.length) return 3;
    if (matches.some((match) => match.difficulty === null)) return 4;
    if (matches.every((match) => match.difficulty <= 2)) return 0;
    return matches.every((match) => match.difficulty >= 4) ? 2 : 1;
  }).sort((a, b) => a - b),
])));
const difficultyClass = (difficulty) => difficulty === null ? 'bg-white/5 text-stone-300' : difficulty <= 2 ? 'bg-lime-300/10 text-lime-200' : difficulty === 3 ? 'bg-amber-200/10 text-amber-100' : 'bg-rose-300/10 text-rose-200';
</script>
