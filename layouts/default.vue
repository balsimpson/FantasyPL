<template>
  <div class="relative isolate min-h-dvh overflow-clip text-white">
    <div class="relative z-10 flex min-h-dvh flex-col">
      <a
        href="#main-content"
        class="absolute left-3 top-3 z-50 -translate-y-20 rounded-md bg-primary px-4 py-2 text-sm font-semibold text-inverted transition focus:translate-y-0 focus:outline-none focus:ring-2 focus:ring-primary"
      >
        Skip to content
      </a>
      <header class="sticky top-0 z-40 border-b border-white/10 bg-[#081329]">
        <nav
          aria-label="Primary navigation"
          class="site-content-rail flex items-center justify-between gap-1 pb-3 pt-[calc(.75rem+env(safe-area-inset-top))] lg:py-5"
        >
          <NuxtLink class="wordmark" to="/" aria-label="SportSync home">SportSync</NuxtLink>
          <div class="hidden items-center gap-5 font-bold lg:flex xl:gap-8">
            <NuxtLink v-for="link in links" :key="link.to" :to="link.to" class="hover:text-primary">{{
              link.label
            }}</NuxtLink>
          </div>
          <div class="flex items-center gap-1 sm:gap-3">
            <ManagerTeamMenu />
            <button
              class="grid size-9 cursor-pointer place-items-center hover:text-primary"
              aria-label="Search players"
              aria-haspopup="dialog"
              :aria-expanded="homepageSearchOpen"
              @click="openHomepageSearch"
            >
              <UIcon name="i-lucide-search" class="size-5" />
            </button>
            <NuxtLink :to="myTeamHref" class="match-cta"
              >My team <span class="hidden sm:inline" aria-hidden="true">→</span></NuxtLink
            >
            <button
              class="grid size-9 cursor-pointer place-items-center lg:hidden"
              aria-label="Navigation menu"
              :aria-expanded="expanded"
              @click="expanded = !expanded"
            >
              <UIcon :name="expanded ? 'i-lucide-x' : 'i-lucide-menu'" class="size-5" />
            </button>
          </div>
        </nav>
        <nav
          v-if="expanded"
          aria-label="Mobile navigation"
          class="site-content-rail grid grid-cols-2 pb-4 font-bold lg:hidden"
        >
          <NuxtLink
            v-for="link in links"
            :key="link.to"
            :to="link.to"
            class="py-3 hover:text-primary"
            @click="expanded = false"
            >{{ link.label }}</NuxtLink
          >
        </nav>
      </header>
      <div class="grow w-full">
        <slot />
      </div>
      <PlayerSearchSurface />
      <AppFooter />
    </div>
  </div>
</template>

<script setup lang="ts">
useHead({ htmlAttrs: { class: 'matchday' } })
const expanded = ref(false)
const route = useRoute()
const { selection: myTeamSelection } = useMyTeam()
const myTeamHref = computed(() => (myTeamSelection.value?.id ? `/manager/${myTeamSelection.value.id}` : '/my-team'))
const { isOpen: homepageSearchOpen, open: openHomepageSearch } = usePlayerSearchSurface()
watch(
  () => route.fullPath,
  () => {
    expanded.value = false
    homepageSearchOpen.value = false
  },
)
onBeforeUnmount(() => {
  homepageSearchOpen.value = false
})
const { savedCodes, hasLoaded } = useWatchlist()
const savedPlayerCount = computed(() => (hasLoaded.value ? savedCodes.value.length : 0))
const links = computed(() => [
  { label: 'Players', to: '/players' },
  { label: 'Transfers', to: '/#market' },
  { label: 'Fixtures', to: '/#matches' },
  { label: 'Articles', to: '/blog' },
  { label: 'Wallpapers', to: '/wallpaper' },
  { label: savedPlayerCount.value ? `Watchlist (${savedPlayerCount.value})` : 'Watchlist', to: '/watchlist' },
])
</script>
