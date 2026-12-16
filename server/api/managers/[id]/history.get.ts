import { getManagerHistory } from "~~/composables/usePremiereLeague";

export default defineCachedEventHandler(async (event) => {
  const rawId = event.context.params?.id ?? "";
  const id = Number(rawId);
  if (!/^\d+$/.test(rawId) || !Number.isSafeInteger(id) || id < 1) {
    throw createError({ statusCode: 400, statusMessage: "Invalid Manager ID." });
  }

  try {
    const history = await getManagerHistory(id);
    if (!Array.isArray(history?.current)) throw new Error("Invalid FPL history");
    const weeks = new Map<number, number>();
    for (const row of history.current) {
      if (row && Number.isInteger(row.event) && row.event >= 1 && row.event <= 38
        && typeof row.points === "number" && Number.isFinite(row.points)) {
        weeks.set(row.event, row.points);
      }
    }
    return { current: [...weeks].sort(([a], [b]) => a - b).slice(-3).map(([event, points]) => ({ event, points })) };
  } catch (error) {
    const status = Number((error as any)?.statusCode ?? (error as any)?.status ?? (error as any)?.response?.status);
    throw createError({
      statusCode: status === 404 ? 404 : status === 429 || status >= 500 ? 503 : 502,
      statusMessage: status === 404 ? "Manager not found." : "FPL gameweek history is temporarily unavailable.",
    });
  }
}, { name: "manager-recent-history-v1", maxAge: 60, swr: false });
