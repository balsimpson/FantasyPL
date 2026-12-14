<script setup>
const { data, status } = useFetch('/api/articles?view=matchday', { lazy: true, retry: 0 })
</script>

<template>
  <section id="read">
    <header class="mb-5 flex items-center justify-between gap-3">
      <h2 class="match-heading">The Gameweek Edit</h2>
      <NuxtLink class="font-bold text-primary" to="/blog">Articles →</NuxtLink>
    </header>
    <div v-if="data?.length" class="grid gap-5 sm:grid-cols-2">
      <NuxtLink v-for="item in data" :key="item.slug" :to="`/blog/${item.slug}`" class="cover group">
        <span class="text-sm font-bold uppercase tracking-widest text-primary"
          >{{ item.template }} <template v-if="item.gameweek"> / GW{{ item.gameweek }}</template></span
        >
        <h3 class="mt-4 group-hover:underline" :class="{ 'w-2/3': item.code }">{{ item.title }}</h3>
        <div v-if="item.code" class="absolute right-0 bottom-0 h-full w-[35%]">
          <PlayerPortrait :player="item" hover />
        </div>
      </NuxtLink>
    </div>
    <USkeleton v-else-if="status === 'pending'" class="h-40" />
    <p v-else class="text-stone-400">
      {{ status === 'error' ? 'Articles are temporarily unavailable.' : 'New analysis will appear here.' }}
    </p>
  </section>
</template>

<style scoped>
.cover {
  position: relative;
  display: flex;
  justify-content: center;
  flex-direction: column;
  min-height: 12rem;
  padding: 5%;
  border-radius: 12px;
  background: repeating-linear-gradient(122deg, transparent 0 52px, #050f3930 52px 61px), #173fbd;
}
.cover:nth-child(even) {
  background-color: #7637b6;
}
h3 {
  font: 400 clamp(1.45rem, 2.7vw, 2.5rem)/1.15 var(--match-face);
  text-transform: uppercase;
  overflow-wrap: anywhere;
}
</style>
