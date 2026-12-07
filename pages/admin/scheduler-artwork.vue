<script setup lang="ts">
import '~/assets/css/instagram-artwork.css'
import SchedulerPostArtwork from '~/components/SchedulerPostArtwork.vue'
import type { InstagramDraft } from '~/utils/instagram-templates'

definePageMeta({ layout: false })

const draft = shallowRef<InstagramDraft>()
onMounted(() => {
  draft.value = (window as Window & { schedulerArtworkDraft?: InstagramDraft }).schedulerArtworkDraft
})
</script>

<template>
  <SchedulerPostArtwork v-if="draft" :draft="draft" />
</template>
