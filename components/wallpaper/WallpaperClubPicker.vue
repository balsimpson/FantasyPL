<script setup lang="ts">
import { clubCrest, clubColours, type WallpaperTeam } from '~/utils/wallpaper'
const props = defineProps<{ teams: WallpaperTeam[]; selected?: number }>()
const emit = defineEmits<{ select: [code: number] }>()
const query = ref('')
const matches = computed(() => props.teams.filter(team => `${team.name} ${team.short_name}`.toLowerCase().includes(query.value.trim().toLowerCase())))
</script>

<template>
  <div class="flex min-h-0 flex-col gap-3">
    <UInput v-model="query" type="search" icon="i-lucide-search" placeholder="Search clubs" aria-label="Search clubs" class="w-full" :ui="{ base: 'w-full' }" />
    <ul class="min-h-0 flex-1 overflow-y-auto overscroll-contain" aria-label="Clubs">
      <li v-for="team in matches" :key="team.code">
        <button type="button" class="flex min-h-16 w-full items-center gap-3 border-b border-[#283958] px-2 text-left text-sm font-bold hover:bg-[#12213e] aria-current:bg-[#18346a] aria-current:shadow-[inset_3px_0_#ffe94d]" :aria-current="selected === team.code || undefined" @click="emit('select', team.code)">
          <img :src="clubCrest(team.code)" alt="" class="size-10 shrink-0 object-contain">
          <span class="flex-1">{{ team.name }}</span>
          <UIcon v-if="team.code === selected" name="i-lucide-check" class="size-5 text-[#ffe94d]" />
          <span v-else class="h-4 w-6 -skew-x-[23deg] border-r-8" :style="{ background: clubColours(team.code, 'home').field, borderColor: clubColours(team.code, 'home').alt }" />
        </button>
      </li>
      <li v-if="!matches.length" class="py-6 text-sm text-[#b6c6e2]">No clubs match. Try another name.</li>
    </ul>
  </div>
</template>
