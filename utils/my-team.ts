/**
 * Shared rules for the browser-local "My team" primary selection.
 *
 * The selection is deliberately separate from the `savedManagers` history and the
 * `savedManagerId` last-opened prefill. Opening a shared manager link updates the
 * history but must never change the explicit primary selection.
 */
export const MY_TEAM_STORAGE_KEY = "myTeam";

export type MyTeamSelection = {
	id: string;
	teamName: string;
	managerName: string;
	savedAt: string;
};

/** Normalize any user or storage value into a canonical positive Team ID string. */
export function normalizeManagerId(value: unknown): string | null {
	if (typeof value === "number") {
		if (!Number.isSafeInteger(value) || value < 1) return null;
		return String(value);
	}

	if (typeof value !== "string") return null;

	const candidate = value.trim().replace(/^0+(?=\d)/, "");
	if (!/^[1-9]\d*$/.test(candidate) || !Number.isSafeInteger(Number(candidate))) return null;

	return candidate;
}

export function isValidManagerId(value: unknown): boolean {
	return normalizeManagerId(value) !== null;
}

const readText = (value: unknown): string => (typeof value === "string" ? value.trim() : "");

/**
 * Accept a canonical id string, a legacy bare id string, or a stored object.
 * Returns null for anything without a usable Team ID.
 */
export function normalizeMyTeamSelection(value: unknown): MyTeamSelection | null {
	if (value === null || value === undefined) return null;

	const source = typeof value === "string" ? { id: value } : value;
	if (typeof source !== "object") return null;

	const record = source as Record<string, unknown>;
	const id = normalizeManagerId(record.id);
	if (!id) return null;

	return {
		id,
		teamName: readText(record.teamName),
		managerName: readText(record.managerName),
		savedAt: readText(record.savedAt),
	};
}

/**
 * Parse the raw localStorage value. Supports the current JSON object, a legacy
 * bare numeric id, and rejects missing, malformed or invalid values.
 */
export function parseMyTeamStorage(raw: string | null | undefined): MyTeamSelection | null {
	if (typeof raw !== "string" || !raw.trim()) return null;

	const value = raw.trim();
	if (/^\d+$/.test(value)) return normalizeMyTeamSelection(value);

	try {
		return normalizeMyTeamSelection(JSON.parse(value));
	} catch {
		return null;
	}
}

export function serializeMyTeamSelection(selection: MyTeamSelection): string {
	return JSON.stringify(selection);
}

export type MyTeamEntryDecision =
	| { action: "open"; id: string }
	| { action: "confirm"; id: string }
	| { action: "choose" };

/**
 * Decide what the My Team entry route should do without touching the DOM.
 *
 * - A valid explicit selection opens the manager page directly.
 * - A first visit with exactly one saved team offers that team for confirmation.
 * - Every other case, including multiple saved teams, shows the chooser so no
 *   team is selected arbitrarily. `requestedChange` forces the chooser even when
 *   a selection exists.
 */
export function decideMyTeamEntry(options: {
	requestedChange?: boolean;
	selectionId?: string | number | null;
	savedIds?: Array<string | number> | null;
}): MyTeamEntryDecision {
	const selection = normalizeManagerId(options.selectionId ?? null);

	if (!options.requestedChange && selection) {
		return { action: "open", id: selection };
	}

	const savedIds = (options.savedIds ?? []).map(normalizeManagerId).filter((id): id is string => Boolean(id));
	if (!options.requestedChange && savedIds.length === 1) {
		return { action: "confirm", id: savedIds[0]! };
	}

	return { action: "choose" };
}

export type MyTeamManagerLike = {
	id?: string | number;
	name?: string | null;
	player_first_name?: string | null;
	player_last_name?: string | null;
};

/** Build a selection snapshot from a resolved FPL manager payload. */
export function toMyTeamSelection(
	manager: MyTeamManagerLike,
	id: string | number,
	now: string = new Date().toISOString()
): MyTeamSelection | null {
	const normalizedId = normalizeManagerId(id);
	if (!normalizedId) return null;

	const managerName = `${manager.player_first_name ?? ""} ${manager.player_last_name ?? ""}`.trim();

	return {
		id: normalizedId,
		teamName: readText(manager.name),
		managerName,
		savedAt: now,
	};
}
