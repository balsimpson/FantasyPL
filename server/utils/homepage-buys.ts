import { buildHomepageBuyIdeas, HOMEPAGE_BUY_VERSION, selectHomepageBuyIdeas } from '../../shared/homepage-buys'
import type { TradeFormByPlayer } from '../../shared/homepage-trades'
import { getHomepageBootstrap } from './homepage-data'
import { getHomepageRecentForm, getHomepageTradeFixtures, readFreshHomepageSnapshot } from './homepage-trades'

export type HomepageBuySnapshot = { snapshotJson: string; gameweek: number; generatedAt: number; sourceFetchedAt: number }

// Serve the last reviewed snapshot when the live recheck is briefly unavailable,
// instead of blanking the section on a transient upstream failure.
export function readStoredHomepageBuys(stored: ReturnType<typeof readFreshHomepageSnapshot>) {
  if (!stored) return null
  const { saved } = stored
  const gameweeks = Array.isArray(saved.gameweeks) ? saved.gameweeks.filter((gameweek: unknown) => Number.isSafeInteger(Number(gameweek))).map(Number) : []
  const ideasValid = Array.isArray(saved.ideas) && saved.ideas.every((idea: Record<string, any> | null) =>
    Boolean(idea) && Number.isSafeInteger(idea!.id) && Number.isSafeInteger(idea!.code) && idea!.player && Number(idea!.player.id) === idea!.id &&
    typeof idea!.score === 'number' && Number.isFinite(idea!.score) && idea!.score >= 3 && idea!.score <= 4)
  if (saved.version !== HOMEPAGE_BUY_VERSION || !gameweeks.length || !ideasValid ||
    !saved.recentForm || typeof saved.recentForm !== 'object' || Array.isArray(saved.recentForm)) return null
  return { snapshot: { gameweeks, ideas: saved.ideas }, generatedAt: stored.generatedAt, source: 'reviewed' }
}

export async function getCurrentHomepageBuys(record: HomepageBuySnapshot | null) {
  const stored = readFreshHomepageSnapshot(record)
  let bootstrap: Awaited<ReturnType<typeof getHomepageBootstrap>>
  let fixtures: Awaited<ReturnType<typeof getHomepageTradeFixtures>>
  try {
    [bootstrap, fixtures] = await Promise.all([getHomepageBootstrap(), getHomepageTradeFixtures()])
  } catch (error) {
    const fallback = readStoredHomepageBuys(stored)
    if (fallback) return fallback
    throw error
  }
  const gameweek = Number(bootstrap.events.find((event: Record<string, any>) => event.is_next)?.id) || null
  const gameweeks = bootstrap.events.filter((event: Record<string, any>) => gameweek && event.id >= gameweek && !event.finished)
    .map((event: Record<string, any>) => Number(event.id)).sort((a: number, b: number) => a - b).slice(0, 3)
  const completed = bootstrap.events.filter((event: Record<string, any>) => event.finished).map((event: Record<string, any>) => Number(event.id)).sort((a: number, b: number) => a - b)
  if (!gameweek) return { snapshot: { gameweeks, ideas: [] }, generatedAt: null, source: 'rules' }
  const saved = stored?.saved ?? null
  const current = Boolean(saved) && record!.gameweek === gameweek && saved.version === HOMEPAGE_BUY_VERSION &&
    Array.isArray(saved.ideas) && saved.ideas.every((idea: Record<string, any> | null) => idea && Number.isSafeInteger(idea.id) && Number.isSafeInteger(idea.code) &&
      typeof idea.score === 'number' && Number.isFinite(idea.score) && idea.score >= 3 && idea.score <= 4) &&
    saved.recentForm && typeof saved.recentForm === 'object' && !Array.isArray(saved.recentForm) &&
    Array.isArray(saved.completedGameweeks) && JSON.stringify([...saved.completedGameweeks].sort((a, b) => a - b)) === JSON.stringify(completed)
  const form = current ? { recentForm: saved!.recentForm as TradeFormByPlayer, fetchedAt: record!.sourceFetchedAt }
    : await getHomepageRecentForm(gameweek, completed.join('-'))
  const options = buildHomepageBuyIdeas(bootstrap.elements, fixtures, gameweeks, form.recentForm)
  const reviewed = new Map<number, Record<string, any>>(current ? saved!.ideas.map((idea: Record<string, any>) => [Number(idea.id), idea]) : [])
  const ideas = current ? options.flatMap((option) => {
    const savedIdea = reviewed.get(option.id)
    return savedIdea && savedIdea.code === option.code && typeof savedIdea.score === 'number' && savedIdea.score >= 3 && savedIdea.score <= 4
      ? [{ ...option, score: savedIdea.score }] : []
  }) : options
  return { snapshot: { gameweeks, ideas: selectHomepageBuyIdeas(ideas) }, generatedAt: current ? record!.generatedAt : form.fetchedAt,
    source: current ? 'reviewed' : 'rules' }
}
