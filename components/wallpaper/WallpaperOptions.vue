<script setup lang="ts">
import type { useWallpaperStudio } from '~/composables/useWallpaperStudio'
import { wallpaperDesigns } from '~/utils/wallpaper'
import WallpaperThumb from './WallpaperThumb.vue'
const props = defineProps<{ studio: ReturnType<typeof useWallpaperStudio> }>()
const { players, player, modelFor } = props.studio
const options = computed(() => wallpaperDesigns.slice(0, 4).map((design, i) => {
  const sample = players.value.find(p => p.code === [223340, 223094, 0, 0][i]) ??
    players.value.find(p => p.teamShort === ['ARS', 'MCI', 'CHE', 'LIV'][i]) ?? player.value
  return { ...design, artwork: modelFor(design.id, sample) }
}))
const sheet = ref<HTMLElement>()
const saving = ref(false)
const failed = ref(false)
async function downloadSheet() {
  if (!sheet.value || saving.value) return
  saving.value = true
  failed.value = false
  try {
    const { toPng } = await import('html-to-image')
    await document.fonts.ready
    await Promise.all(Array.from(sheet.value.querySelectorAll('img'), image => image.decode()))
    if (sheet.value.querySelector('[data-asset-state="missing"]')) throw new Error('Missing artwork')
    const link = document.createElement('a')
    link.download = 'SportSync-Wallpapers.png'
    link.href = await toPng(sheet.value, { pixelRatio: 2, style: { margin: '0' } })
    link.click()
  } catch {
    failed.value = true
  } finally {
    saving.value = false
  }
}
</script>

<template>
  <div class="mx-auto flex max-w-[840px] items-center justify-between px-4 py-3">
    <h1 class="font-bold text-white">Wallpaper options</h1>
    <UButton label="Download grid" :loading="saving" @click="downloadSheet" />
  </div>
  <p v-if="failed" role="alert" class="text-center">Couldn’t save the grid. Reload and try again.</p>
  <div ref="sheet" class="mx-auto grid max-w-[840px] grid-cols-2 gap-4 bg-[#081329] p-4" data-options>
    <a v-for="(item, i) in options" :key="item.id" :href="'/wallpaper?design=' + item.id + '&player=' + item.artwork?.player.code" class="min-w-0 text-white">
      <div class="mb-3 flex items-center justify-between text-sm font-bold">{{ i+1 }} · {{ item.name }} <span class="text-xs uppercase tracking-widest text-[#ffe94d]">{{ i < 2 ? 'Player' : 'Club' }}</span></div>
      <WallpaperThumb v-if="item.artwork" :model="item.artwork" />
    </a>
  </div>
</template>
