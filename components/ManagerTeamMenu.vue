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
      <section class="border-b border-white/15 px-5 py-4">
        <NuxtLink to="/my-team" class="group -mx-2 flex items-start justify-between gap-3 rounded-md border border-transparent px-3 py-2.5 transition-colors hover:border-white/10 hover:bg-white/[0.08] focus-visible:border-lime-300 focus-visible:bg-white/[0.08] focus-visible:outline-none" @click="open = false">
          <span class="flex min-w-0 flex-1 items-start gap-2 text-sm font-bold text-white">
            <UIcon name="i-lucide-house" class="mt-0.5 size-4 shrink-0 text-lime-300" aria-hidden="true" />
            <span class="min-w-0 [overflow-wrap:anywhere]">My team<span v-if="myTeamSelection?.teamName" class="text-xs font-normal text-stone-400"> · {{ myTeamSelection.teamName }}</span></span>
          </span>
          <UIcon name="i-lucide-chevron-right" class="mt-0.5 size-4 shrink-0 text-stone-500 group-hover:text-lime-300" aria-hidden="true" />
        </NuxtLink>
      </section>
      <div v-if="savedManagers.length" class="relative border-b border-white/15">
        <ol ref="savedTeamList" aria-label="Saved teams" class="max-h-64 divide-y divide-white/10 overflow-y-auto" @scroll.passive="updateScrollHint">
          <li v-for="manager in rankedManagers" :key="manager.id" class="flex items-center">
            <NuxtLink :to="`/manager/${manager.id}`" :title="`Open ${manager.teamName}, Manager ID ${manager.id}`" class="group box-border flex min-w-0 flex-1 items-center gap-3 rounded-md border border-transparent py-3 pl-5 pr-2 transition-colors hover:border-white/10 hover:bg-white/[0.08] focus-visible:border-lime-300 focus-visible:bg-white/[0.08] focus-visible:outline-none" @click="open = false">
              <span class="min-w-0 flex-1">
                <span class="flex flex-wrap items-center gap-2">
                  <span class="text-base font-bold leading-6 text-white [overflow-wrap:anywhere]">{{ manager.managerName || manager.teamName }}</span>
                  <span v-if="isMyTeam(manager.id)" class="inline-flex shrink-0 items-center gap-1 rounded-full border border-lime-300/50 bg-lime-300/10 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-[0.08em] text-lime-200">
                    <UIcon name="i-lucide-house" class="size-3" aria-hidden="true" />My team
                  </span>
                </span>
                <span v-if="manager.managerName" class="mt-0.5 block text-xs leading-4 text-stone-400 [overflow-wrap:anywhere]">{{ manager.teamName }}</span>
                <span class="sr-only">Manager ID {{ manager.id }}</span>
              </span>
              <dl class="grid w-[6.5rem] shrink-0 gap-0.5">
                <div v-for="stat in statsFor(manager)" :key="stat.key" class="flex items-baseline justify-between gap-2">
                  <dt class="text-xs font-medium leading-4 text-stone-400">{{ stat.label }}</dt>
                  <dd class="text-right tabular-nums" :class="stat.lead ? 'text-lg font-bold leading-6 text-white' : 'text-sm font-semibold leading-5 text-stone-200'">
                    <template v-if="stat.state === 'loading'">
                      <span class="inline-block h-4 w-6 animate-pulse rounded-sm bg-white/15" aria-hidden="true" />
                      <span class="sr-only">Loading</span>
                    </template>
                    <template v-else-if="stat.state === 'unavailable'">—<span class="sr-only"> not available</span></template>
                    <template v-else>{{ stat.display }}</template>
                  </dd>
                </div>
              </dl>
              <UIcon name="i-lucide-chevron-right" class="size-4 shrink-0 text-stone-500 group-hover:text-lime-300" aria-hidden="true" />
            </NuxtLink>
            <UButton
              type="button"
              color="neutral"
              variant="ghost"
              icon="i-lucide-x"
              :aria-label="`Remove ${manager.teamName} from saved teams`"
              :title="`Remove ${manager.teamName}`"
              class="mr-2 size-9 shrink-0 justify-center text-stone-400 hover:bg-white/10 hover:text-white"
              @click="remove(manager.id)"
            />
          </li>
        </ol>
        <div aria-hidden="true" class="pointer-events-none absolute inset-x-0 bottom-0 h-8 bg-gradient-to-t from-[#12213e] via-[#12213e]/80 to-transparent transition-opacity duration-200" :class="hasMoreTeams ? 'opacity-100' : 'opacity-0'" />
      </div>
      <HomeManagerLookup class="bg-[#101f3a] p-5" @opened="open = false" />
    </template>
  </UPopover>
</template>

<script setup lang="ts">
type ManagerScore = { season: number | null; gameweek: number | null; event: number | null };

const open = ref(false);
const { savedManagers, remove } = useSavedManagers();
const { selection: myTeamSelection, isMyTeam } = useMyTeam();
const scores = ref<Record<string, ManagerScore>>({});
const loadingScores = ref(false);
const savedTeamList = ref<HTMLElement | null>(null);
const hasMoreTeams = ref(false);
const updateScrollHint = () => {
  const list = savedTeamList.value;
  if (!list) {
    hasMoreTeams.value = false;
    return;
  }
  hasMoreTeams.value = list.scrollHeight - list.clientHeight - list.scrollTop > 2;
};
watch([open, () => savedManagers.value.length, scores, loadingScores], updateScrollHint, { flush: 'post' });
let listResizeObserver: ResizeObserver | null = null;
watch(savedTeamList, (list) => {
  listResizeObserver?.disconnect();
  listResizeObserver = null;
  if (!list || typeof ResizeObserver === 'undefined') return;
  listResizeObserver = new ResizeObserver(updateScrollHint);
  listResizeObserver.observe(list);
});
onMounted(() => { window.addEventListener('resize', updateScrollHint); });
onBeforeUnmount(() => {
  window.removeEventListener('resize', updateScrollHint);
  listResizeObserver?.disconnect();
  listResizeObserver = null;
});
const isNumber = (value: unknown): value is number => typeof value === 'number' && Number.isFinite(value);
const formatPoints = (value: number | null) => value === null ? '' : value.toLocaleString('en-GB');
const rankedManagers = computed(() => savedManagers.value
  .map((manager) => {
    const score = scores.value[manager.id];
    return {
      ...manager,
      seasonPoints: score?.season ?? null,
      gameweekPoints: score?.gameweek ?? null,
      event: score?.event ?? null,
      loaded: Boolean(score),
    };
  })
  .sort((a, b) => {
    if (a.seasonPoints === null) return b.seasonPoints === null ? 0 : 1;
    if (b.seasonPoints === null) return -1;
    return b.seasonPoints - a.seasonPoints;
  }));
const statsFor = (manager: { loaded: boolean; seasonPoints: number | null; gameweekPoints: number | null; event: number | null }) => {
  const state = (value: number | null) => {
    if (!manager.loaded && loadingScores.value) return 'loading';
    return value === null ? 'unavailable' : 'value';
  };

  return [
    { key: 'season', label: 'Season', lead: true, state: state(manager.seasonPoints), display: formatPoints(manager.seasonPoints) },
    { key: 'gameweek', label: manager.event ? `GW ${manager.event}` : 'Gameweek', lead: false, state: state(manager.gameweekPoints), display: formatPoints(manager.gameweekPoints) },
  ];
};

let wasOpen = false;
watch([open, () => savedManagers.value.map((manager) => manager.id).join(',')], async ([isOpen, ids], _, onCleanup) => {
  const reopened = isOpen && !wasOpen;
  wasOpen = isOpen;
  if (!isOpen || !ids) return;
  const toLoad = reopened ? ids.split(',') : ids.split(',').filter((id) => !(id in scores.value));
  if (!toLoad.length) return;
  let cancelled = false;
  onCleanup(() => { cancelled = true; });
  if (reopened) scores.value = {};
  loadingScores.value = true;
  try {
    const results = await Promise.all(toLoad.map(async (id): Promise<[string, ManagerScore]> => {
      try {
        const manager = await $fetch<{ id: number; summary_overall_points: number | null; summary_event_points: number | null; current_event: number | null }>(`/api/managers/${id}`, { timeout: 12_000, retry: 0 });
        if (String(manager.id) !== id) return [id, { season: null, gameweek: null, event: null }];
        return [id, {
          season: isNumber(manager.summary_overall_points) ? manager.summary_overall_points : null,
          gameweek: isNumber(manager.summary_event_points) ? manager.summary_event_points : null,
          event: isNumber(manager.current_event) ? manager.current_event : null,
        }];
      } catch {
        return [id, { season: null, gameweek: null, event: null }];
      }
    }));
    if (cancelled) return;
    scores.value = { ...scores.value, ...Object.fromEntries(results) };
  } finally {
    if (!cancelled) loadingScores.value = false;
  }
});
const route = useRoute();
watch(() => route.fullPath, () => { open.value = false; });
</script>
