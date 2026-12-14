<template>
	<main id="main-content" class="site-content-rail flex w-full min-w-0 flex-col gap-6 pb-8 text-stone-50">
		<section v-if="error" class="space-y-4 py-8" aria-live="polite">
			<UAlert color="error" variant="soft" :title="managerErrorTitle" :description="managerErrorDescription" />
			<div class="flex flex-wrap gap-3">
				<UButton v-if="managerLookupUnavailable" icon="i-lucide-refresh-cw" color="primary" :loading="pending" @click="refresh">Try again</UButton>
				<UButton to="/manager" icon="i-lucide-arrow-left" color="neutral" variant="outline">Enter another Team ID</UButton>
			</div>
		</section>

		<template v-else-if="managerData">
			<div class="-mx-4 sm:-mx-6 lg:-mx-8">
				<ManagerScoreboard :manager="managerData" :manager-name="managerDisplayName" :squad="squadState" />
				<div class="flex flex-wrap items-center justify-between gap-2 border-y border-white/10 bg-[#101f3a] px-4 py-2 sm:px-8">
					<nav v-if="hasPicks" aria-label="Team sections" class="flex gap-3 text-xs font-bold text-primary sm:gap-5 sm:text-sm">
						<a href="#planner" class="py-2 hover:underline">Planner</a>
						<a href="#squad" class="py-2 hover:underline">Squad</a>
						<a v-if="planner.selectedRecommendations.value?.suggestions?.length" href="#transfers" class="py-2 hover:underline">Transfers</a>
					</nav>
					<div class="flex items-center gap-1 md:ml-auto md:gap-2">
						<ManagerShareButton :title="managerData.name" :url="canonicalUrl" />
						<ManagerLeaguesPanel :leagues="decoratedClassicLeagues" :manager-name="managerDisplayName" />
						<UButton to="/" icon="i-lucide-arrow-left" color="neutral" variant="ghost" size="sm" class="size-9 justify-center rounded-full border border-white/10 bg-white/[0.04] p-0 text-stone-300 hover:border-lime-300/30 hover:bg-lime-300/10 hover:text-lime-200 focus-visible:bg-lime-300/10 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-lime-300" aria-label="Back to home" />
					</div>
					<div class="flex flex-wrap items-center gap-2">
						<ManagerTeamImageButton v-if="squadState?.startingXI?.length === 11" :key="`${id}-${managerData.current_event}`" :manager="managerData" :squad="squadState" />
						<MyTeamControl :manager-id="id" :team-name="managerData.name" :manager-name="managerDisplayName" />
					</div>
				</div>
				<HomeDeadlinePanel
					class="manager-deadline"
					:key="id"
					:deadline="planner.deadline.value"
					:gameweek="planner.deadlineGameweek.value"
					:loading="isSquadLoading"
					:error="Boolean(planner.error.value)"
					:calendar-team="{ id, teamName: managerData.name }"
					@expired="refresh"
				/>
			</div>
			<ManagerGameweekPlanner v-if="hasPicks" id="planner" tabindex="-1" :published-gameweek="managerData.current_event"
				:gameweeks="planner.gameweeks.value" :plans="planner.plans.value" :rows="planner.rows.value"
				:selected-plan="planner.selectedPlan.value"
				:pending="isSquadLoading" :error="planner.error.value"
				@select="planner.selectGameweek" @retry="refreshSquad" />

			<ManagerSquadBoard v-if="hasPicks" id="squad" tabindex="-1" :key="id" :squad="planner.displaySquad.value"
				:planning-gameweek="planner.previewActive.value ? planner.selectedPlan.value?.gameweek : null"
				:fixture-gameweek="planner.selectedPlan.value?.gameweek" :fixture-rows="planner.displayRows.value"
				:published-gameweek="managerData.current_event" :gameweek-points="managerData.summary_event_points" :season-points="managerData.summary_overall_points"
				:published-squad="squadState" :plans="planner.plans.value" @preview="planner.showPreview" @published="planner.showPublished" />
			<section v-else-if="isSquadLoading" class="space-y-4" role="status" aria-label="Loading squad">
				<USkeleton class="h-10 w-48 motion-reduce:animate-none" /><USkeleton class="h-[36rem] w-full rounded-2xl motion-reduce:animate-none" />
			</section>
			<section v-else class="space-y-2 py-4">
				<h2 class="match-heading">Squad unavailable</h2>
				<p class="text-sm text-stone-400">{{ squadError ? 'The squad could not load. Try again shortly.' : 'The squad for this manager is not available yet.' }}</p>
				<UButton v-if="squadError" icon="i-lucide-refresh-cw" color="primary" variant="soft" @click="refreshSquad">Try again</UButton>
			</section>
			<ManagerTransferRecommendations v-if="planner.selectedRecommendations.value" id="transfers" tabindex="-1" :result="planner.selectedRecommendations.value" />
			<a v-if="hasPicks" class="self-center py-3 text-sm font-bold text-primary hover:underline" href="#planner">↑ Back to planner</a>
		</template>

		<section v-else class="space-y-6 py-4" role="status">
			<p class="text-lg font-semibold text-stone-300">Loading your FPL team…</p>
			<div class="grid grid-cols-2 gap-6 sm:grid-cols-4">
				<USkeleton v-for="item in 4" :key="item" class="h-20 rounded-xl motion-reduce:animate-none" />
			</div>
			<USkeleton class="h-48 w-full rounded-2xl motion-reduce:animate-none" />
		</section>
	</main>
</template>

<script setup>
	import { useManagerPage } from "~/composables/useManagerPage";
	import ManagerShareButton from "~/components/ManagerShareButton.vue";

	const route = useRoute();
	const id = computed(() => String(route.params.id ?? ""));
	const canonicalUrl = useCanonicalUrl();

	useHead({
		link: [{ rel: "canonical", href: canonicalUrl }],
	});

	const numberFormatter = new Intl.NumberFormat("en-GB");

const formatNumber = (value) => {
	if (value === null || value === undefined || value === "") return "-";

	const numericValue = Number(value);
	return Number.isNaN(numericValue) ? String(value) : numberFormatter.format(numericValue);
};

const getRankMovement = (league) => {
	const currentRank = Number(league?.entry_rank);
	const lastRank = Number(league?.entry_last_rank);

	if (!Number.isFinite(currentRank) || !Number.isFinite(lastRank) || currentRank === 0 || lastRank === 0) {
		return {
			color: "neutral",
			detail: "-",
			icon: "i-lucide-minus",
			label: "No movement",
		};
	}

	const movement = lastRank - currentRank;

	if (movement > 0) {
		return {
			color: "success",
			detail: `+${formatNumber(movement)}`,
			icon: "i-lucide-trending-up",
			label: `Up ${formatNumber(movement)}`,
		};
	}

	if (movement < 0) {
		return {
			color: "error",
			detail: `-${formatNumber(Math.abs(movement))}`,
			icon: "i-lucide-trending-down",
			label: `Down ${formatNumber(Math.abs(movement))}`,
		};
	}

	return {
		color: "neutral",
		detail: "0",
		icon: "i-lucide-minus",
		label: "No movement",
	};
};

const { managerData, squadState, fixtureData, transferPlans, pending, error, isSquadLoading, squadError, refresh, refreshSquad } = useManagerPage(id);
const planner = useManagerPlanner(squadState, fixtureData, transferPlans);
const { remember } = useSavedManagers();

onMounted(() => {
  watch([managerData, pending, error], ([manager, loading, lookupError]) => {
    if (!manager || loading || lookupError) return;
    remember({
      id: String(manager.id),
      teamName: manager.name,
      managerName: `${manager.player_first_name || ""} ${manager.player_last_name || ""}`.trim(),
    });
  }, { immediate: true });
});

const classicLeagues = computed(() => managerData.value?.leagues?.classic ?? []);
const hasPicks = computed(() => (squadState.value?.picks ?? []).length > 0);

const managerErrorStatus = computed(() =>
	Number(error.value?.statusCode ?? error.value?.data?.statusCode ?? error.value?.status ?? 0)
);

const managerLookupUnavailable = computed(() => managerErrorStatus.value < 400 || managerErrorStatus.value >= 500);

const managerErrorTitle = computed(() => {
	if (managerLookupUnavailable.value) return "Manager data temporarily unavailable";
	if (managerErrorStatus.value === 400) return "Invalid Manager ID";
	return "Manager not found";
});

const managerErrorDescription = computed(() => {
	if (managerLookupUnavailable.value) {
		return "The official FPL service could not load this team right now. This does not confirm that the Manager ID is invalid. Try again shortly.";
	}

	if (managerErrorStatus.value === 400) return "Enter a positive numeric Manager ID.";
	return error.value?.statusMessage || error.value?.message || "Sorry, we couldn’t find the manager page you’re looking for.";
});

const managerDisplayName = computed(() => {
	const firstName = managerData.value?.player_first_name ?? "";
	const lastName = managerData.value?.player_last_name ?? "";
	return `${firstName} ${lastName}`.trim() || "Manager";
});

const managerPageTitle = computed(() =>
	managerData.value?.name ? `${managerData.value.name} FPL Team` : `FPL Manager ${id.value} Team`
);

const managerPageDescription = computed(() => {
	const manager = managerData.value;
	if (!manager) {
		return `Explore FPL manager ${id.value}'s team, Gameweek lineup, season points and overall rank.`;
	}

	return `${managerDisplayName.value}'s ${manager.name} FPL team for Gameweek ${manager.current_event}: ${formatNumber(manager.summary_event_points)} gameweek points, ${formatNumber(manager.summary_overall_points)} overall points and overall rank ${formatNumber(manager.summary_overall_rank)}.`;
});

const managerOgPlayers = computed(() =>
	(squadState.value?.startingXI ?? []).map((pick) => ({
		name: pick.element?.web_name ?? "Unknown player",
		position: pick.element_type ?? "Unknown",
		seasonPoints: pick.element?.total_points ?? null,
		isCaptain: Boolean(pick.is_captain),
		isViceCaptain: Boolean(pick.is_vice_captain),
	}))
);

const managerOgFormation = computed(() => {
	if (!managerOgPlayers.value.length) return "Lineup pending";
	return ["Defender", "Midfielder", "Forward"]
		.map((position) => managerOgPlayers.value.filter((player) => player.position === position).length)
		.join("-");
});

useSeoMeta({
	title: managerPageTitle,
	description: managerPageDescription,
	ogTitle: computed(() => `${managerPageTitle.value} | SportSync`),
	ogDescription: managerPageDescription,
	ogUrl: canonicalUrl,
	twitterCard: "summary_large_image",
	twitterTitle: computed(() => `${managerPageTitle.value} | SportSync`),
	twitterDescription: managerPageDescription,
});

defineOgImageComponent("ManagerTeam", {
	managerId: id,
	managerName: managerDisplayName,
	teamName: computed(() => managerData.value?.name ?? `Manager ${id.value}'s FPL team`),
	currentEvent: computed(() => managerData.value?.current_event ?? null),
	gameweekPoints: computed(() => managerData.value?.summary_event_points ?? null),
	overallPoints: computed(() => managerData.value?.summary_overall_points ?? null),
	overallRank: computed(() => managerData.value?.summary_overall_rank ?? null),
	formation: managerOgFormation,
	players: managerOgPlayers,
	bench: computed(() => (squadState.value?.bench ?? []).map((pick) => ({
		name: pick.element?.web_name ?? "Unknown player",
		position: pick.element_type ?? "Unknown",
		seasonPoints: pick.element?.total_points ?? null,
	}))),
}, {
	width: 1200,
	height: 630,
	extension: "png",
	alt: `Fantasy Premier League starting XI and season stats for manager ${id.value}`,
	cacheMaxAgeSeconds: 60 * 60,
});

const decoratedClassicLeagues = computed(() => {
	return classicLeagues.value.map((league) => ({
		...league,
		rankMovement: getRankMovement(league),
	}));
});

</script>

<style scoped>
.manager-deadline {
	border-radius: 0;
	border-width: 0 0 1px;
	padding: 0.75rem clamp(1rem, 3vw, 2rem);
}
@media (min-width: 860px) {
	.manager-deadline {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 2rem;
	}
	.manager-deadline :deep(> div:first-child) { flex: 1; max-width: 36rem; }
	.manager-deadline :deep(> div:last-child) { margin: 0; padding: 0; border: 0; }
}
</style>
