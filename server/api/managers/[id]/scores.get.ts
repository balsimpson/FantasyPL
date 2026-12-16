import { getManagerDetails, getManagerHistory } from "~~/composables/usePremiereLeague";

export default defineCachedEventHandler(async (event) => {
  const rawId = event.context.params?.id ?? "";
  const id = Number(rawId);
  if (!/^\d+$/.test(rawId) || !Number.isSafeInteger(id) || id < 1) {
    throw createError({ statusCode: 400, statusMessage: "Invalid Manager ID." });
  }
  const isWeek = (value: unknown): value is number => typeof value === "number" && Number.isInteger(value) && value >= 1 && value <= 38;
  const isScore = (value: unknown): value is number => typeof value === "number" && Number.isFinite(value);
  try {
    const [summary, history] = await Promise.all([getManagerDetails(id), getManagerHistory(id)]);
    if (Number(summary?.id) !== id || !Array.isArray(history?.current) || !isScore(summary.summary_overall_points)) {
      throw new Error("Invalid FPL score data");
    }
    const weeks = new Map<number, number>();
    for (const row of history.current) {
      if (row && isWeek(row.event) && isScore(row.points)) weeks.set(row.event, row.points);
    }
    const current = isWeek(summary.current_event) ? summary.current_event : null;
    if (current !== null && isScore(summary.summary_event_points)) weeks.set(current, summary.summary_event_points);
    return {
      id, points: summary.summary_overall_points, event: current,
      weeks: Object.fromEntries([...weeks].sort(([a], [b]) => a - b).slice(-3)),
      updatedAt: Date.now(),
    };
  } catch (error) {
    const status = Number((error as any)?.statusCode ?? (error as any)?.status ?? (error as any)?.response?.status);
    throw createError({
      statusCode: status === 404 ? 404 : status === 429 || status >= 500 ? 503 : 502,
      statusMessage: status === 404 ? "Manager not found." : "FPL scores are temporarily unavailable.",
    });
  }
}, { name: "manager-score-snapshot-v1", maxAge: 60, swr: false });
