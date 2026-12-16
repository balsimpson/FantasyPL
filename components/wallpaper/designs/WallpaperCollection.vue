<script setup lang="ts">
import { vSchedulerElement } from '~/utils/scheduler-element'
import { isClubDesign, type WallpaperArtworkModel } from '~/utils/wallpaper'
import WallpaperFitText from '../WallpaperFitText.vue'
import WallpaperClubLogo from '../WallpaperClubLogo.vue'
import WallpaperPortrait from '../WallpaperPortrait.vue'

const props = defineProps<{ model: WallpaperArtworkModel }>()
const c = computed(() => props.model.colours)
const player = computed(() => props.model.player)
const layer = (id: string, label: string) => ({ id, label, layout: props.model.layout })
</script>

<template>
  <div v-if="model.design === 'cover'" class="absolute inset-0">
    <div v-scheduler-element="layer('player-name', 'Player name')" class="absolute top-[650px] w-full text-center" :style="{ color: c.accent }">
      <WallpaperFitText :text="player.name" :width="1030" :max-size="540" family="FPLDisplay" uppercase />
    </div>
    <WallpaperPortrait :player="player" :layout="model.layout" class="absolute bottom-0 left-[-245px] size-[1570px] grayscale contrast-110" />
  </div>
  <template v-else-if="model.design === 'orbit'">
    <div v-scheduler-element="layer('halo', 'Light trails')" class="absolute inset-0" :style="{ background: 'radial-gradient(circle at 50% 56%, ' + c.accent + ', transparent 46%)' }">
      <svg width="1080" height="2400" :stroke="c.accent" fill="none">
        <ellipse v-for="i in 27" :key="i" cx="540" cy="1300" rx="720" :ry="160 + 12*i" :transform="'rotate(' + (-52 + i*1.7) + ' 540 1300)'" stroke-width="3" />
      </svg>
    </div>
    <WallpaperPortrait :player="player" :layout="model.layout" :fade-height="36" class="absolute left-[-80px] top-[750px] size-[1240px]" />
    <div v-scheduler-element="layer('player-name', 'Player name')" class="absolute top-[1740px] w-full text-center">
      <WallpaperFitText :text="player.name" :width="952" :max-size="245" family="FPLDisplay" uppercase />
    </div>
    <WallpaperClubLogo data-club-crest :player="player" :layout="model.layout" class="absolute left-[490px] top-[610px] size-[100px]!" />
  </template>
  <template v-else-if="isClubDesign(model.design)">
    <template v-if="model.design === 'badge'">
      <div v-scheduler-element="layer('weave', 'Pinstripes')" class="absolute inset-0" :style="{ background: 'repeating-linear-gradient(125deg,transparent 0 16px,#ffffff0d 17px 19px),radial-gradient(ellipse at 50% 48%, ' + c.alt + '88, transparent 60%)' }" />
      <div v-scheduler-element="layer('stripe', 'Centre stripe')" class="absolute inset-y-0 left-[433px] w-[214px] border-x-4 bg-white/5" :style="{ borderColor: c.accent + '66' }" />
      <WallpaperClubLogo data-club-crest :player="player" :layout="model.layout" class="absolute left-[255px] top-[915px] size-[570px]! drop-shadow-2xl" />
    </template>
    <template v-else>
      <svg v-scheduler-element="layer('rays', 'Sunburst')" class="absolute inset-0" width="1080" height="2400" :fill="c.accent" style="mask-image:linear-gradient(transparent 8%,black 32%)">
        <path v-for="i in 24" :key="i" d="M540 1270 L440 -200 H640 Z" :transform="'rotate(' + i*15 + ' 540 1270)'" />
      </svg>
      <div v-scheduler-element="layer('banner', 'Club name')" class="absolute top-[680px] w-full py-[50px] text-center" :style="{ background: c.field, color: c.accent }">
        <WallpaperFitText :text="player.club" :width="1000" :max-size="252" family="FPLDisplay" uppercase />
      </div>
      <div v-scheduler-element="layer('disc', 'Roundel')" class="absolute left-[215px] top-[1000px] size-[650px] rounded-full border-[12px]" :style="{ background: c.accent, borderColor: c.field }" />
      <WallpaperClubLogo data-club-crest :player="player" :layout="model.layout" class="absolute left-[305px] top-[1090px] size-[470px]!" />
    </template>
  </template>
</template>
