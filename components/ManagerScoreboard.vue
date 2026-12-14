<script setup>
import { getPlayerRoute } from '~/composables/usePlayerRoute'

const props = defineProps({
  manager: { type: Object, required: true },
  managerName: String,
  squad: Object,
})
const captain = computed(() => props.squad?.startingXI.find(pick => pick.is_captain)?.element)
const stats = computed(() => [
  [props.manager.current_event ? `GW ${props.manager.current_event} points` : 'GW points', props.manager.summary_event_points],
  ['Season points', props.manager.summary_overall_points],
  ['Overall rank', props.manager.summary_overall_rank],
  ['GW rank', props.manager.summary_event_rank],
])
</script>

<template>
  <header class="grid min-w-0 lg:grid-cols-[3fr_2fr]">
    <div class="broadcast relative isolate flex min-h-60 min-w-0 flex-col justify-center overflow-hidden px-4 py-6 sm:px-8">
      <div :class="captain ? 'w-[62%]' : ''">
        <h1 id="manager-title">{{ manager.name }}</h1>
        <p class="mt-2 text-xs font-medium [overflow-wrap:anywhere] sm:text-sm">{{ managerName }} · Team ID {{ manager.id }}</p>
        <dl class="mt-5 grid grid-cols-2 gap-x-2 gap-y-3">
          <div v-for="[label, value] in stats" :key="label" class="first:text-primary">
            <dt class="text-xs font-semibold">{{ label }}</dt>
            <dd>{{ value?.toLocaleString('en-GB') ?? '—' }}</dd>
          </div>
        </dl>
      </div>
      <NuxtLink v-if="captain" :to="getPlayerRoute(captain)" class="group absolute inset-y-0 right-0 flex w-[38%] items-end justify-center focus-visible:-outline-offset-4">
        <span class="absolute inset-x-0 bottom-0 h-[95%]"><PlayerPortrait :player="captain" priority hover /></span>
        <span class="relative z-20 mb-4 flex max-w-[95%] items-center gap-1.5 bg-[#081329] px-2 py-1 text-xs font-bold [overflow-wrap:anywhere] group-hover:text-primary sm:text-sm">
          <span class="grid size-5 shrink-0 place-items-center rounded-full bg-primary text-[#081329]" aria-hidden="true">C</span>
          <span class="sr-only">Published captain:</span>{{ captain.web_name }}
        </span>
      </NuxtLink>
    </div>
    <ManagerSeasonForm v-if="manager.current_event" :key="`${manager.id}-${manager.current_event}`"
      :manager="manager" />
    <p v-else class="grid place-items-center bg-[#101f3a] p-5">Scores appear after your first gameweek.</p>
  </header>
</template>

<style scoped>
.broadcast {
  container-type: inline-size;
  background: linear-gradient(110deg, #10216b 42%, #295aff);
}
.broadcast::before, .broadcast::after {
  content: '';
  position: absolute;
  z-index: -1;
}
.broadcast::before {
  inset: 0 0 0 51%;
  background: repeating-linear-gradient(115deg, transparent 0 44px, #050f3940 44px 51px);
}
.broadcast::after {
  width: 44%;
  right: -3%;
  aspect-ratio: 1;
  border: 1px solid #ffffff65;
  border-radius: 50%;
  outline: 1px solid #ffffff65;
  outline-offset: 10px;
}
#manager-title {
  font: 400 clamp(2rem, 9cqw, 4rem)/1.1 var(--match-face);
  text-transform: uppercase;
  overflow-wrap: anywhere;
}
dd {
  font: 400 clamp(1.1rem, 5.4cqw, 2rem)/1.2 var(--match-face);
  font-variant-numeric: tabular-nums;
  margin-top: 3px;
}
dl > div:nth-child(-n+2) dd { font-size: clamp(1.85rem, 7cqw, 3rem); }
</style>
