import {
	MY_TEAM_STORAGE_KEY,
	normalizeMyTeamSelection,
	parseMyTeamStorage,
	serializeMyTeamSelection,
	type MyTeamSelection,
} from "~/utils/my-team";

/**
 * Browser-local primary "My team" selection.
 *
 * Only an explicit choose/confirm action calls `select`. Opening a manager page,
 * including from a shared link, never changes this value. The selection is stored
 * separately from the saved-team history so `forget` keeps saved teams intact.
 */
export function useMyTeam() {
	const selection = useState<MyTeamSelection | null>("my-team-selection", () => null);
	const loaded = useState<boolean>("my-team-loaded", () => false);

	const readStorage = () => {
		try {
			selection.value = parseMyTeamStorage(window.localStorage.getItem(MY_TEAM_STORAGE_KEY));
		} catch {
			// Blocked storage: keep whatever was already resolved for this session.
		}
		loaded.value = true;
	};

	/** Read storage once per app session; later mounts keep the current value. */
	const load = () => {
		if (!import.meta.client || loaded.value) return;
		readStorage();
	};

	/** Force a re-read, used for cross-tab storage events. */
	const refresh = () => {
		if (!import.meta.client) return;
		readStorage();
	};

	const select = (manager: Partial<MyTeamSelection> & { id: string | number }): boolean => {
		const normalized = normalizeMyTeamSelection({ ...manager, savedAt: new Date().toISOString() });
		if (!normalized) return false;

		selection.value = normalized;
		loaded.value = true;

		if (import.meta.client) {
			try {
				window.localStorage.setItem(MY_TEAM_STORAGE_KEY, serializeMyTeamSelection(normalized));
			} catch {
				// Keep the selection for this session when storage is unavailable.
			}
		}

		return true;
	};

	const forget = () => {
		selection.value = null;
		loaded.value = true;

		if (!import.meta.client) return;

		try {
			window.localStorage.removeItem(MY_TEAM_STORAGE_KEY);
		} catch {
			// Nothing else to clear; the in-memory state already changed.
		}
	};

	const isMyTeam = (id: string | number | null | undefined): boolean =>
		Boolean(selection.value) && String(selection.value?.id) === String(id);

	const sync = (event: StorageEvent) => {
		if (event.key === MY_TEAM_STORAGE_KEY || event.key === null) refresh();
	};

	onMounted(() => {
		load();
		window.addEventListener("storage", sync);
	});
	onBeforeUnmount(() => {
		if (import.meta.client) window.removeEventListener("storage", sync);
	});

	return { selection, loaded, load, refresh, select, forget, isMyTeam };
}
