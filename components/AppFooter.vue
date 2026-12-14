<template>
  <footer class="mt-12 bg-[#0e1b34]">
    <div class="site-content-rail flex flex-wrap items-center justify-between gap-6 py-9">
      <NuxtLink to="/" class="wordmark">SportSync</NuxtLink>
      <NuxtLink to="/manager" class="font-bold hover:text-primary">FPL Team Planner →</NuxtLink>
      <small class="text-stone-400">Fantasy Premier League · © SportSync {{ new Date().getUTCFullYear() }}</small>
    </div>
  </footer>
</template>
