<template>
	<main id="main-content" class="site-content-rail flex w-full flex-col gap-7 py-6 sm:gap-9 sm:py-10">
		<template v-if="resolving">
			<section role="status" aria-live="polite" class="space-y-4">
				<h1 class="text-3xl font-bold tracking-tight text-white sm:text-4xl">My team</h1>
				<p class="text-sm text-stone-300">Opening your saved team…</p>
				<USkeleton class="h-28 w-full max-w-xl rounded-xl" />
				<p class="text-sm leading-6 text-stone-400">
					Taking too long?
					<NuxtLink to="/manager" class="rounded-sm font-semibold text-lime-300 underline underline-offset-2 hover:text-lime-200 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-lime-300">Open the team planner</NuxtLink>.
				</p>
			</section>
		</template>

		<template v-else>
			<header class="max-w-2xl">
				<h1 class="text-3xl font-bold tracking-tight text-white sm:text-4xl">{{ pageHeading }}</h1>
				<p class="mt-2 text-sm leading-6 text-stone-300">{{ pageSubheading }}</p>
			</header>

			<section v-if="step === 'choose'" class="grid max-w-2xl gap-7" aria-label="Choose your team">
				<div
					v-if="selection"
					class="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-lime-300/40 bg-lime-300/5 px-4 py-3"
				>
					<p class="text-sm text-stone-200">
						Current selection:
						<span class="font-semibold text-white">{{ selection.teamName || `Manager ${selection.id}` }}</span>
					</p>
					<UButton color="neutral" variant="ghost" size="sm" icon="i-lucide-eraser" @click="handleForget">Forget selection</UButton>
				</div>

				<form v-if="savedManagers.length" class="space-y-4" @submit.prevent="continueWithSavedTeam">
					<fieldset class="space-y-3">
						<legend class="text-sm font-semibold text-stone-200">Saved teams</legend>
						<p class="-mt-1 text-xs text-stone-400">These are the teams you opened before. Choose one and confirm it.</p>
						<label
							v-for="team in savedManagers"
							:key="team.id"
							class="flex cursor-pointer items-center gap-3 rounded-xl border border-white/15 bg-[#12213e] px-4 py-3 transition-colors hover:border-lime-300/50 focus-within:border-lime-300 focus-within:ring-2 focus-within:ring-lime-300/30"
						>
							<input v-model="selectedSavedId" type="radio" name="saved-team" :value="team.id" class="size-4 shrink-0 accent-lime-300" />
							<span class="min-w-0">
								<span class="block text-sm font-semibold text-white [overflow-wrap:anywhere]">{{ team.teamName || `Manager ${team.id}` }}</span>
								<span v-if="team.managerName" class="mt-0.5 block text-xs text-stone-400 [overflow-wrap:anywhere]">{{ team.managerName }}</span>
								<span class="mt-0.5 block text-xs tabular-nums text-stone-400">Manager ID {{ team.id }}</span>
							</span>
						</label>
					</fieldset>
					<UButton type="submit" color="primary" icon="i-lucide-arrow-right" :disabled="!selectedSavedId || checking" :loading="checking">
						Continue with this team
					</UButton>
				</form>

				<div v-if="savedManagers.length" class="flex items-center gap-3 text-xs font-medium uppercase tracking-[0.08em] text-stone-500" aria-hidden="true">
					<span class="h-px flex-1 bg-white/10" />or<span class="h-px flex-1 bg-white/10" />
				</div>

				<form class="space-y-3" novalidate @submit.prevent="checkTeamId">
					<UFormField
						label="FPL Team ID"
						:error="formError || undefined"
						:ui="{ root: 'w-full', label: 'text-xs font-semibold text-stone-300', error: 'mt-2 text-sm text-error' }"
					>
						<div class="flex w-full items-center gap-2">
							<UInput
								v-model="teamId"
								type="text"
								inputmode="numeric"
								autocomplete="off"
								placeholder="e.g. 123456"
								:maxlength="12"
								class="h-11 min-w-0 flex-1"
								:ui="{
									root: 'h-11 w-full min-w-0 flex-1',
									base: 'h-11 w-full rounded-md border border-white/25 bg-[#12213e] px-3 text-base font-medium text-white shadow-none ring-0 placeholder:text-stone-500 hover:border-white/40 hover:bg-[#202624] hover:text-white focus:border-lime-300 focus:bg-[#12213e] focus:text-white focus:ring-2 focus:ring-lime-300/25'
								}"
								@input="formError = ''"
							/>
							<UButton type="submit" color="primary" :loading="checking" :disabled="checking || !teamId.trim()" class="h-11 shrink-0 justify-center rounded-md bg-lime-300 text-zinc-950 hover:bg-lime-200 disabled:bg-lime-300/25 disabled:text-lime-100/60">
								Check team
							</UButton>
						</div>
					</UFormField>
					<p class="text-xs leading-5 text-stone-400">
						Open Fantasy Premier League, select <strong class="font-semibold text-stone-200">Points</strong>, and copy the number after <code>/entry/</code> in the address bar.
					</p>
				</form>
			</section>

			<section v-else-if="step === 'confirm' && candidate" class="grid max-w-2xl gap-5" aria-labelledby="my-team-confirm-title">
				<div class="rounded-xl border border-white/15 bg-[#12213e] p-5 sm:p-6">
					<p class="text-xs font-medium uppercase tracking-[0.08em] text-lime-300">Confirm your team</p>
					<h2 id="my-team-confirm-title" class="mt-2 text-2xl font-bold text-white [overflow-wrap:anywhere]">
						{{ candidate.teamName || `Manager ${candidate.id}` }}
					</h2>
					<p v-if="candidate.managerName" class="mt-1 text-sm text-stone-300 [overflow-wrap:anywhere]">{{ candidate.managerName }}</p>
					<p class="mt-3 text-xs tabular-nums text-stone-400">Manager ID {{ candidate.id }}</p>
				</div>

				<p v-if="candidateWarning" class="flex items-start gap-2 text-sm leading-6 text-amber-200" role="alert">
					<UIcon name="i-lucide-triangle-alert" class="mt-0.5 size-4 shrink-0" aria-hidden="true" />
					{{ candidateWarning }}
				</p>

				<div class="flex flex-wrap gap-3">
					<UButton color="primary" icon="i-lucide-check" :disabled="candidateBlocked" @click="confirmSelection">Yes, use this team</UButton>
					<UButton color="neutral" variant="outline" icon="i-lucide-arrow-left" @click="chooseAnother">Choose another team</UButton>
				</div>
			</section>
		</template>
	</main>
</template>

<script setup lang="ts">
import { decideMyTeamEntry, normalizeManagerId, type MyTeamSelection } from "~/utils/my-team";
import type { SavedManager } from "~/composables/useSavedManagers";

type ManagerPayload = {
	id: number;
	name?: string | null;
	player_first_name?: string | null;
	player_last_name?: string | null;
};

const route = useRoute();
const { selection, load: loadMyTeam, select, forget } = useMyTeam();
const { savedManagers } = useSavedManagers();

const resolving = ref(true);
const step = ref<"choose" | "confirm">("choose");
const candidate = ref<MyTeamSelection | null>(null);
const candidateWarning = ref("");
const candidateBlocked = ref(false);
const checking = ref(false);
const formError = ref("");
const teamId = ref("");
const selectedSavedId = ref("");

const requestedChange = computed(() => ["1", "true", "yes"].includes(String(route.query.change ?? "").toLowerCase()));
const isSwitching = computed(() => requestedChange.value && Boolean(selection.value));

const pageHeading = computed(() => (isSwitching.value ? "Switch your team" : "Choose your team"));
const pageSubheading = computed(() =>
	isSwitching.value
		? "Pick a different team to open. Your saved teams stay saved."
		: "Choose a saved team or enter your Team ID once. SportSync remembers it on this browser."
);

const managerFullName = (manager: ManagerPayload) => `${manager.player_first_name ?? ""} ${manager.player_last_name ?? ""}`.trim();
const managerTeamName = (manager: ManagerPayload, id: string) => (manager.name ?? "").trim() || `Manager ${id}`;

async function fetchManager(id: string): Promise<ManagerPayload> {
	const manager = await $fetch<ManagerPayload>(`/api/managers/${id}`, { timeout: 12_000, retry: 0 });
	if (String(manager?.id ?? "") !== id) {
		throw Object.assign(new Error("Unexpected manager data"), { statusCode: 502 });
	}
	return manager;
}

const statusOf = (error: unknown) =>
	Number((error as any)?.statusCode ?? (error as any)?.status ?? (error as any)?.response?.status ?? (error as any)?.data?.statusCode ?? 0);

function resetToChooser() {
	step.value = "choose";
	candidate.value = null;
	candidateWarning.value = "";
	candidateBlocked.value = false;
	formError.value = "";
}

function openSavedTeam(team: Pick<SavedManager, "id" | "teamName" | "managerName">) {
	const id = normalizeManagerId(team.id);
	if (!id) return;

	candidate.value = { id, teamName: team.teamName, managerName: team.managerName, savedAt: "" };
	candidateWarning.value = "";
	candidateBlocked.value = false;
	formError.value = "";
	step.value = "confirm";
	void refreshCandidate(id);
}

async function refreshCandidate(id: string) {
	try {
		const manager = await fetchManager(id);
		candidate.value = { id, teamName: managerTeamName(manager, id), managerName: managerFullName(manager), savedAt: candidate.value?.savedAt ?? "" };
		candidateWarning.value = "";
		candidateBlocked.value = false;
	} catch (error) {
		if (statusOf(error) === 404) {
			candidateWarning.value = "FPL no longer lists this team. Choose another team.";
			candidateBlocked.value = true;
		} else {
			candidateWarning.value = "We couldn't refresh this team right now. Your saved details will be used.";
			candidateBlocked.value = false;
		}
	}
}

function continueWithSavedTeam() {
	const team = savedManagers.value.find((item) => item.id === selectedSavedId.value);
	if (team) openSavedTeam(team);
}

async function checkTeamId() {
	formError.value = "";
	const id = normalizeManagerId(teamId.value);
	if (!id) {
		formError.value = "Enter a valid FPL Team ID using digits only.";
		return;
	}

	checking.value = true;
	try {
		const manager = await fetchManager(id);
		candidate.value = { id, teamName: managerTeamName(manager, id), managerName: managerFullName(manager), savedAt: "" };
		candidateWarning.value = "";
		candidateBlocked.value = false;
		step.value = "confirm";
	} catch (error) {
		formError.value =
			statusOf(error) === 404
				? "No FPL team was found with that Team ID."
				: "The official FPL service could not check that Team ID. Try again shortly.";
	} finally {
		checking.value = false;
	}
}

function chooseAnother() {
	resetToChooser();
	selectedSavedId.value = "";
}

function confirmSelection() {
	if (!candidate.value || candidateBlocked.value) return;

	const saved = select({
		id: candidate.value.id,
		teamName: candidate.value.teamName,
		managerName: candidate.value.managerName,
	});
	if (!saved) return;

	navigateTo(`/manager/${candidate.value.id}`);
}

function handleForget() {
	forget();
	resetToChooser();
	selectedSavedId.value = "";
}

onMounted(() => {
	loadMyTeam();

	const decision = decideMyTeamEntry({
		requestedChange: requestedChange.value,
		selectionId: selection.value?.id,
		savedIds: savedManagers.value.map((team) => team.id),
	});

	if (decision.action === "open") {
		navigateTo(`/manager/${decision.id}`, { replace: true });
		return;
	}

	resolving.value = false;

	// One saved team is an unambiguous candidate, but the visitor still confirms it.
	if (decision.action === "confirm") {
		const team = savedManagers.value.find((item) => item.id === decision.id);
		if (team) openSavedTeam(team);
	}
});

useSeoMeta({
	title: "My team",
	description: "Choose the Fantasy Premier League team SportSync opens for you and remember it on this browser.",
	robots: "noindex, nofollow",
});
</script>
