<template>
	<div v-if="loaded" class="flex items-center">
		<UDropdownMenu v-if="isPrimary" :items="items" :content="{ align: 'end' }" :ui="{ content: 'w-56' }">
			<UButton
				color="neutral"
				variant="ghost"
				icon="i-lucide-house"
				trailing-icon="i-lucide-chevron-down"
				label="My team"
				aria-label="My team options"
				title="My team"
				:ui="{ leadingIcon: 'size-4 text-lime-300', trailingIcon: 'size-3.5' }"
				class="h-9 rounded-full border border-lime-300/50 bg-lime-300/10 px-3 text-xs font-semibold uppercase tracking-[0.08em] text-lime-200 hover:bg-lime-300/15 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-lime-300"
			/>
		</UDropdownMenu>
		<UButton
			v-else
			color="neutral"
			variant="outline"
			size="sm"
			icon="i-lucide-house-plus"
			label="Set as my team"
			:ui="{ leadingIcon: 'size-4' }"
			class="h-9 rounded-full px-3 text-xs font-semibold uppercase tracking-[0.08em] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-lime-300"
			@click="handleSet"
		/>
	</div>
</template>

<script setup lang="ts">
const props = defineProps<{
	managerId: string;
	teamName: string;
	managerName?: string;
}>();

const { loaded, select, forget, isMyTeam } = useMyTeam();

const isPrimary = computed(() => isMyTeam(props.managerId));

const items = computed(() => [
	{ label: "Switch team", icon: "i-lucide-repeat-2", to: "/my-team?change=1" },
	{ label: "Forget selection", icon: "i-lucide-eraser", onSelect: handleForget },
]);

function handleSet() {
	if (!props.managerId) return;
	select({ id: props.managerId, teamName: props.teamName, managerName: props.managerName ?? "" });
}

function handleForget() {
	forget();
}
</script>
