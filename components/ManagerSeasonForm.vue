<script setup>
const props = defineProps({ manager: { type: Object, required: true } })
const { data, status, refresh } = useFetch(`/api/managers/${props.manager.id}/history`, {
  server: false, lazy: true, retry: 0, timeout: 12000,
})
// The two FPL feeds can update at different times during a gameweek.
const weeks = computed(() => {
  const { current_event, summary_event_points, summary_overall_rank } = props.manager
  return (data.value ?? []).filter(row => row.week <= current_event).map(row =>
    row.week === current_event
      ? { ...row, points: summary_event_points ?? row.points, rank: summary_overall_rank ?? row.rank }
      : row)
})
const selection = ref(null)
const index = computed(() => selection.value ?? weeks.value.length - 1)
const selected = computed(() => weeks.value[index.value])
const movement = computed(() => {
  const previous = weeks.value[index.value - 1]
  if (!previous?.rank || !selected.value?.rank || previous.week !== selected.value.week - 1) return null
  return previous.rank - selected.value.rank
})
const windowStart = ref(null)
const start = computed(() => windowStart.value ?? Math.max(0, weeks.value.length - 7))
const visible = computed(() => weeks.value.slice(start.value, start.value + 7))
const peak = computed(() => Math.max(1, ...weeks.value.map(row => row.points ?? 0)))
const chart = ref(null)
function step(next, focus = false) {
  selection.value = Math.max(0, Math.min(next, weeks.value.length - 1))
  windowStart.value = Math.min(index.value, Math.max(start.value, index.value - 6))
  if (focus) nextTick(() => chart.value?.querySelector('[aria-pressed="true"]')?.focus({ preventScroll: true }))
}
</script>

<template>
  <section aria-labelledby="season-form" class="flex min-h-64 min-w-0 flex-col justify-center bg-[#101f3a] px-4 py-4 sm:px-6">
    <div class="flex items-center justify-between gap-2">
      <h2 id="season-form" class="workspace-title">Gameweek points</h2>
      <div v-if="selected" class="flex gap-1">
        <button v-for="direction in [-1, 1]" :key="direction" type="button"
          class="grid size-10 place-items-center rounded-full border border-white/20 hover:bg-white/10 disabled:opacity-30"
          :aria-label="direction < 0 ? 'Previous gameweek' : 'Next gameweek'"
          :disabled="!weeks[index + direction]" @click="step(index + direction)">
          <UIcon :name="direction < 0 ? 'i-lucide-chevron-left' : 'i-lucide-chevron-right'" />
        </button>
      </div>
    </div>
    <div v-if="status === 'error'" role="status" class="mt-4 space-y-3">
      <p>Gameweek history could not load.</p>
      <UButton variant="soft" @click="refresh()">Retry history</UButton>
    </div>
    <div v-else-if="status !== 'success'" role="status" class="mt-4">
      <span class="sr-only">Loading gameweek points</span><USkeleton class="h-36 w-full motion-reduce:animate-none" />
    </div>
    <p v-else-if="!selected" class="mt-3 text-stone-400">No gameweek scores published yet.</p>
    <template v-else>
      <div ref="chart" class="mt-2 grid grid-cols-7 gap-1 text-xs tabular-nums" role="group" aria-label="Gameweek scores"
        @keydown.left.prevent="step(index - 1, true)" @keydown.right.prevent="step(index + 1, true)"
        @keydown.home.prevent="step(0, true)" @keydown.end.prevent="step(weeks.length - 1, true)">
        <button v-for="(row, i) in visible" :key="row.week" type="button"
          class="group flex h-28 min-w-0 flex-col items-center justify-end gap-1 font-bold aria-pressed:text-primary"
          :aria-label="`GW ${row.week}, ${row.points == null ? 'points unavailable' : `${row.points} points`}`"
          :aria-pressed="row === selected" :tabindex="row === selected ? 0 : -1" @click="step(start + i)">
          {{ row.points ?? '—' }}
          <span class="w-3/4 max-w-9 rounded-t-sm bg-[#6495ff] group-hover:bg-white group-aria-pressed:bg-primary motion-safe:transition-colors"
            :style="{ height: `${Math.max(0, row.points ?? 0) / peak * 70}px` }" />
          <span class="w-full border-t border-white/20 pt-1 font-medium">GW{{ row.week }}</span>
        </button>
      </div>
      <div aria-live="polite" aria-atomic="true" class="mt-4 text-xs leading-5 tabular-nums text-stone-400 sm:text-sm">
        <p><strong class="text-white">GW {{ selected.week }}</strong> · Overall rank <b class="text-white">{{ selected.rank?.toLocaleString('en-GB') ?? '—' }}</b>
          <span v-if="movement !== null" class="ml-1 inline-block" :class="movement > 0 ? 'text-[#57edbf]' : movement < 0 ? 'text-[#ff9087]' : ''">
            <span v-if="movement" class="sr-only">{{ movement > 0 ? 'Up' : 'Down' }}</span>
            <span v-if="movement" aria-hidden="true">{{ movement > 0 ? '↑' : '↓' }}</span>
            {{ movement ? Math.abs(movement).toLocaleString('en-GB') : 'Unchanged' }}
          </span>
        </p>
        <p>Bench points <b class="text-white">{{ selected.bench ?? '—' }}</b> · Transfers <b class="text-white">{{ selected.transfers ?? '—' }}</b> · Hit <b class="text-white">{{ selected.cost == null ? '—' : selected.cost ? `−${selected.cost}` : 0 }}</b></p>
      </div>
    </template>
  </section>
</template>
