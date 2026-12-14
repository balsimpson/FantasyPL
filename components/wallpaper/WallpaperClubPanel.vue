<script setup lang="ts">
import { cleanWallpaperText, clubColours, clubDesigns, type ClubArtwork, type ClubDesign } from '~/utils/wallpaper'
import WallpaperThumb from './WallpaperThumb.vue'
const props = defineProps<{ model: ClubArtwork; modelFor: (id: ClubDesign) => ClubArtwork | undefined; title?: string; background?: string }>()
const emit = defineEmits<{ design: [ClubDesign]; background: [string?]; title: [string] }>()
const colours = computed(() => clubColours(props.model.team.code, props.model.design))
</script>

<template>
  <div class="space-y-5">
    <section>
      <h2 class="wp-label">Design</h2>
      <div class="grid grid-cols-4 gap-3 lg:grid-cols-2 lg:gap-x-4" role="group" aria-label="Club design">
        <button v-for="item in clubDesigns" :key="item.id" type="button" class="group min-w-0 text-left text-xs font-semibold text-[#b6c6e2] aria-pressed:text-[#ffe94d]" :aria-pressed="item.id === model.design" @click="emit('design', item.id)">
          <span class="mx-auto mb-2 block max-w-[10dvh] overflow-hidden rounded-md ring-1 ring-white/15 group-hover:ring-white group-aria-pressed:ring-2 group-aria-pressed:ring-[#ffe94d]">
            <WallpaperThumb v-if="modelFor(item.id)" :model="modelFor(item.id)!" />
          </span>
          <span class="block text-center">{{ item.name }}</span>
        </button>
      </div>
    </section>
    <section>
      <h2 class="wp-label">Colour</h2>
      <div class="grid grid-cols-2 gap-2 text-xs font-bold">
        <button type="button" class="flex h-11 items-center justify-center gap-2 rounded-md bg-[#12213e] aria-pressed:ring-1 aria-pressed:ring-[#ffe94d]" :aria-pressed="!background" @click="emit('background')">
          <span class="flex -space-x-1"><span v-for="colour in [colours.field, colours.alt]" :key="colour" class="size-4 rounded-full ring-1 ring-white/40" :style="{ background: colour }" /></span>Club colours
        </button>
        <label class="flex h-11 cursor-pointer items-center justify-center gap-2 rounded-md bg-[#12213e] focus-within:ring-2" :class="background && 'ring-1 ring-[#ffe94d]'">
          <input type="color" class="size-7 cursor-pointer" :value="model.colours.field" aria-label="Custom background" @input="emit('background', ($event.target as HTMLInputElement).value)">Custom
        </label>
      </div>
    </section>
    <section>
      <h2 class="wp-label">Lettering</h2>
      <UInput class="w-full" :ui="{ base: 'w-full' }" :model-value="title ?? ''" :placeholder="model.team.name" aria-label="Club lettering" :maxlength="22" @update:model-value="emit('title', cleanWallpaperText(String($event), 22))" />
    </section>
  </div>
</template>
