<template>
  <section
    aria-labelledby="home-team-planner-title"
    class="grid overflow-hidden rounded-xl bg-[#234de5] md:grid-cols-[minmax(0,1.25fr)_minmax(0,1fr)]"
  >
    <div class="min-w-0" :class="landing ? 'self-center px-5 py-8 sm:p-12' : 'px-4 py-5 sm:p-7'">
      <component
        :is="landing ? 'h1' : 'h2'"
        id="home-team-planner-title"
        class="font-bold tracking-tight text-white"
        :class="landing ? 'text-4xl sm:text-5xl' : 'text-2xl sm:text-3xl'"
      >
        {{ gameweek ? 'Plan for ' : 'Plan your FPL team'
        }}<span v-if="gameweek" class="text-lime-300">Gameweek {{ gameweek }}</span>
      </component>
      <p class="mt-3 text-base text-white sm:text-lg">Check your XI, bench order and transfer options.</p>
      <HomeManagerLookup homepage class="mt-5 max-w-lg" />
    </div>

    <div
      v-if="landing"
      aria-hidden="true"
      class="pointer-events-none relative isolate h-44 overflow-hidden bg-linear-to-t from-blue-900 to-[#234de5] md:h-auto md:min-h-88"
    >
      <div
        class="absolute inset-x-[8%] top-[20%] bottom-[-65%] rotate-[-12deg] rounded-2xl border border-lime-300/20 bg-[repeating-linear-gradient(90deg,transparent_0_12.5%,#ffe94d0d_12.5%_25%)]"
      >
        <div class="absolute inset-y-0 left-1/2 w-px bg-lime-300/20" />
        <div
          class="absolute left-1/2 top-1/3 size-20 -translate-x-1/2 rounded-full border border-lime-300/20 md:size-32"
        />
      </div>
      <div class="absolute inset-0 bg-linear-to-r from-[#234de5] via-transparent to-transparent" />
      <div v-if="players.length" class="absolute inset-0 flex items-end justify-center -space-x-6 md:-space-x-11">
        <PlayerPortrait
          v-if="players[1]"
          :player="players[1]"
          class="h-[84%] w-[29%] md:h-[80%] md:w-[36%]"
        />
        <PlayerPortrait
          :player="players[0]"
          class="z-10 h-full w-[34%] md:h-[96%] md:w-[40%]"
        />
        <PlayerPortrait
          v-if="players[2]"
          :player="players[2]"
          class="h-[84%] w-[29%] md:h-[80%] md:w-[36%]"
        />
      </div>
    </div>
    <div v-else aria-hidden="true" class="pitch hidden md:block"><i /></div>
  </section>
</template>

<script setup lang="ts">
import HomeManagerLookup from '~/components/HomeManagerLookup.vue'
import PlayerPortrait from '~/components/PlayerPortrait.vue'
import type { ShortlistPlayer } from '~/utils/homepage-shortlist'

defineProps<{ gameweek?: number; players: ShortlistPlayer[]; landing?: boolean }>()
</script>

<style scoped>
section {
  position: relative;
  isolation: isolate;
}
.pitch {
  position: absolute;
  right: 0;
  top: 20%;
  width: 39%;
  aspect-ratio: 1;
  transform: rotate(-14deg);
  border: 3px solid #ffffff69;
  background: repeating-linear-gradient(#ffffff0f 0 12%, transparent 12% 24%);
  z-index: -1;
  container-type: inline-size;
}
.pitch:before,
.pitch:after {
  content: '';
  position: absolute;
  left: 50%;
  transform: translateX(-50%);
  border: 3px solid #ffffff69;
  width: 44%;
  height: 18%;
  top: -3px;
}
.pitch:after {
  width: 30%;
  height: 30%;
  top: 34%;
  border-radius: 50%;
}
.pitch i {
  position: absolute;
  left: 46%;
  top: 8%;
  border-radius: 50%;
  width: 8%;
  height: 8%;
  background: var(--match-yellow);
  box-shadow:
    -28cqw 17cqw white,
    0 17cqw white,
    28cqw 17cqw white,
    -34cqw 37cqw white,
    -11cqw 37cqw white,
    11cqw 37cqw white,
    34cqw 37cqw white;
}
</style>
