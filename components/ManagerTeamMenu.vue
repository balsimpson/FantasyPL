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
        <NuxtLink to="/my-team" class="group -mx-2 flex items-center justify-between gap-3 rounded-md border border-transparent px-3 py-2.5 transition-colors hover:border-white/10 hover:bg-white/[0.08] focus-visible:border-lime-300 focus-visible:bg-white/[0.08] focus-visible:outline-none" @click="open = false">
          <span class="flex min-w-0 items-center gap-2 text-sm font-bold text-white">
            <UIcon name="i-lucide-house" class="size-4 shrink-0 text-lime-300" aria-hidden="true" />
            <span class="truncate">My team</span>
            <span v-if="myTeamSelection?.teamName" class="truncate text-xs font-normal text-stone-400">· {{ myTeamSelection.teamName }}</span>
          </span>
          <UIcon name="i-lucide-chevron-right" class="size-4 shrink-0 text-stone-500 group-hover:text-lime-300" aria-hidden="true" />
        </NuxtLink>
      </section>
      <section v-if="savedManagers.length" aria-labelledby="saved-teams-title" class="border-b border-white/15 px-5 pt-4">
        <div class="mb-1 flex items-center justify-between gap-3">
          <h2 id="saved-teams-title" class="text-sm font-semibold text-stone-200">Saved teams</h2>
          <span class="text-xs text-stone-400">Season points</span>
        </div>
        <ol class="-mx-5 max-h-64 overflow-y-auto divide-y divide-white/10">
          <li v-for="manager in rankedManagers" :key="manager.id" class="flex items-center">
            <NuxtLink :to="`/manager/${manager.id}`" class="group box-border flex min-w-0 flex-1 items-center justify-between gap-3 rounded-md border border-transparent py-3.5 pl-5 pr-2 transition-colors hover:border-white/10 hover:bg-white/[0.08] focus-visible:border-lime-300 focus-visible:bg-white/[0.08] focus-visible:outline-none" @click="open = false">
              <div class="min-w-0">
                <span class="flex flex-wrap items-center gap-2">
                  <span class="text-base font-bold text-white [overflow-wrap:anywhere]">{{ manager.managerName || manager.teamName }}</span>
                  <span v-if="isMyTeam(manager.id)" class="inline-flex shrink-0 items-center gap-1 rounded-full border border-lime-300/50 bg-lime-300/10 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-[0.08em] text-lime-200">
                    <UIcon name="i-lucide-house" class="size-3" aria-hidden="true" />My team
                  </span>
                </span>
                <span v-if="manager.managerName" class="mt-1 block text-xs text-stone-400 [overflow-wrap:anywhere]">{{ manager.teamName }}</span>
                <span class="mt-1 block text-xs tabular-nums text-stone-400">Manager ID {{ manager.id }}</span>
              </div>
              <div class="flex shrink-0 items-center gap-2">
                <span class="text-sm text-stone-300 tabular-nums">{{ manager.points !== null ? `${manager.points.toLocaleString('en-GB')} pts` : loadingPoints ? 'Loading…' : 'Unavailable' }}</span>
                <UIcon name="i-lucide-chevron-right" class="size-4 text-stone-500 group-hover:text-lime-300" aria-hidden="true" />
              </div>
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
      </section>
      <HomeManagerLookup class="bg-[#101f3a] p-5" @opened="open = false" />
    </template>
  </UPopover>
</template>

<script setup lang="ts">
const open = ref(false);
const { savedManagers, remove } = useSavedManagers();
const { selection: myTeamSelection, isMyTeam } = useMyTeam();
const points = ref<Record<string, number | null>>({});
const loadingPoints = ref(false);
const rankedManagers = computed(() => savedManagers.value
  .map((manager) => ({ ...manager, points: points.value[manager.id] ?? null }))
  .sort((a, b) => {
    if (a.points === null) return b.points === null ? 0 : 1;
    if (b.points === null) return -1;
    return b.points - a.points;
  }));

watch(() => open.value ? savedManagers.value.map((manager) => manager.id).join(',') : null, async (ids, _, onCleanup) => {
  if (ids === null || !ids) return;
  let cancelled = false;
  onCleanup(() => { cancelled = true; });
  points.value = {};
  loadingPoints.value = true;
  const scores = await Promise.all(ids.split(',').map(async (id): Promise<[string, number | null]> => {
    try {
      const manager = await $fetch<{ id: number; summary_overall_points: number | null }>(`/api/managers/${id}`, { timeout: 12_000, retry: 0 });
      const score = manager.summary_overall_points;
      return [id, String(manager.id) === id && typeof score === 'number' && Number.isFinite(score) ? score : null];
    } catch {
      return [id, null];
    }
  }));
  if (cancelled) return;
  points.value = Object.fromEntries(scores);
  loadingPoints.value = false;
});
const route = useRoute();
watch(() => route.fullPath, () => { open.value = false; });
</script>
