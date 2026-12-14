<template>
	<span
		class="relative grid h-full w-full place-items-center overflow-hidden"
		:style="fillFrame ? { position: 'absolute', inset: '0', zIndex: 0, width: '100%', height: '100%' } : undefined"
		:aria-hidden="alt ? undefined : 'true'"
		:role="alt && imageState === 'icon' ? 'img' : undefined"
		:aria-label="alt && imageState === 'icon' ? `${alt} portrait unavailable` : undefined"
	>
		<UIcon v-if="!imageLoaded && (!priority || imageState === 'icon')" name="i-lucide-user-round" class="absolute z-0 size-10 text-white/70" aria-hidden="true" />
		<img
			v-if="imageSource"
			ref="imageElement"
			:key="imageSource"
			:src="imageSource"
			:alt="alt"
			width="110"
			height="140"
			:loading="exportable || priority ? 'eager' : 'lazy'"
			decoding="async"
			class="absolute inset-0 z-10 h-full w-full object-contain object-bottom"
			:style="fillFrame ? { position: 'absolute', inset: '0', width: '100%', height: '100%', objectFit: 'cover', objectPosition: framePosition } : undefined"
			:class="[priority || imageLoaded ? 'opacity-100' : 'opacity-0', exportable ? '' : 'transition duration-150', hover ? 'motion-safe:group-hover:scale-[1.04]' : '']"
			@load="imageLoaded = true"
			@error="handleImageError"
		/>
	</span>
</template>

<script setup>
const props = defineProps({
	player: { type: Object, required: true },
	alt: { type: String, default: "" },
	hover: { type: Boolean, default: false },
	fillFrame: { type: Boolean, default: false },
	framePosition: { type: String, default: 'center center' },
	exportable: { type: Boolean, default: false },
	priority: Boolean,
});

const imageLoaded = ref(false);
const imageElement = ref(null);
const playerImageUrl = computed(() => {
	const code = String(props.player?.code ?? "").trim();
	if (!/^\d+$/.test(code)) return null;
	const url = `https://resources.premierleague.com/premierleague25/photos/players/110x140/${code}.png`;
	return props.exportable ? `/api/image-proxy/player-${code}?url=${encodeURIComponent(url)}` : url;
});
const imageState = ref(playerImageUrl.value ? "player" : "fallback");
const imageSource = computed(() => imageState.value === "player" ? playerImageUrl.value : imageState.value === "fallback" ? "/fallback.png" : null);

watch(playerImageUrl, (url) => {
	imageState.value = url ? "player" : "fallback";
	imageLoaded.value = false;
});

onMounted(() => {
	const image = imageElement.value;
	if (!image?.complete) return;
	if (image.naturalWidth > 0) imageLoaded.value = true;
	else handleImageError();
});

const handleImageError = () => {
	imageLoaded.value = false;
	imageState.value = imageState.value === "player" ? "fallback" : "icon";
};
</script>
