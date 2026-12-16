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
        <ol class="max-h-80 overflow-y-auto [scrollbar-gutter:stable] divide-y divide-white/10">
          <li v-for="manager in rankedManagers" :key="manager.id" class="flex items-center">
            <NuxtLink :to="`/manager/${manager.id}`" class="group grid min-w-0 flex-1 grid-cols-[minmax(0,1fr)_6rem_2.75rem] items-center gap-2 rounded-md border border-transparent h-[84px] py-2.5 pl-3 pr-0 transition-colors hover:border-white/10 hover:bg-white/[0.08] focus-visible:border-lime-300 focus-visible:outline-none sm:grid-cols-[minmax(0,1fr)_7.5rem_3rem] sm:pl-4" @click="open = false">
              <div class="min-w-0">
                <span class="flex items-center gap-1.5">
                  <UIcon v-if="isMyTeam(manager.id)" name="i-lucide-house" class="size-3 shrink-0 text-lime-300" aria-label="My team" />
                  <span class="truncate text-sm font-bold text-white" :title="manager.managerName || manager.teamName">{{ manager.managerName || manager.teamName }}</span>
                </span>
                <span v-if="manager.managerName" class="mt-0.5 block truncate text-xs text-stone-400" :title="manager.teamName">{{ manager.teamName }}</span>
              </div>
              <div class="grid grid-cols-3 gap-1">
                <div v-for="(gw, index) in gameweeks" :key="index" class="flex min-w-0 flex-col items-center" :title="gw === null ? 'Gameweek unavailable' : `Gameweek ${gw}: ${manager.weeks[gw] ?? 'Unavailable'}${manager.weeks[gw] == null ? '' : ' points'}`">
                  <span class="text-[10px] font-semibold tabular-nums" :class="gw !== null && gw === latestWeek ? 'text-lime-300' : 'text-stone-200'">{{ gw === null ? '–' : manager.weeks[gw] ?? '–' }}</span>
                  <svg viewBox="0 0 24 30" class="h-8 w-full max-w-7" aria-hidden="true">
                    <rect x="4" y="0" width="16" height="30" rx="2" fill="currentColor" class="text-white/5" />
                    <rect x="4" :y="barY(gw === null ? 0 : manager.weeks[gw] ?? 0)" width="16" :height="barHeight(gw === null ? 0 : manager.weeks[gw] ?? 0)" rx="1.5" fill="currentColor" class="motion-safe:transition-all motion-safe:duration-300" :class="gw === latestWeek ? 'text-lime-300' : 'text-sky-400/70'" />
                    <line x1="2" x2="22" :y1="zeroY" :y2="zeroY" stroke="currentColor" class="text-white/30" stroke-width="0.7"  />
                  </svg>
                  <span class="text-[9px] tabular-nums text-stone-400">{{ gw === null ? 'GW–' : `GW${gw}` }}</span>
                </div>
              </div>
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
        <div class="flex h-7 items-center justify-between gap-2 border-t border-white/10 px-3 text-[10px] text-stone-400 sm:px-4">
          <span class="min-w-0 truncate">{{ freshnessLabel }}</span>
          <span v-if="refreshing" class="shrink-0 text-stone-400">Updating…</span>
          <span v-else-if="refreshFailed" class="shrink-0 text-stone-400">Offline / retrying</span>
        </div>
      </section>
      <HomeManagerLookup compact class="bg-[#101f3a] p-3 sm:p-4" @opened="open = false" />
    </template>
  </UPopover>
</template>

<script setup lang="ts">
type Scores = { points: number | null; weeks: Record<number, number>; event: number | null; updatedAt: number };
type ScoreResponse = Scores & { id: number };
const CACHE_KEY = 'sportsync:saved-team-scores:v1';
const REFRESH_MS = 5 * 60_000;
const MAX_CACHE_AGE = 14 * 24 * 60 * 60_000;

const open = ref(false);
const { savedManagers, remove } = useSavedManagers();
const { isMyTeam } = useMyTeam();
const scores = ref<Record<string, Scores>>({});
const now = ref(0);
const refreshing = ref(false);
const refreshFailed = ref(false);
const openOrder = ref<string[]>([]);
const ready = ref(false);
let disposed = false;
let startTimer: ReturnType<typeof setTimeout> | undefined;
let tickTimer: ReturnType<typeof setInterval> | undefined;
const attempts = new Map<string, number>();

const isScore = (value: unknown): value is number => typeof value === 'number' && Number.isFinite(value);
const isWeek = (value: unknown): value is number => typeof value === 'number' && Number.isInteger(value) && value >= 1 && value <= 38;
const normalizeScores = (value: unknown, time: number): Scores | null => {
  if (!value || typeof value !== 'object') return null;
  const raw = value as Partial<Scores>;
  if (!isScore(raw.updatedAt) || raw.updatedAt <= 0 || raw.updatedAt > time + 60_000 || time - raw.updatedAt > MAX_CACHE_AGE) return null;
  const weeks: Record<number, number> = {};
  if (raw.weeks && typeof raw.weeks === 'object') {
    for (const [key, points] of Object.entries(raw.weeks)) {
      if (isWeek(Number(key)) && isScore(points)) weeks[Number(key)] = points;
    }
  }
  const points = isScore(raw.points) ? raw.points : null;
  const event = isWeek(raw.event) ? raw.event : null;
  if (points === null && !Object.keys(weeks).length) return null;
  return { points, weeks, event, updatedAt: raw.updatedAt };
};
const ids = computed(() => savedManagers.value.map(manager => manager.id));
const readCache = () => {
  try {
    const raw = JSON.parse(localStorage.getItem(CACHE_KEY) || '{}');
    if (!raw || typeof raw !== 'object') return;
    const next = { ...scores.value };
    for (const id of ids.value) {
      const entry = normalizeScores(raw[id], Date.now());
      if (entry && (!next[id] || entry.updatedAt > next[id]!.updatedAt)) next[id] = entry;
    }
    scores.value = next;
  } catch { /* Storage can be blocked or corrupt; keep in-memory values. */ }
};
const persist = () => {
  try {
    const data = Object.fromEntries(ids.value.flatMap(id => scores.value[id] ? [[id, scores.value[id]]] : []));
    localStorage.setItem(CACHE_KEY, JSON.stringify(data));
  } catch { /* Keep the in-memory snapshot. */ }
};
const sortedIds = computed(() => [...ids.value].sort((a, b) => {
  const left = scores.value[a]?.points ?? null;
  const right = scores.value[b]?.points ?? null;
  return left === null ? (right === null ? 0 : 1) : right === null ? -1 : right - left;
}));
watch(open, (value) => {
  if (value) {
    openOrder.value = [...sortedIds.value];
    if (ready.value) void refresh();
  } else {
    openOrder.value = [];
  }
}, { flush: 'sync' });
const rankedManagers = computed(() => {
  const order = open.value ? [...openOrder.value.filter(id => ids.value.includes(id)), ...sortedIds.value.filter(id => !openOrder.value.includes(id))] : sortedIds.value;
  const byId = new Map(savedManagers.value.map(manager => [manager.id, manager]));
  return order.flatMap(id => {
    const manager = byId.get(id);
    return manager ? [{ ...manager, points: scores.value[id]?.points ?? null, weeks: scores.value[id]?.weeks ?? {} as Record<number, number>, event: scores.value[id]?.event ?? null }] : [];
  });
});
const latestWeek = computed(() => Math.max(0, ...rankedManagers.value.flatMap(manager => [manager.event ?? 0, ...Object.keys(manager.weeks).map(Number)])));
const gameweeks = computed(() => Array.from({ length: 3 }, (_, i) => {
  const gw = latestWeek.value - 2 + i;
  return isWeek(gw) ? gw : null;
}));
const visibleScores = computed(() => rankedManagers.value.flatMap(manager => gameweeks.value.flatMap(gw => gw === null ? [] : [manager.weeks[gw]]).filter(isScore)));
const maxScore = computed(() => Math.max(1, ...visibleScores.value));
const minScore = computed(() => Math.min(0, ...visibleScores.value));
const scoreY = (value: number) => 30 * (maxScore.value - value) / (maxScore.value - minScore.value);
const zeroY = computed(() => scoreY(0));
const barY = (value: number) => Math.min(zeroY.value, scoreY(value));
const barHeight = (value: number) => Math.abs(scoreY(value) - zeroY.value);

const freshnessLabel = computed(() => {
  const times = ids.value.map(id => scores.value[id]?.updatedAt ?? 0);
  const present = times.filter(Boolean);
  if (!present.length) return refreshing.value ? 'Loading scores…' : 'Scores not loaded';
  if (present.length < times.length) return 'Some scores not loaded';
  const minutes = Math.max(0, Math.floor((now.value - Math.min(...present)) / 60_000));
  const age = minutes < 1 ? 'just now' : minutes < 60 ? `${minutes} min ago` : minutes < 1440 ? `${Math.floor(minutes / 60)}h ago` : `${Math.floor(minutes / 1440)}d ago`;
  return `Last updated ${age}`;
});

async function refresh() {
  if (!ready.value || disposed || refreshing.value || document.visibilityState !== 'visible') return;
  const time = Date.now();
  now.value = time;
  const due = ids.value.filter(id => (!scores.value[id] || time - scores.value[id]!.updatedAt >= REFRESH_MS) && time - (attempts.get(id) ?? 0) >= 60_000);
  if (!due.length) return;
  refreshing.value = true;
  refreshFailed.value = false;
  let failed = false;
  const updated: Record<string, Scores> = {};
  // Bound concurrency so a large saved list cannot flood FPL.
  for (let start = 0; start < due.length && !disposed; start += 4) {
    await Promise.all(due.slice(start, start + 4).map(async id => {
      attempts.set(id, Date.now());
      try {
        const result = await $fetch<ScoreResponse>(`/api/managers/${id}/scores`, { timeout: 15_000, retry: 0 });
        const entry = String(result.id) === id ? normalizeScores(result, Date.now()) : null;
        if (!entry) throw new Error('Invalid score response');
        if (!scores.value[id] || entry.updatedAt >= scores.value[id]!.updatedAt) updated[id] = entry;
      } catch { failed = true; }
    }));
  }
  if (disposed) return;
  // Publish the batch atomically, retaining the last good snapshot on errors.
  scores.value = { ...scores.value, ...Object.fromEntries(Object.entries(updated).filter(([id, entry]) => ids.value.includes(id) && (!scores.value[id] || entry.updatedAt >= scores.value[id]!.updatedAt))) };
  now.value = Date.now();
  persist();
  refreshFailed.value = failed;
  refreshing.value = false;
}
const onVisible = () => { if (document.visibilityState === 'visible') { now.value = Date.now(); void refresh(); } };
const onStorage = (event: StorageEvent) => { if (event.key === CACHE_KEY) readCache(); };
watch(ids, (next, previous) => {
  if (!import.meta.client || !ready.value || next.join(',') === previous.join(',')) return;
  const allowed = new Set(next);
  scores.value = Object.fromEntries(Object.entries(scores.value).filter(([id]) => allowed.has(id)));
  for (const id of attempts.keys()) if (!allowed.has(id)) attempts.delete(id);
  readCache();
  persist();
  void refresh();
});
onMounted(() => {
  now.value = Date.now();
  readCache();
  ready.value = true;
  // Defer network work until the primary page has had time to render.
  startTimer = setTimeout(() => { void refresh(); }, 1500);
  tickTimer = setInterval(() => { now.value = Date.now(); void refresh(); }, 30_000);
  document.addEventListener('visibilitychange', onVisible);
  window.addEventListener('storage', onStorage);
});
onBeforeUnmount(() => {
  disposed = true;
  clearTimeout(startTimer);
  clearInterval(tickTimer);
  document.removeEventListener('visibilitychange', onVisible);
  window.removeEventListener('storage', onStorage);
});
const route = useRoute();
watch(() => route.fullPath, () => { open.value = false; });
</script>
