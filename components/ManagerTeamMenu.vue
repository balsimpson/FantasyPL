<template>
  <UPopover v-model:open="open" :content="{ align: 'end' }" :ui="{ content: 'w-[min(24rem,calc(100vw-2rem))] overflow-hidden rounded-xl border border-white/20 bg-[#12213e] p-0 text-stone-100 ring-0' }">
    <UButton
      color="neutral"
      variant="ghost"
      icon="i-lucide-users-round"
      trailing-icon="i-lucide-chevron-down"
      aria-label="Teams"
      title="Teams"
      :ui="{ leadingIcon: 'size-4', trailingIcon: 'hidden size-3.5 sm:block' }"
      class="size-8 justify-center gap-0 rounded-sm bg-transparent p-0 text-sm font-medium text-stone-300 transition-colors hover:bg-transparent hover:text-lime-300 sm:h-auto sm:w-auto sm:gap-2 sm:px-1.5 sm:py-2"
    ><span class="hidden sm:inline">Teams</span></UButton>

    <template #content>
      <section v-if="savedManagers.length" aria-labelledby="saved-teams-title" class="border-b border-white/15">
        <div class="grid grid-cols-[minmax(0,1fr)_6rem_2.75rem] items-center gap-2 pb-1 pl-3 pr-11 pt-3 sm:grid-cols-[minmax(0,1fr)_7.5rem_3rem] sm:pl-4">
          <h2 id="saved-teams-title" class="text-sm font-semibold text-stone-200">Saved teams</h2>
          <span class="text-center text-[10px] text-stone-400">Last 3 GWs</span>
          <span class="text-right text-[10px] text-stone-400">Season</span>
        </div>
        <ol class="max-h-80 overflow-y-auto divide-y divide-white/10">
          <li v-for="manager in rankedManagers" :key="manager.id" class="flex items-center">
            <NuxtLink :to="`/manager/${manager.id}`" class="group grid min-w-0 flex-1 grid-cols-[minmax(0,1fr)_6rem_2.75rem] items-center gap-2 rounded-md border border-transparent py-2.5 pl-3 pr-0 transition-colors hover:border-white/10 hover:bg-white/[0.08] focus-visible:border-lime-300 focus-visible:outline-none sm:grid-cols-[minmax(0,1fr)_7.5rem_3rem] sm:pl-4" @click="open = false">
              <div class="min-w-0">
                <span class="flex items-center gap-1.5">
                  <UIcon v-if="isMyTeam(manager.id)" name="i-lucide-house" class="size-3 shrink-0 text-lime-300" aria-label="My team" />
                  <span class="truncate text-sm font-bold text-white" :title="manager.managerName || manager.teamName">{{ manager.managerName || manager.teamName }}</span>
                </span>
                <span v-if="manager.managerName" class="mt-0.5 block truncate text-xs text-stone-400" :title="manager.teamName">{{ manager.teamName }}</span>
              </div>
              <div v-if="gameweeks.length" class="grid grid-cols-3 gap-1">
                <div v-for="gw in gameweeks" :key="gw" class="flex min-w-0 flex-col items-center" :title="`Gameweek ${gw}: ${manager.weeks[gw] ?? 'Unavailable'}${manager.weeks[gw] == null ? '' : ' points'}`">
                  <span class="text-[10px] font-semibold tabular-nums" :class="gw === latestWeek ? 'text-lime-300' : 'text-stone-200'">{{ manager.weeks[gw] ?? '–' }}</span>
                  <svg viewBox="0 0 24 30" class="h-8 w-full max-w-7" aria-hidden="true">
                    <rect x="4" y="0" width="16" height="30" rx="2" fill="currentColor" class="text-white/5" />
                    <rect v-if="manager.weeks[gw] != null" x="4" :y="barY(manager.weeks[gw]!)" width="16" :height="barHeight(manager.weeks[gw]!)" rx="1.5" fill="currentColor" :class="gw === latestWeek ? 'text-lime-300' : 'text-sky-400/70'" />
                    <line x1="2" x2="22" :y1="zeroY" :y2="zeroY" stroke="currentColor" class="text-white/30" stroke-width="0.7" />
                  </svg>
                  <span class="text-[9px] tabular-nums text-stone-400">GW{{ gw }}</span>
                </div>
              </div>
              <span v-else class="text-center text-[10px] text-stone-400">{{ loadingPoints ? 'Loading…' : 'Unavailable' }}</span>
              <span class="text-right text-sm font-semibold tabular-nums text-stone-200">{{ manager.points !== null ? manager.points.toLocaleString('en-GB') : '–' }}</span>
            </NuxtLink>
            <UButton
              type="button"
              color="neutral"
              variant="ghost"
              icon="i-lucide-x"
              :aria-label="`Remove ${manager.teamName} from saved teams`"
              :title="`Remove ${manager.teamName}`"
              class="mr-1 size-9 shrink-0 justify-center text-stone-400 hover:bg-white/10 hover:text-white"
              @click="remove(manager.id)"
            />
          </li>
        </ol>
      </section>
      <HomeManagerLookup compact class="bg-[#101f3a] p-3 sm:p-4" @opened="open = false" />
    </template>
  </UPopover>
</template>

<script setup lang="ts">
type Scores = { points: number | null; weeks: Record<number, number>; event: number | null };
type ManagerSummary = { id: number; summary_overall_points?: number | null; summary_event_points?: number | null; current_event?: number | null };
type History = { current: { event: number; points: number }[] };

const open = ref(false);
const { savedManagers, remove } = useSavedManagers();
const { isMyTeam } = useMyTeam();
const scores = ref<Record<string, Scores>>({});
const loadingPoints = ref(false);
const rankedManagers = computed(() => savedManagers.value
  .map((manager) => ({ ...manager, points: scores.value[manager.id]?.points ?? null, weeks: scores.value[manager.id]?.weeks ?? {} as Record<number, number>, event: scores.value[manager.id]?.event ?? null }))
  .sort((a, b) => {
    if (a.points === null) return b.points === null ? 0 : 1;
    if (b.points === null) return -1;
    return b.points - a.points;
  }));

const isScore = (value: unknown): value is number => typeof value === 'number' && Number.isFinite(value);
const isWeek = (value: unknown): value is number => typeof value === 'number' && Number.isInteger(value) && value >= 1 && value <= 38;
const latestWeek = computed(() => Math.max(0, ...rankedManagers.value.flatMap(manager => [manager.event ?? 0, ...Object.keys(manager.weeks).map(Number)])));
const gameweeks = computed(() => latestWeek.value ? Array.from({ length: Math.min(3, latestWeek.value) }, (_, index) => latestWeek.value - Math.min(3, latestWeek.value) + 1 + index) : []);
const visibleScores = computed(() => rankedManagers.value.flatMap(manager => gameweeks.value.map(gw => manager.weeks[gw]).filter(isScore)));
const maxScore = computed(() => Math.max(1, ...visibleScores.value));
const minScore = computed(() => Math.min(0, ...visibleScores.value));
const scoreY = (value: number) => 30 * (maxScore.value - value) / (maxScore.value - minScore.value);
const zeroY = computed(() => scoreY(0));
const barY = (value: number) => Math.min(zeroY.value, scoreY(value));
const barHeight = (value: number) => Math.abs(scoreY(value) - zeroY.value);

watch(() => open.value ? savedManagers.value.map((manager) => manager.id).join(',') : null, async (ids, _, onCleanup) => {
  if (ids === null) return;
  let cancelled = false;
  onCleanup(() => { cancelled = true; });
  if (!ids) { scores.value = {}; loadingPoints.value = false; return; }
  loadingPoints.value = true;
  const options = { timeout: 12_000, retry: 0 as const };
  const entries = await Promise.all(ids.split(',').map(async (id): Promise<[string, Scores]> => {
    const [summaryResult, historyResult] = await Promise.allSettled([
      $fetch<ManagerSummary>(`/api/managers/${id}`, options),
      $fetch<History>(`/api/managers/${id}/history`, options),
    ]);
    const summary = summaryResult.status === 'fulfilled' && String(summaryResult.value.id) === id ? summaryResult.value : null;
    const weeks: Record<number, number> = {};
    if (historyResult.status === 'fulfilled') {
      for (const row of historyResult.value.current ?? []) {
        if (isWeek(row.event) && isScore(row.points)) weeks[row.event] = row.points;
      }
    }
    const event = isWeek(summary?.current_event) ? summary.current_event : null;
    if (event !== null && weeks[event] === undefined && isScore(summary?.summary_event_points)) weeks[event] = summary.summary_event_points;
    return [id, { points: isScore(summary?.summary_overall_points) ? summary.summary_overall_points : null, weeks, event }];
  }));
  if (cancelled) return;
  scores.value = Object.fromEntries(entries);
  loadingPoints.value = false;
});
const route = useRoute();
watch(() => route.fullPath, () => { open.value = false; });
</script>
