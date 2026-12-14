<script setup lang="ts">
import { customWallpaperColours, type StudioArtwork } from '~/utils/wallpaper'
import WallpaperClub from './designs/WallpaperClub.vue'
import WallpaperBackdrop from '~/components/wallpaper/WallpaperBackdrop.vue'
import WallpaperRoyal from '~/components/wallpaper/designs/WallpaperRoyal.vue'
import WallpaperPoster from '~/components/wallpaper/designs/WallpaperPoster.vue'
import WallpaperGallery from '~/components/wallpaper/designs/WallpaperGallery.vue'
import WallpaperHalftone from '~/components/wallpaper/designs/WallpaperHalftone.vue'
import WallpaperFloodlit from '~/components/wallpaper/designs/WallpaperFloodlit.vue'
import WallpaperSplit from '~/components/wallpaper/designs/WallpaperSplit.vue'
import WallpaperRemix from '~/components/wallpaper/remix/WallpaperRemix.vue'
// Fixed 1080 × 2400 artwork. Preview, thumbnails and export all render this component.
const props = defineProps<{ model: StudioArtwork }>()
const designs = { royal: WallpaperRoyal, poster: WallpaperPoster, gallery: WallpaperGallery, halftone: WallpaperHalftone, floodlit: WallpaperFloodlit, split: WallpaperSplit }
const backdrop = computed(() => 'team' in props.model ? 'poster' : props.model.backdrop ?? props.model.design)
const backdropColours = computed(() => backdrop.value === props.model.design
  ? props.model.colours
  : customWallpaperColours(backdrop.value, props.model.colours.field))
</script>

<template>
  <article
    class="relative isolate h-[2400px] w-[1080px] overflow-hidden font-sans"
    :style="{ backgroundColor: model.colours.field, color: model.colours.ink }"
    :aria-label="`${'team' in model ? model.team.name : model.player.fullName} wallpaper`"
    :data-wallpaper-artwork="'team' in model ? `club-${model.design}` : model.recipe ? 'remix' : model.design"
    :data-remix="'player' in model ? model.recipe?.code : undefined"
  >
    <WallpaperClub v-if="'team' in model" :key="model.design" :model="model" />
    <WallpaperRemix v-else-if="model.recipe" :model="model" />
    <template v-else>
      <WallpaperBackdrop v-if="backdrop !== 'poster'" :design="backdrop" :c="backdropColours" :layout="model.layout" />
      <component :is="designs[model.design]" :model="model" />
    </template>
  </article>
</template>
