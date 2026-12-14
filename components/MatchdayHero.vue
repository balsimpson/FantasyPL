<script setup>
const props = defineProps({ features: { type: Array, required: true } })
const index = ref(0)
const paused = ref(false)
const reduced = ref(false)
const active = computed(() => props.features[index.value] || props.features[0])
const backwards = ref(false)
const tabs = ref([])
let media
function preference() {
  reduced.value = media.matches
}
onMounted(() => {
  media = matchMedia('(prefers-reduced-motion: reduce)')
  preference()
  media.addEventListener('change', preference)
})
onBeforeUnmount(() => media?.removeEventListener('change', preference))
watch(
  () => props.features.map((f) => f.title).join(),
  () => {
    index.value = 0
  },
)
function select(i, manual = true) {
  backwards.value = i < index.value
  index.value = (i + props.features.length) % props.features.length
  if (manual) paused.value = true
}
function keyboard(e) {
  const target = { ArrowLeft: index.value - 1, ArrowRight: index.value + 1, Home: 0, End: props.features.length - 1 }[
    e.key
  ]
  if (target == null) return
  e.preventDefault()
  select(target)
  tabs.value[index.value]?.focus({ preventScroll: true })
}
let start
function swipe(e) {
  if (!start) return
  const dx = e.changedTouches[0].clientX - start.clientX
  if (Math.abs(dx) > Math.max(42, Math.abs(e.changedTouches[0].clientY - start.clientY)))
    select(index.value - Math.sign(dx))
  start = null
}
const size = (text, max) => `${Math.min(max, 86 / Math.max(1, text?.length || 0))}cqw`
</script>

<template>
  <section
    v-if="active"
    class="broadcast"
    aria-label="Matchday highlights"
    aria-roledescription="carousel"
    @keydown="keyboard"
  >
    <div
      class="stage"
      @focusin="paused = true"
      @touchstart.passive="start = $event.touches[0]"
      @touchend.passive="swipe"
      :aria-live="paused || reduced ? 'polite' : 'off'"
    >
      <Transition
        :name="backwards ? 'prev' : 'next'"
        @before-leave="(el) => (el.inert = true)"
        @before-enter="(el) => (el.inert = false)"
      >
        <article :key="active.title + active.player.id" class="feature" :class="active.color">
          <div class="label">
            <span v-if="active.week">GW{{ active.week }}　/　</span>{{ active.title }}
          </div>
          <h2>
            <span :style="{ fontSize: size(active.player.first_name, 9.1) }">{{ active.player.first_name }}</span>
            <span :style="{ fontSize: size(active.player.second_name || active.player.web_name, 11) }">{{
              active.player.second_name || active.player.web_name
            }}</span>
          </h2>
          <p>
            <template v-if="active.club">{{ active.club }} / </template
            ><template v-if="active.player.now_cost"> £{{ (active.player.now_cost / 10).toFixed(1) }}m / </template
            >{{ active.metric }}
          </p>
          <NuxtLink :to="active.to" class="match-cta">{{ active.action }} <span aria-hidden="true">→</span></NuxtLink>
          <div class="portrait" :class="{ frozen: paused }">
            <img
              v-if="active.player.badge"
              :src="`https://resources.premierleague.com/premierleague/badges/t${active.player.badge}.png`"
              alt=""
              class="h-full w-full object-contain p-6"
            />
            <PlayerPortrait v-else :player="active.player" priority />
          </div>
        </article>
      </Transition>
    </div>
    <div v-if="features.length > 1" class="controls" :class="{ frozen: paused }">
      <button
        v-for="(item, i) in features"
        :key="item.title"
        ref="tabs"
        :aria-pressed="item === active"
        @click="select(i)"
      >
        {{ item.title }}<i v-if="item === active" @animationend="select(index + 1, false)" />
      </button>
      <button
        v-if="!reduced"
        class="toggle"
        :aria-label="paused ? 'Resume highlights' : 'Pause highlights'"
        @click="paused = !paused"
      >
        <UIcon :name="paused ? 'i-lucide-play' : 'i-lucide-pause'" /><span>{{ paused ? 'Play' : 'Pause' }}</span>
      </button>
    </div>
  </section>
</template>

<style scoped>
.broadcast {
  container-type: inline-size;
  color: white;
  background: #101f3a;
}
.stage {
  position: relative;
  overflow: hidden;
  height: 45cqw;
  touch-action: pan-y pinch-zoom;
}
.feature {
  --base: #10216b;
  --pop: #305aff;
  isolation: isolate;
  position: absolute;
  inset: 0;
  padding: 4cqw;
  overflow: hidden;
  background: linear-gradient(110deg, var(--base) 36%, var(--pop));
  display: flex;
  align-items: flex-start;
  flex-direction: column;
  justify-content: center;
}
.purple {
  --base: #331374;
  --pop: #9350fc;
}
.teal {
  --base: #004153;
  --pop: #00acaa;
}
.red {
  --base: #641235;
  --pop: #fa3650;
}
.orange {
  --base: #612039;
  --pop: #ff7433;
}
.feature:before {
  content: '';
  position: absolute;
  inset: 0 -15% 0 46%;
  background: repeating-linear-gradient(122deg, transparent 0 5cqw, #050f395c 5cqw 5.7cqw);
  transform: skew(-9deg);
  z-index: -2;
}
.feature:after {
  content: '';
  position: absolute;
  width: 48cqw;
  aspect-ratio: 1;
  right: 1%;
  top: 1cqw;
  background: radial-gradient(
    circle,
    transparent calc(20cqw - 1px),
    #ffffff85 20cqw,
    transparent calc(20cqw + 1px) calc(21.6cqw - 1px),
    #ffffff65 21.6cqw,
    transparent calc(21.6cqw + 1px) calc(23.2cqw - 1px),
    #ffffff65 23.2cqw,
    transparent calc(23.2cqw + 1px)
  );
  z-index: -2;
}
.portrait {
  position: absolute;
  bottom: 0;
  right: 6%;
  width: 39%;
  height: 97%;
  z-index: -1;
  transform-origin: center bottom;
  animation: arrive 6s ease-out both;
}
.label {
  font-size: max(11px, 1.65cqw);
  color: var(--match-yellow);
  font-weight: 900;
  letter-spacing: 0.06em;
  text-transform: uppercase;
}
h2 {
  font: 400 1rem/1.06 var(--match-face);
  text-transform: uppercase;
  margin: 2cqw 0 1.6cqw;
  width: 53%;
  overflow-wrap: anywhere;
}
h2 span {
  display: block;
}
p {
  font: bold max(12px, 1.85cqw)/1.35 Arial;
  margin-bottom: 2.4cqw;
  word-spacing: 0.25em;
  max-width: 54%;
}
.match-cta {
  font-size: max(13px, 1.8cqw);
}
.controls {
  display: flex;
  gap: 2.4cqw;
  padding: 0 4cqw;
  font-size: max(12px, 1.46cqw);
  font-weight: bold;
  color: var(--match-muted);
}
button {
  cursor: pointer;
  position: relative;
  min-height: max(48px, 6cqw);
  line-height: 1.2;
}
button:before,
i {
  content: '';
  position: absolute;
  inset: auto 0 0;
  height: max(3px, 0.32cqw);
  background: #ffffff25;
}
i {
  background: var(--match-yellow);
  transform-origin: left;
  animation: progress 6s linear both;
}
.frozen i,
.portrait.frozen {
  animation-play-state: paused;
}
.frozen button[aria-pressed='true'] {
  color: var(--match-yellow);
}
button[aria-pressed='true'],
button:hover {
  color: white;
}
.toggle {
  margin-left: auto;
  display: flex;
  align-items: center;
  gap: 0.5em;
  color: var(--match-yellow);
  min-width: 32px;
  justify-content: center;
}
.toggle:before {
  display: none;
}
.next-enter-active,
.prev-enter-active,
.next-leave-active,
.prev-leave-active {
  transition: transform 0.68s cubic-bezier(0.72, 0, 0.23, 1);
}
.next-enter-from,
.prev-leave-to {
  transform: translateX(100%);
}
.next-leave-to,
.prev-enter-from {
  transform: translateX(-100%);
}
[class*='-leave-active'] {
  visibility: visible;
  pointer-events: none;
}
@keyframes progress {
  from {
    transform: scaleX(0);
  }
}
@keyframes arrive {
  0% {
    transform: translate(6%, 3%) scale(0.95);
  }
  18% {
    transform: none;
  }
  100% {
    transform: scale(1.035);
  }
}
@container (max-width:600px) {
  .stage {
    height: max(255px, 60cqw);
  }
  .portrait {
    right: 0;
    width: 47%;
  }
  p {
    word-spacing: 0;
    margin: 1.5cqw 0 3cqw;
  }
  .toggle span:last-child {
    display: none;
  }
  h2 {
    margin-top: 4cqw;
  }
  .controls {
    gap: 2cqw;
    justify-content: space-between;
  }
  .toggle {
    margin-left: 0;
  }
}
@media (prefers-reduced-motion: reduce) {
  .broadcast * {
    animation: none !important;
    transition: none !important;
  }
}
@container (max-width:365px) {
  .controls {
    font-size: 11px;
  }
  .match-cta {
    gap: 0.6em;
    font-size: 12px;
  }
  .label {
    font-size: 10px;
  }
}
</style>
