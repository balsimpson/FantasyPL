<script setup lang="ts">
import type { Ref } from 'vue'
import { useSchedulerCanvas } from '~/composables/useSchedulerCanvas'
import { useWallpaperExport } from '~/composables/useWallpaperExport'
import type { useWallpaperStudio } from '~/composables/useWallpaperStudio'
import { clubDesigns, isWallpaperColour, wallpaperArtboard, wallpaperFilename, type ClubDesign, type WallpaperDesignId, type WallpaperPalette } from '~/utils/wallpaper'
import { describeRemix, finishPalette, remixAspectLabels, remixAspects, remixPaletteList } from '~/utils/wallpaper-remix'
import { getDeviceGuides, getDeviceZones, overlaps } from '~/utils/wallpaper-devices'
import WallpaperStage from '~/components/wallpaper/WallpaperStage.vue'
import WallpaperPlayerPicker from '~/components/wallpaper/WallpaperPlayerPicker.vue'
import WallpaperDesignPanel from '~/components/wallpaper/WallpaperDesignPanel.vue'
import WallpaperStatsPanel from '~/components/wallpaper/WallpaperStatsPanel.vue'
import WallpaperInspector from '~/components/wallpaper/WallpaperInspector.vue'
import WallpaperClubPicker from './WallpaperClubPicker.vue'
import WallpaperClubPanel from './WallpaperClubPanel.vue'

const props = defineProps<{ studio: ReturnType<typeof useWallpaperStudio> }>()
const { clubMode, teams, team, clubModelFor } = props.studio
const showClock = ref(true)
const { players, player, prefs, prefsError, design, palette, stats, model, modelFor, layouts, interacting, now, remix, requestedMissing, setStat, resetStats, canResetTemplate, resetTemplate,
  recipe, styleKey, canGoBack, previousRemix, toggleLock, leaveRemix } = props.studio
const clubName = computed(() => clubDesigns.find(item => item.id === prefs.value.clubDesign)?.name)

const stage = useTemplateRef<InstanceType<typeof WallpaperStage>>('stage')
const surface = computed(() => (stage.value?.surface as HTMLElement | null | undefined) ?? null)
const fitTick = useState('wallpaper-fit-tick', () => 0)
const revision = computed(() => JSON.stringify([model.value, prefs.value.device, fitTick.value]))
const artboard = computed(() => ({ ...wallpaperArtboard, guides: getDeviceGuides(prefs.value.device) }))
const canvas = useSchedulerCanvas(() => stage.value?.getArtwork(), surface as unknown as Ref<HTMLElement | null>, computed(() => Boolean(model.value)), revision, layouts, { artboard })
watch(canvas.dragging, value => { interacting.value = value })
watch(() => [clubMode.value, prefs.value.clubDesign, team.value?.code, prefs.value.design, prefs.value.remix, player.value?.code], () => { canvas.navigateGroup(''); canvas.select('') })

const zones = computed(() => getDeviceZones(prefs.value.device))
const clockWarning = computed(() => {
  const clock = zones.value.find(zone => zone.id === 'clock')
  if (!clock) return ''
  const ids = clubMode.value ? ['brand', 'player-name', 'caption'] : design.value.dataIds
  const covered = canvas.elements.value.find(item => !item.parentId && ids.includes(item.id) && !layouts.layout.value[item.id]?.hidden && overlaps(item, clock))
  return covered ? `The clock covers the ${covered.label.toLowerCase()}` : ''
})

const confirmReset = ref(false)
const hiddenItems = computed(() => canvas.elements.value.filter(item => layouts.layout.value[item.id]?.hidden))
const layerItems = computed(() => {
  const visible = canvas.elements.value.filter(item => !item.parentId && !layouts.layout.value[item.id]?.hidden)
  return [
    visible.map(item => ({
      label: item.label,
      icon: canvas.selectedId.value === item.id ? 'i-lucide-check' : 'i-lucide-square-dashed',
      onSelect: () => {
        canvas.navigateGroup('')
        canvas.select(item.id)
      },
    })),
    hiddenItems.value.length ? [
      { label: 'Hidden items', type: 'label' as const },
      ...hiddenItems.value.map(item => ({
        label: `Show ${item.label}`,
        icon: 'i-lucide-eye',
        onSelect: () => {
          const layout = { ...layouts.layout.value }
          let ancestor: typeof item | undefined = item
          while (ancestor) {
            const id = ancestor.id
            if (layout[id]?.hidden) {
              const { hidden: _hidden, ...rest } = layout[id]!
              layout[id] = rest
            }
            const parentId = ancestor.parentId
            ancestor = canvas.elements.value.find(element => element.id === parentId)
          }
          layouts.change(layout)
        },
      })),
    ] : [],
  ]
})
function resetLayout() {
  canvas.finish()
  resetTemplate()
  canvas.navigateGroup('')
  confirmReset.value = false
}

// Mobile panels sit below the phone, so the preview shrinks instead of being covered.
type Sheet = 'player' | 'design' | 'stats'
const sheet = ref<Sheet | null>(null)
const isMobile = ref(false)
let media: MediaQueryList | undefined
const syncMedia = () => { isMobile.value = !media?.matches }
onMounted(() => { media = window.matchMedia('(min-width: 64rem)'); syncMedia(); media.addEventListener('change', syncMedia) })
onBeforeUnmount(() => media?.removeEventListener('change', syncMedia))
const tabs = computed<{ id: Sheet; label: string; icon: string }[]>(() => [
  { id: 'player', label: clubMode.value ? 'Choose club' : 'Choose player', icon: clubMode.value ? 'i-lucide-shield' : 'i-lucide-user-round' },
  { id: 'design', label: 'Design', icon: 'i-lucide-swatch-book' },
  ...(!clubMode.value ? [{ id: 'stats' as const, label: 'Stats', icon: 'i-lucide-chart-no-axes-column' }] : []),
])
function switchMode(club: boolean) {
  canvas.finish()
  if (layouts.dirty.value) layouts.save()
  sheet.value = null
  if (club && team.value && prefs.value.clubCode == null) prefs.value.clubCode = team.value.code
  clubMode.value = club
}
function selectClub(code: number) {
  if (team.value?.code !== code) prefs.value.clubTitle = undefined
  prefs.value.clubCode = code
  sheet.value = null
}
function setClubDesign(id: ClubDesign) {
  canvas.finish()
  if (layouts.dirty.value) layouts.save()
  prefs.value.clubDesign = id
}
function toggleSheet(id: Sheet) {
  canvas.select('')
  sheet.value = sheet.value === id ? null : id
}

function selectPlayer(code: number) {
  prefs.value.playerCode = code
  if (isMobile.value) sheet.value = null
}
function setDesign(id: WallpaperDesignId) {
  canvas.finish()
  if (layouts.dirty.value) layouts.save()
  const palettes = palette.value === 'custom' ? { ...prefs.value.palettes, [id]: 'custom' as const } : prefs.value.palettes
  leaveRemix()
  prefs.value = { ...prefs.value, design: id, backdrop: null, palettes }
  canvas.navigateGroup('')
}
function backDice() {
  canvas.finish()
  if (layouts.dirty.value) layouts.save()
  previousRemix()
  canvas.navigateGroup('')
}
const lockItems = computed(() => [
  [{ label: 'Keep when remixing', type: 'label' as const }],
  remixAspects.map(aspect => ({
    label: remixAspectLabels[aspect],
    type: 'checkbox' as const,
    checked: prefs.value.locks.includes(aspect),
    disabled: !recipe.value,
    onUpdateChecked: () => toggleLock(aspect),
    onSelect: (event: Event) => event.preventDefault(),
  })),
])
const remixLabel = computed(() => recipe.value ? describeRemix(recipe.value) : '')
// Remix swatches preview the palette set each colour mode draws from.
const remixColourFor = (value: WallpaperPalette) => {
  const current = player.value
  if (!current) return { field: '#000000', alt: '#ffffff' }
  const first = finishPalette(remixPaletteList(value, current.clubCode, prefs.value.background)[0]!)
  return value === 'signature' && recipe.value && prefs.value.palettes.remix !== 'club' && prefs.value.palettes.remix !== 'custom' ? recipe.value.colours : first
}
function rollDice() {
  canvas.finish()
  if (layouts.dirty.value) layouts.save()
  remix()
  canvas.navigateGroup('')
}
function setBackground(value: string) {
  if (!isWallpaperColour(value)) return
  prefs.value.background = value
  setPalette('custom')
}
const setPalette = (value: WallpaperPalette) => { prefs.value.palettes = { ...prefs.value.palettes, [styleKey.value]: value } }
const setText = (value: string) => { prefs.value.texts = { ...prefs.value.texts, [styleKey.value]: value } }
const statsCustomised = computed(() => Boolean(player.value && prefs.value.stats[player.value.positionShort]))
const exportRequest = computed(() => {
  const artwork = model.value
  if (!artwork) return null
  const device = prefs.value.device
  const filename = 'team' in artwork
    ? wallpaperFilename(artwork.team, `club-${artwork.design}`, device)
    : wallpaperFilename(artwork.player, artwork.recipe ? `remix-${artwork.recipe.code}` : artwork.design, device)
  return { artwork, device, filename, fit: fitTick.value }
})
const exporter = useWallpaperExport(() => stage.value?.getArtwork(), exportRequest, canvas.dragging)
const toast = useToast()
watch(exporter.error, message => {
  if (message) toast.add({ title: 'Couldn’t download wallpaper', description: message, color: 'error' })
})
const status = computed(() => (exporter.busy.value && exporter.phase.value) || layouts.storageError.value || prefsError.value || clockWarning.value || (layouts.dirty.value ? 'Saving…' : layouts.notice.value))
const statusTone = computed(() => layouts.storageError.value || prefsError.value ? 'text-red-300' : clockWarning.value && status.value === clockWarning.value ? 'text-amber-300' : 'text-stone-400')
function save() {
  if (!model.value) return
  canvas.select('')
  exporter.download()
}

const segment = (active: boolean) => active ? 'bg-[#295aff] text-white' : 'text-[#b6c6e2] hover:text-white'
const toolButton = 'size-9 justify-center rounded-full text-stone-300 hover:bg-white/10 hover:text-white'
</script>

<template>
  <div class="studio site-content-rail flex h-[calc(100dvh-4.25rem-env(safe-area-inset-top))] min-h-[39rem] flex-col text-white lg:grid lg:h-[calc(100dvh-5.5rem-env(safe-area-inset-top))] lg:grid-cols-[minmax(15rem,1fr)_minmax(24rem,1.95fr)_minmax(16rem,1fr)] lg:grid-rows-[auto_minmax(0,1fr)] lg:gap-x-6 lg:pb-5">
    <header class="col-span-full flex shrink-0 items-center justify-between gap-2 py-3 lg:py-5">
      <h1 class="workspace-title flex items-center gap-2 text-white"><span class="hidden h-7 w-4 -skew-x-[23deg] border-x-[6px] border-[#ffe94d] sm:block" />Wallpaper studio</h1>
      <div class="flex rounded-lg bg-[#101f3a] p-1 text-xs font-bold lg:text-sm" role="group" aria-label="Wallpaper subject">
        <button v-for="mode in ['Player', 'Club']" :key="mode" type="button" :aria-pressed="clubMode === (mode === 'Club')" class="flex h-9 items-center justify-center gap-2 rounded-md px-3 text-[#b6c6e2] hover:text-white aria-pressed:bg-[#295aff] aria-pressed:text-white lg:w-32" @click="switchMode(mode === 'Club')">
          <UIcon class="hidden size-4 sm:block" :name="mode === 'Club' ? 'i-lucide-shield' : 'i-lucide-user-round'" />{{ mode }}
        </button>
      </div>
    </header>
    <aside class="wp-rise order-2 min-h-0 flex-col lg:order-none lg:flex" :class="sheet === 'player' ? 'flex h-[32dvh] py-2 lg:h-auto lg:py-0' : 'hidden'" style="--wp-delay: 40ms">
      <h2 class="wp-label hidden lg:block">{{ clubMode ? 'Choose club' : 'Choose player' }}</h2>
      <WallpaperClubPicker v-if="clubMode" :teams="teams" :selected="team?.code" class="flex-1" @select="selectClub" />
      <WallpaperPlayerPicker v-else :players="players" :selected-code="player?.code" class="min-h-0 flex-1" @select="selectPlayer" />
    </aside>

    <!-- Phone preview -->
    <section class="preview flex min-h-0 min-w-0 flex-1 flex-col rounded-xl" aria-label="Wallpaper preview">
      <div class="wp-rise flex shrink-0 flex-wrap items-center justify-between gap-1 p-2 pb-0 lg:p-3 lg:pb-0" style="--wp-delay: 80ms">
        <div class="flex rounded-md bg-[#081329]/80 p-0.5" role="group" aria-label="Phone">
          <button v-for="item in (['iphone', 'android'] as const)" :key="item" type="button" :aria-pressed="prefs.device === item" class="h-8 rounded px-2 text-xs font-semibold transition-colors lg:px-3" :class="segment(prefs.device === item)" @click="prefs.device = item">{{ item === 'iphone' ? 'iPhone' : 'Android' }}</button>
        </div>
        <div class="flex items-center gap-1">
          <template v-if="!clubMode">
          <UTooltip text="Previous remix">
            <UButton icon="i-lucide-undo-dot" color="neutral" variant="ghost" size="sm" aria-label="Previous remix" :disabled="!canGoBack" @click="backDice" />
          </UTooltip>
          <div class="flex items-center bg-[#ffe94d]/12">
            <UTooltip text="Remix: build a new design">
              <UButton icon="i-lucide-dices" label="Remix" color="primary" variant="ghost" size="sm" class="rounded-none font-semibold" aria-label="Remix wallpaper" :disabled="!player" @click="rollDice" />
            </UTooltip>
            <UDropdownMenu :items="lockItems" :content="{ align: 'end' }">
              <UButton :icon="prefs.locks.length && recipe ? 'i-lucide-lock' : 'i-lucide-chevron-down'" color="primary" variant="ghost" size="sm" class="rounded-none border-l border-[#ffe94d]/20" :aria-label="prefs.locks.length ? `Remix locks, ${prefs.locks.length} kept` : 'Remix locks'" />
            </UDropdownMenu>
          </div>
          </template>
          <UTooltip text="Reset template">
            <UButton icon="i-lucide-rotate-ccw" color="neutral" variant="ghost" size="sm" aria-label="Reset template" :disabled="!canResetTemplate" @click="confirmReset = true" />
          </UTooltip>
        </div>
      </div>

      <p v-if="!clubMode && requestedMissing" class="mx-4 mt-2 text-xs text-amber-300" role="status">That player isn’t in the current FPL data, so the top scorer is shown instead.</p>
      <p v-if="clubMode && prefs.clubCode != null && team?.code !== prefs.clubCode" class="mx-4 mt-2 text-xs text-amber-300" role="status">That club isn’t in the current FPL data. Showing {{ team?.name }} instead.</p>

      <div class="relative min-h-0 flex-1 px-4 py-3 lg:px-0 lg:py-4">
        <WallpaperStage v-if="model" ref="stage" :model="model" :canvas="canvas" :layout="layouts.layout.value" :device="prefs.device" :zones="zones" :now="now" :show-clock="showClock">
          <WallpaperInspector :key="canvas.selectedId.value" :canvas="canvas" :editor="layouts" :artwork="() => stage?.getArtwork()" :model="model" />
        </WallpaperStage>
      </div>

      <div class="wp-rise flex shrink-0 justify-center" style="--wp-delay: 140ms">
        <div class="flex h-12 max-w-full items-center gap-0.5 rounded-full bg-[#081329] px-1.5 ring-1 ring-white/15" role="toolbar" aria-label="Wallpaper tools">
          <UTooltip text="Undo"><UButton icon="i-lucide-undo-2" color="neutral" variant="ghost" :class="toolButton" aria-label="Undo" :disabled="!layouts.canUndo.value" @click="layouts.undo()" /></UTooltip>
          <UTooltip text="Redo"><UButton icon="i-lucide-redo-2" color="neutral" variant="ghost" :class="toolButton" aria-label="Redo" :disabled="!layouts.canRedo.value" @click="layouts.redo()" /></UTooltip>
          <UTooltip text="Snap to guides"><UButton icon="i-lucide-magnet" color="neutral" variant="ghost" class="size-9 justify-center rounded-full hover:bg-white/10 hover:text-white" :class="canvas.snapping.value ? 'bg-white/10 text-[#ffe94d]' : 'text-stone-300'" aria-label="Snap to guides" :aria-pressed="canvas.snapping.value" @click="canvas.snapping.value = !canvas.snapping.value" /></UTooltip>
          <UDropdownMenu :items="layerItems" :content="{ align: 'center', side: 'top' }">
            <UButton icon="i-lucide-layers" :color="hiddenItems.length ? 'primary' : 'neutral'" variant="ghost" class="size-9 justify-center rounded-full" :aria-label="hiddenItems.length ? `Items and layout, ${hiddenItems.length} hidden` : 'Items and layout'" :title="hiddenItems.length ? 'Show hidden items' : 'Items and layout'" />
          </UDropdownMenu>
          <UTooltip text="Preview lock screen"><UButton icon="i-lucide-clock-3" color="neutral" variant="ghost" :class="[toolButton, showClock && 'text-[#ffe94d]!']" aria-label="Preview lock screen" :aria-pressed="showClock" @click="showClock = !showClock" /></UTooltip>
          <UButton label="Download" icon="i-lucide-download" color="primary" class="ml-1 h-9 rounded-full bg-[#ffe94d] px-3 text-xs font-bold text-[#081329] hover:bg-yellow-200 sm:px-5 sm:text-sm" :loading="exporter.busy.value" :disabled="!model || canvas.dragging.value" @click="save" />
        </div>
      </div>
      <p class="shrink-0 px-3 py-2 text-center text-[11px]" :class="status ? statusTone : 'text-[#b6c6e2]'" role="status" aria-live="polite">{{ status || `PNG · 1296 × ${prefs.device === 'iphone' ? 2808 : 2880} · Artwork only` }}</p>
    </section>
    <nav class="order-3 flex shrink-0 pb-[env(safe-area-inset-bottom)] lg:hidden" aria-label="Wallpaper settings">
      <button v-for="tab in tabs" :key="tab.id" type="button" class="flex h-14 flex-1 flex-col items-center justify-center gap-1 text-[11px] font-semibold transition-colors" :class="sheet === tab.id ? 'text-[#ffe94d]' : 'text-[#b6c6e2]'" :aria-expanded="sheet === tab.id" @click="toggleSheet(tab.id)">
        <UIcon :name="tab.icon" class="size-5" aria-hidden="true" />{{ tab.label }}
      </button>
    </nav>
    <aside class="wp-rise order-2 max-h-[33dvh] min-h-0 min-w-0 shrink-0 overflow-x-hidden overflow-y-auto overscroll-contain px-1 py-3 lg:order-none lg:block lg:max-h-none lg:py-0" :class="sheet === 'design' || sheet === 'stats' ? 'block' : 'hidden'" style="--wp-delay: 120ms">
      <WallpaperClubPanel v-if="model && 'team' in model" :model="model" :model-for="clubModelFor" :title="prefs.clubTitle" :background="prefs.clubBackground" @design="setClubDesign" @background="prefs.clubBackground = $event" @title="prefs.clubTitle = $event" />
      <div v-else-if="player" class="space-y-5">
        <WallpaperDesignPanel v-if="!isMobile || sheet === 'design'" :row="isMobile" :design="prefs.design" :backdrop="prefs.backdrop" :palette="palette" :club-code="player.clubCode" :club="player.club" :model-for="modelFor" :background="prefs.background ?? model?.colours.field" :remix="recipe && model ? { label: remixLabel, model } : null" :colour-for="recipe ? remixColourFor : undefined" @update:background="setBackground" @update:design="setDesign" @update:palette="setPalette" />
        <div v-if="!isMobile || sheet === 'stats'" class="lg:border-t lg:border-white/10 lg:pt-4">
          <h2 class="wp-label">Stats</h2>
          <WallpaperStatsPanel :design="design" :player="player" :stats="stats" :text="prefs.texts[styleKey] ?? ''" :customised="statsCustomised" @stat="setStat" @text="setText" @reset="resetStats" />
        </div>
      </div>
    </aside>

    <UModal v-model:open="confirmReset" :title="`Reset ${clubMode ? clubName : design.name}?`" :description="clubMode ? 'Restores the club colours, name and layer positions. You can undo this.' : 'Restores the template colours, backdrop, text, layers and recommended stats. You can undo this.'" :ui="{ content: 'rounded-none sm:max-w-sm border-t-2 border-t-[#ffe94d] bg-[#12213e]', footer: 'justify-end gap-2' }">
      <template #footer>
        <UButton label="Cancel" color="neutral" variant="ghost" @click="confirmReset = false" />
        <UButton label="Reset template" color="primary" @click="resetLayout" />
      </template>
    </UModal>
  </div>
</template>

<style scoped>
/* Resizing the phone to open a panel must not scroll the entire workspace. */
.studio { overflow-anchor: none; }
.preview {
  background: repeating-radial-gradient(circle at center, transparent 0 34px, #94baff19 35px, transparent 36px),
    linear-gradient(140deg, #091a43 5%, #2450d3a8 52%, #091933 97%),
    repeating-linear-gradient(113deg, #102669 0 50px, #0c1f57 51px 65px);
}
.studio :deep(.wp-label) {
  font: 400 1.26rem/1.2 var(--match-face);
  text-transform: uppercase;
  color: white;
  letter-spacing: .02em;
  margin-bottom: .75rem;
}
.studio :deep(button:focus-visible) { outline: 2px solid #ffe94d; outline-offset: -2px; }
@media (max-width: 360px) {
  .studio { padding-inline: .5rem; }
  .studio .workspace-title { font-size: 1.1rem; }
  .studio [role=toolbar] :deep(button) { padding-inline: .375rem; }
}
/* One shared, subtle entrance for the studio's regions. */
.wp-rise { animation: wp-rise 420ms cubic-bezier(0.2, 0.7, 0.2, 1) both; animation-delay: var(--wp-delay, 0ms); }
@keyframes wp-rise { from { opacity: 0; transform: translateY(6px); } to { opacity: 1; transform: none; } }
@media (prefers-reduced-motion: reduce) { .wp-rise { animation: none; } }
</style>
