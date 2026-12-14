<script setup lang="ts">
import { vSchedulerElement } from '~/utils/scheduler-element'
import { clubCrest, type ClubArtwork } from '~/utils/wallpaper'
import SchedulerArtworkAsset from '~/components/SchedulerArtworkAsset.vue'
import WallpaperFitText from '../WallpaperFitText.vue'

const props = defineProps<{ model: ClubArtwork }>()
const c = computed(() => props.model.colours)
const style = computed(() => props.model.design)
const el = (id: string, label: string) => ({ id, label, layout: props.model.layout })
const positions = {
  home: { size: 510, centre: 1130, title: 1590 },
  terrace: { size: 370, centre: 1430, title: 1760 },
  heritage: { size: 440, centre: 1120, title: 1510 },
  orbit: { size: 400, centre: 1190, title: 1860 },
}
const pos = computed(() => positions[style.value])
const crestStyle = computed(() => {
  const { size, centre } = pos.value
  return { width: `${size}px`, height: `${size}px`, left: `${540 - size / 2}px`, top: `${centre - size / 2}px` }
})
</script>

<template>
  <div v-scheduler-element="el('backdrop', 'Pattern')" class="absolute inset-0 -z-10 overflow-hidden">
    <template v-if="style === 'home'">
      <div class="absolute inset-0" :style="{ background: `linear-gradient(140deg, #0003, transparent 42%, #0006), repeating-linear-gradient(90deg, transparent 0 135px, #0001 135px 270px)` }" />
      <svg width="1080" height="2400" fill="none">
        <g :stroke="c.alt">
          <path d="M-100 1730L1180 450M-100 1810L1180 530" stroke-width="24" />
          <path d="M-100 1690L1180 410M-100 1850L1180 570" stroke-width="6" />
          <circle cx="540" cy="1130" r="354" stroke-width="8" :fill="c.field" />
          <circle cx="540" cy="1130" r="330" stroke-width="12" stroke-dasharray="3 10" />
          <circle cx="540" cy="1130" r="305" stroke-width="3" />
        </g>
      </svg>
    </template>
    <div v-else-if="style === 'terrace'" class="absolute inset-x-0 top-[570px] text-center" style="transform: rotate(-10deg) skew(-10deg)">
      <div v-for="n in 3" :key="n" class="wp-display h-[350px] text-[435px] leading-[0.92]" :style="n === 2 ? {} : { WebkitTextStroke: `5px ${c.ink}`, color: 'transparent', opacity: 0.45 }">
        {{ model.team.short_name }}
      </div>
      <div class="absolute -inset-x-32 top-[800px] h-[122px] border-y-[12px] border-double" :style="{ background: `repeating-linear-gradient(115deg, ${c.alt} 0 45px, ${c.accent} 45px 63px)` }" />
    </div>
    <svg v-else-if="style === 'heritage'" width="1080" height="2400" fill="none" :stroke="c.ink">
      <rect x="54" y="124" width="972" height="2152" rx="39" stroke-width="6" />
      <rect x="72" y="142" width="936" height="2116" rx="24" stroke-width="2" />
      <g v-for="n in 4" :key="n" :transform="`translate(${n % 2 ? 0 : 1080} ${n > 2 ? 2400 : 0}) scale(${n % 2 ? 1 : -1} ${n > 2 ? -1 : 1})`">
        <path d="M73 320Q80 158 245 143L73 143Z" :fill="c.accent" />
        <path d="M92 300Q98 172 222 162" stroke-width="4" />
      </g>
      <g v-for="n in 90" :key="n" :transform="`rotate(${4*n} 540 1120)`" :stroke="c.accent" stroke-width="4">
        <path :d="`M540 843V${n%3 ? 787 : 744}`" />
      </g>
      <circle cx="540" cy="1120" r="260" stroke-width="3" />
      <path d="M168 1775H495M585 1775H912M168 1785H495M585 1785H912" stroke-width="3" />
      <path d="M540 1752L565 1780L540 1808L515 1780Z" :fill="c.accent" />
    </svg>
    <template v-else>
      <div class="absolute inset-0" :style="{ background: `radial-gradient(circle at 50% 49.6%, ${c.alt}44 10%, transparent 34%)` }" />
      <svg width="1080" height="2400" fill="none" :stroke="c.alt">
        <ellipse v-for="n in 48" :key="n" cx="540" cy="1190" rx="285" ry="635" :transform="`rotate(${n*3.75} 540 1190)`" stroke-width="3" :opacity="0.18 + n/86" />
        <circle cx="540" cy="1190" r="254" stroke-width="3" />
      </svg>
    </template>
    <div class="absolute inset-0" :style="{ background: style === 'home' ? 'repeating-linear-gradient(65deg,#ffffff10 0 2px,transparent 2px 7px), repeating-linear-gradient(-65deg,#0001 0 2px,transparent 2px 7px)' : 'radial-gradient(currentColor 1px, transparent 2px) 0 0 / 9px 9px', opacity: style === 'home' ? 1 : 0.15 }" />
  </div>
  <div v-scheduler-element="el('brand', 'Club crest')" class="absolute text-[100px]" :style="crestStyle">
    <SchedulerArtworkAsset :key="model.team.code" :src="clubCrest(model.team.code)" :label="`${model.team.name} crest`" class="size-full drop-shadow-[0_16px_16px_#0004]" />
  </div>
  <div v-scheduler-element="el('player-name', 'Club lettering')" class="absolute left-[90px] flex h-[220px] w-[900px] items-center justify-center text-center" :style="{ top: `${pos.title}px` }">
    <WallpaperFitText :text="model.title" :width="890" :max-size="style === 'orbit' ? 72 : style === 'heritage' ? 148 : 234" :min-size="26"
      :family="style === 'heritage' ? 'Georgia, serif' : 'FPLDisplay'" :tracking="style === 'orbit' ? 0.2 : 0" :uppercase="style !== 'heritage'" :class="style === 'heritage' && 'italic'" />
  </div>
  <div v-if="style === 'home' || style === 'heritage'" v-scheduler-element="el('caption', 'Club code')" class="wp-numbers absolute left-[290px] top-[1870px] flex w-[500px] items-center gap-8 text-[50px] font-bold">
    <span class="h-[4px] flex-1 bg-current" />
    <span class="tracking-[0.5em] -mr-[0.5em]">{{ model.team.short_name }}</span>
    <span class="h-[4px] flex-1 bg-current" />
  </div>
</template>
