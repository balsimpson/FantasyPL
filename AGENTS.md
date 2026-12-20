# FantasyPL agent guide

## Start here

This file applies to the whole repository. Use current project files and applicable nested `AGENTS.md` files as the source of truth. Follow the user's current request when it changes a decision recorded here.

Before editing, confirm the working directory, Git remote, branch, dirty state, installed runtime, and intended deployment target. Preserve existing changes, including untracked files. Read the relevant source before assuming an audit finding is still open.

- Expected checkout: `/Users/balsimpson/Documents/Projects/FantasyPL`.
- Expected remote: `https://github.com/balsimpson/FantasyPL.git`.
- Canonical public site: `https://www.sportsync.in`. Vercel redirects the apex to `www`. See [IMPROVE_SEO.md](IMPROVE_SEO.md) for current search verification and remaining checks, including routes and metadata not yet sampled. The previous address is `https://fantasyleague.vercel.app`. Keep `NUXT_PUBLIC_SITE_URL` aligned with the canonical origin.
- The branch was `main` when this guide was created. Check it each session; do not switch branches automatically.
- Use npm only; install dependencies with `npm i`. Do not use pnpm, Yarn, Bun, or another package manager. Keep `package-lock.json` aligned with intentional dependency changes.

## Documentation ownership

Read the relevant existing document before proposing work or creating another plan. Each topic has one primary document:

| Document | Owns |
| --- | --- |
| [AGENTS.md](AGENTS.md) | Repository-wide working rules, boundaries, and pointers to topic documents |
| [SITE_GROWTH_AUDIT.md](SITE_GROWTH_AUDIT.md) | Site-wide growth priorities, original audit evidence, and discovery/data/retention findings outside the dedicated plans |
| [IMPROVE_SEO.md](IMPROVE_SEO.md) | Phased SEO implementation, indexing measurement, fixture/club/player discovery pages, structured data, cross-page links and SEO verification evidence |
| [DESIGN.md](DESIGN.md) | SportSync Matchday design system for all public routes, tokens, motion, responsive layout, and manager presentation rules |
| [HOMEPAGE_UX_PLAN.md](HOMEPAGE_UX_PLAN.md) | Homepage structure, behavior, affected files, implementation checklist, and homepage verification evidence |
| [BLOG_GROWTH_PLAN.md](BLOG_GROWTH_PLAN.md) | Blog, editorial, admin publishing, and article acquisition requirements and implementation status |
| [Article visual cards](docs/ARTICLE_VISUAL_CARDS.md) | Supported article data visuals, evidence rules, selection guidance, and implementation status |
| [Scheduler guide](docs/instascheduler/AGENTS.md) | Instagram scheduler design, player assets, preview, export and scheduling rules |
| [Wallpaper plan](docs/wallpaper/WALLPAPER_PLAN.md) | Public `/wallpaper` creator: designs, editor, device previews, export and implementation status |

The [scheduler template editing reference](docs/instascheduler/TEMPLATE_EDITING.md) is a quick component map and scoped edit workflow; the scheduler guide remains authoritative for design and behavior requirements.

For SEO work, start with `IMPROVE_SEO.md`. It owns the current SEO phase order and supersedes older SEO sequencing in the audit. Blog publishing/evidence and homepage behavior remain in their existing owner documents; use short cross-references instead of duplicating their requirements. The guide is an implementation plan, not authorization to deploy, publish or change external accounts.

For homepage work, start with the relevant sections of `HOMEPAGE_UX_PLAN.md` and use the audit for supporting evidence when needed. `DESIGN.md` supplies the shared visual direction; the homepage plan remains the authority for structure, behavior, and implementation status. The blog plan brings the blog forward alongside early site improvements and takes priority over the audit's original later editorial schedule. These documents provide context, not permission to implement every item.

When generating or editing article visuals, follow [docs/ARTICLE_VISUAL_CARDS.md](docs/ARTICLE_VISUAL_CARDS.md). It defines when each card is useful, which captured evidence it needs, and what claims it cannot support. Keep this guide current when card types or their data contracts change.

- Update the primary document in place when requirements, decisions, or completion status change. Do not create another audit, plan, checklist, or status file for the same topic unless the user explicitly requests it.
- Keep detailed recommendations, acceptance checks, and verification evidence in the owning document. Elsewhere, use a short cross-reference instead of copying them. Keep this guide focused on durable working rules.
- Preserve historical audit evidence as dated observations. When work covered by a dedicated plan advances, add only a concise status pointer in the audit if needed; record the detailed results in that plan.
- Before repeating a recommendation or implementing an old finding, inspect current source and the owning document's latest status. Distinguish planned work, local implementation, browser verification, and hosted verification.
- If documents disagree, follow the user's latest instruction and verified current behavior, then correct the owning document and any conflicting summary. Do not leave competing instructions in multiple files.

## Product direction and scope

The repository is **FantasyPL**. The public brand is **SportSync**. Follow the Matchday system in [DESIGN.md](DESIGN.md) on every public surface including teleported controls. Keep the origin, existing route contracts, and historical identifiers stable. The admin and scheduler artwork have independent styling.

The working audience is casual or newer Fantasy Premier League managers who need understandable decisions backed by visible numbers. The README supports this direction, but the owner has not finalized the audience. Help visitors find a player, understand relevant stats and fixtures, and return before another gameweek deadline.

Use this order for wider growth work. For the owner-selected SEO implementation, follow [IMPROVE_SEO.md](IMPROVE_SEO.md). Local implementation and hosted verification are separate; check the relevant owner document before repeating a completed change.

1. Verify search discovery: public origin/sitemap, preferred player URLs, and missing-player responses. Correct any remaining defects.
2. Establish Search Console and available analytics evidence without assuming account access or buying a service.
3. Verify the current mobile search, secondary manager lookup, browser-local watchlist, and homepage performance.
4. Verify and complete the admin-backed blog alongside these improvements. Do not wait for every proposed tool page.
5. Verify the daily recommendation snapshots and fallback on the intended deployment.
6. Expand fixtures, player browsing, comparisons, and distribution based on observed demand.

Keep the scheduler outside growth work. Do not change `pages/admin/insta-scheduler.vue`, its workflow, integrations, or indexing behavior unless explicitly requested. Before authorized scheduler work, read [docs/instascheduler/AGENTS.md](docs/instascheduler/AGENTS.md); it also applies to scheduler components, composables, utilities, assets and integration handlers outside that directory. For a visual template change, use [docs/instascheduler/TEMPLATE_EDITING.md](docs/instascheduler/TEMPLATE_EDITING.md) to go directly to the relevant component before broadening the search. Shared API changes must preserve existing contracts. Read shared consumers only as needed to check compatibility. Do not send test requests to posting, upload, webhook, or other side-effect endpoints.

Defer a visual rebrand, paid acquisition, chatbot, native app, large CMS, mass-generated articles, and accounts solely for watchlist sync unless the user changes scope. Confirm the intended public purpose of `/test`, `/instagram`, and `/fifa` before changing their access or indexing policy.

## Project map and runtime

`package.json` declares Node `24.x`; check `node --version` and use Node 24.x for installs and builds. If it is unavailable, report the blocker instead of changing the engine or installing a runtime without authorization.

This project uses root-level Nuxt directories. Follow that structure instead of introducing an `app/` migration as part of unrelated work.

| Location | Responsibility |
| --- | --- |
| `pages/index.vue` | Homepage composition: deadline, captain picks, recommendations, player trends, fixtures, and recap; consumes the homepage-only data projection |
| `components/MatchdayHero.vue`, `composables/useMatchday.ts`, `utils/matchday.ts`, `server/api/matchday.get.ts` | Accessible rotating highlights, FPL phase selection, cached scores and provisional standouts. Keep live requests independent of the SSR shortlist and suppress missing evidence. |
| `components/GameweekEdit.vue`, `server/api/articles/index.get.ts` | Compact published-only Gameweek Edit with article snapshot imagery |
| `components/Home*.vue`, `components/GameWeekCardNew.vue` | Homepage sections and shared search content, including portrait cards, six upcoming matchups, three-gameweek player fixture runs, and recap |
| `composables/useHomepageShortlist.ts`, `utils/homepage-shortlist.ts` | Full-catalog price/position filtering, stat ranking, rule-based player trends, and gameweek/fixture grouping |
| `utils/carousel-layout.ts` | Shared public carousel sizing that reserves a preview of the next item; player-card fixture runs use a fixed grid instead |
| `composables/useHomepageBootstrap.ts`, `server/api/homepage-overview.get.ts` | Small SSR homepage shortlist, one client recovery attempt after an SSR failure, and retention of already loaded data |
| `composables/useHomepageRecommendations.ts`, `composables/useNearViewport.ts` | Load the full recommendation catalogue, snapshots and fixtures near the viewport; shared observer also defers profile history |
| `server/utils/homepage-data.ts`, `server/api/homepage-data.ts` | Homepage-only FPL snapshot; the shared bootstrap contract remains unchanged |
| `server/utils/fpl-bootstrap.ts`, `utils/fpl-fetch.ts` | Shared validated bootstrap cache and bounded upstream JSON request recovery |
| `pages/player/[id].vue`, `server/api/players/[id]/profile.get.ts` | Single-player SSR profile and metadata, with fixtures/history loaded near the viewport |
| `pages/players.vue`, `composables/usePlayerDirectory.ts`, `server/api/player-directory.get.ts` | Public player directory with URL filters, stable ranking and 24-player server pagination |
| `pages/manager/index.vue`, `components/HomeTeamPlanner.vue`, `components/HomeManagerLookup.vue` | Team ID landing page, shared portrait panel and lookup form |
| `pages/manager/[id].vue` | Manager summary, published squad, five-gameweek planning and transfer recommendations |
| `pages/my-team.vue`, `components/MyTeamControl.vue`, `composables/useMyTeam.ts`, `utils/my-team.ts` | Browser-local My Team primary selection: resolves to the manager detail, offers choose/confirm, Switch and Forget, and keeps saved teams separate |
| `components/ManagerGameweekPlanner.vue`, `components/ManagerSquadBoard.vue` | Responsive week selector, fixture modal and stable published/suggested pitch, bench and gallery views |
| `components/ManagerUpcomingFixtures.vue` | Full-width selected-gameweek fixture disclosure below the week controls, with tough published-XI matchups first and access to the five-week matrix |
| `components/ManagerSquadPick.vue`, `components/ManagerBenchPick.vue`, `components/ManagerPlayerFixture.vue`, `components/ManagerLineupComparison.vue` | Overlapping player pairs, aligned bench cards, per-player fixture strips and head-to-head comparisons |
| `components/ManagerPlayerNameplate.vue` | Shared pitch/changed-player identity panel with a bold name, price/points row and integrated fixture footer; `PlayerCardPick.vue` supplies an optional nameplate slot |
| `components/ManagerTransferRecommendations.vue`, `server/utils/manager-recommendations.ts`, `server/api/managers/[id]/squad.get.ts` | Five-gameweek full-squad transfer previews and unused alternatives. The separate `recommendations.get.ts` endpoint retains chip scenarios and provider ranking. See `DESIGN.md` |
| `components/ManagerLeaguesPanel.vue` | Header trophy action and leagues slideover |
| `components/ManagerSquadPerformance.vue`, `composables/useManagerSquadPerformance.ts` | Unified XI price, actual manager points and published-versus-suggested lineup metrics, with gameweek-matched FPL estimates and historical points-per-game fallback |
| `composables/useManagerPlanner.ts`, `composables/useManagerPlannerDisplay.ts`, `composables/useManagerComparisonMetrics.ts`, `utils/manager-planner.ts`, `utils/manager-lineup-metrics.ts`, `components/ManagerPlayerChange.vue` | Planner state, stable lineup variants, signed player and bench comparisons, fixture summaries and deterministic legal-XI selection. See `DESIGN.md` |
| `server/api/managers/fixtures.get.ts`, `server/utils/manager-fixtures.ts` | Separate cached five-gameweek fixture feed; shared by the manager planner and transfer ranking without changing existing fixture APIs |
| `components/OgImage/ManagerTeam.vue`, `utils/manager-og-image.ts` | Fixed manager share-image layout, manager-specific palettes, and projected pitch/figures; design requirements and verification are in `DESIGN.md` |
| `components/ManagerTeamImageButton.vue`, `components/ManagerTeamShareCard.vue`, `composables/useManagerTeamImage.ts` | On-demand portrait team image, preview, PNG download and device file sharing; uses the published squad and existing manager palettes |
| `pages/watchlist.vue`, `components/PlayerWatchlistCard.vue` | Browser-local saved-player experience, filters, fixture runs, and player-history cards |
| `layouts/default.vue`, `components/AppFooter.vue` | Shared public shell, sticky navigation, and footer; public pages inherit these by default, while admin uses its separate layout |
| `components/PlayerSearchSurface.vue`, `composables/usePlayerSearchSurface.ts`, `composables/usePlayerSearchData.ts` | One layout-owned public player search, shared opening state and origin, and on-demand data that reuses loaded homepage/watchlist snapshots |
| `assets/css/main.css` | Tailwind/Nuxt UI, public Matchday tokens, self-hosted Anton display face, Public Sans and shared rail |
| `components/CalendarSubscribeActions.vue`, `components/ManagerCalendarForm.vue`, `components/ManagerCalendarAgenda.vue`, `components/ManagerCalendarFormat.vue`, `composables/useManagerCalendarSubscription.ts` | Shared team picker, calendar entry tags, a live player fixture preview, and calendar subscription controls for the deadline panel and gameweek heading |
| `shared/manager-calendar-format.ts` | Match title fields, order and formatting shared by the preview and subscription feed |
| `server/utils/manager-calendar.ts`, `server/routes/calendar/managers/[id]/team.ics.get.ts` | Manager-specific deadline and fixture subscriptions from public FPL picks. See [HOMEPAGE_UX_PLAN.md](HOMEPAGE_UX_PLAN.md#deadline-and-manager-lookup) |
| `composables/usePlayerSearchAutoLoad.ts` | Scroll-based expansion of already-loaded search results, retaining a manual button fallback |
| `stores/players.ts` | Shared bootstrap/player loading and state |
| `composables/usePremiereLeague.ts` | Existing FPL fetching, lookup, and scoring helpers; preserve this exact filename |
| `composables/usePlayerRoute.ts` | Player slug creation and route ID parsing |
| `utils/site-url.ts`, `composables/useCanonicalUrl.ts` | Shared public-origin normalization and canonical URL generation |
| `utils/structured-data.ts` | Shared JSON-LD builders (WebSite, Organization, BreadcrumbList) and safe `<script>` serialization; see [IMPROVE_SEO.md](IMPROVE_SEO.md) Phase 2 |
| `server/routes/sitemap.xml.ts`, `server/routes/robots.txt.ts`, `server/routes/calendar/deadlines.ics.ts` | Crawl discovery and the public FPL deadline calendar feed |
| `server/api/bootstrap-static.ts`, `server/api/homepage-data.ts`, `server/api/players/`, `server/api/fixtures.ts`, `server/api/managers/` | Public data handlers; the homepage projection is separate so shared bootstrap consumers retain their full contract |
| `plugins/analytics.client.ts` | Existing Vercel Analytics injection |
| `pages/admin/articles/`, `components/admin/ArticleResearchPanel.vue` | Private article workspace and research/editor UI; read `BLOG_GROWTH_PLAN.md` before changing its workflow |
| `components/admin/ArticleBodyEditor.vue`, `ArticleSelectionAssist.vue`, `ArticleChatComposer.vue`, `ArticleImagePicker.vue`, `shared/article-revision.ts`, `shared/article-images.ts` | Editor highlight panel, whole-article guidance composer, photo search/upload and validated photo blocks; rules are in `BLOG_GROWTH_PLAN.md` and the visual cards guide |
| `server/api/admin/`, `convex/`, `shared/` | Authorized admin APIs, durable article/research storage and shared contracts; `shared/article-publish.ts` validates publishing evidence and `convex/homepageTradeReview.ts` batches trade reviews. Preserve server authorization and read the blog plan for subsystem requirements |
| `pages/wallpaper.vue`, `components/wallpaper/`, `composables/useWallpaper*.ts`, `utils/wallpaper*.ts`, `server/api/wallpaper/players.get.ts` | Public player-wallpaper creator; reuses the scheduler canvas engine with a 1080 × 2400 artboard. See [the wallpaper plan](docs/wallpaper/WALLPAPER_PLAN.md) |
| `nuxt.config.ts` | Modules, global metadata, and runtime configuration |

Available scripts are `npm run dev`, `npm run build`, `npm run preview`, and `npm run generate`. `postinstall` runs Nuxt preparation. There are currently no dedicated test, lint, or typecheck scripts in `package.json`; use the installed TypeScript compiler directly when a TypeScript check is needed, and do not treat the `/test` route as a test suite. Do not add a test framework for a documentation-only change.

Manager transfer checks run with `node --test tests/manager-recommendations.test.cjs`. They cover the ranking utilities, the handler with mocked providers, and request/cache races; they do not call paid services.

My Team storage and entry rules run with `node --test tests/my-team.test.cjs`. They cover ID normalization, stored-selection parsing (including legacy and malformed values) and the first/repeat/switch entry decision; they do not touch the browser.

Homepage recommendation snapshot checks run with `node --test tests/homepage-recommendations.test.cjs`. They cover the shared freshness window, stored buy/trade snapshot validation, the live-feed fallback that serves a fresh reviewed snapshot, the rethrow that preserves the backend error state, and the no-next-gameweek empty state; they mock the FPL feed and never call a provider.

Repeatable checks for shared FPL data validation and admin authorization are a follow-up, not existing coverage. When that work is requested, inspect current contracts, add focused non-destructive checks, document actual commands here, and keep provider-backed and authenticated verification separate.

## Implementation rules

- For answers, reviews, audits, diagnoses, and plans, inspect and report without modifying files unless implementation is requested. For build/fix/change requests, make the smallest in-scope local change and run relevant non-destructive checks.
- Do not commit, push, publish, deploy, delete, post, contact others, purchase services, or change external accounts without explicit authorization. An approved local implementation does not authorize a release.
- Continue routine authorized work without repeated confirmation. Ask only when an unresolved choice changes scope or side effects. If delegation is needed and permitted, use Luna subagents only.
- Before adding a component, composable, or helper, consult the map and narrowly search for an existing owner. Inspect its callers; reuse or extend it when safe.
- For a small local UI change, start with the named file or visible text, inspect nearby shared impact, and read only relevant sections of the owning documents. Make the smallest change and verify the affected view; broaden checks when shared behavior changes.
- Use Nuxt UI where appropriate and Tailwind for layout and styling. Prefer one visual layer over nested cards. Keep inputs and textareas full width at both the component root and inner control. Use real workflow-specific copy and placeholders.
- On the homepage, use the available viewport width and reveal secondary inputs on demand. Keep player names in full with wrapping; never use ellipsis or line clamping. Calculate Differential, Most sold, and Most bought sections from current FPL ownership and transfer counts; keep their ranking rules in `HOMEPAGE_UX_PLAN.md`. Do not make AI/provider calls during homepage requests. The owner-approved JEV buy and trade rankings are designed to run once per day through a shared Convex cron and recent-match research pool; the homepage reads stored snapshots. Verify the job and its configuration on the intended deployment; see `HOMEPAGE_UX_PLAN.md`.
- Keep pages focused on composition. Extract cohesive state, filtering, URL handling, and formatting into small composables, stores, or utilities. Avoid growing the homepage or player page into another monolithic file.
- Preserve useful server-rendered HTML. Profile serialized data before trimming shared responses, and check all consumers before changing fields, validators, identity, or units.
- Keep secrets server-only. Do not print `.env` values or move model credentials into public runtime configuration.
- Search official or primary sources when facts may have changed, library behavior is uncertain, or documentation is requested. Cite sources for current FPL rules, news, and recommendations. Do not infer injuries or starting lineups from stats alone.

## Search, data, and retention requirements

Use `getPublicSiteOrigin` and configured `runtimeConfig.public.SITE_URL` for the public origin. The environment override is `NUXT_PUBLIC_SITE_URL`; the helper normalizes the `sportsync.in` apex and `www` hosts to the canonical HTTPS `www` origin while retaining other configured origins. Do not derive production canonical or sitemap hosts from the incoming request in a cached handler. Keep robots, sitemap, canonicals, and social URLs consistent with the public host.

Use `getPlayerRoute` for preferred player links. Numeric and incorrect-name aliases redirect permanently to the resolved preferred URL with matching canonical metadata when the current bootstrap catalog identifies the player. A live numeric-alias check passed on 27 October; the host mismatch remains open. The current-season catalog is authoritative for old saved links and seasonal ID reuse; do not silently add historical identity handling without a separate source and decision.

Distinguish pending data, confirmed missing players, and upstream failures. A settled missing player needs a real 404 and recovery UI; an upstream outage must not become a false 404 or endless loading title. Show honest data freshness and omit unavailable predictions cleanly.

The existing watchlist uses `savedWatchlist` in localStorage and player `code` values. Inspect and validate its stored format before migration. Use exact membership, recover from missing/malformed storage, and centralize save/remove state. Test add, reload, remove, and navigation. Keep the behavior browser-local without implying account sync, but do not repeat that implementation detail across profiles and saved-player cards.

Preserve server-rendered player discovery while reducing homepage payload. The audit's initial target is roughly half the measured HTML and embedded payload under comparable conditions. Measure actual changes; do not call a smaller bundle proven visitor growth.

Search Console access and sitemap submission were verified on 29 October; current evidence and indexing follow-up belong in [IMPROVE_SEO.md](IMPROVE_SEO.md). A Vercel Analytics baseline was recorded on 27 October; see [SITE_GROWTH_AUDIT.md](SITE_GROWTH_AUDIT.md). Confirm a known test visit and custom-event availability before making more specific measurement claims. Compare equivalent gameweek/deadline periods and never invent traffic, rankings, or projected gains.

## Blog requirements when implementation is requested

Read `BLOG_GROWTH_PLAN.md` before blog or article-workspace changes; it owns the detailed product, data, security, and verification requirements. Check the current source as well as the plan: local public routes do not prove a release, configured accounts, or deployed services. Keep all admin operations server-authorized, protect drafts, and keep secrets server-only. Keep scheduler changes outside article work unless requested; article saving must not publish or post.

## Verification and handoff

Use the connected Brave browser by default; use Chrome only on explicit request. Verify the changed route, viewport, theme, keyboard behavior, and actual interaction in the local preview. For homepage search, the 390 × 844 acceptance viewport must show the header search icon without a keyboard; verify the full-width search surface and filters when opened. Check other relevant sizes and supported themes for the affected UI. State browser limitations if no connected session is available.

For application changes, run `npm run build` when appropriate and targeted checks for the changed behavior. Cover relevant error paths rather than adding tests that only repeat the implementation. Documentation-only changes need file/reference and diff checks, not an application build.

For URL changes, inspect HTTP status, redirect destination, canonical metadata, and parsed sitemap URLs. Verify the approved HTTPS host, no localhost/preview URLs, matching robots discovery, and cache revalidation after an authorized deployment. For future blog work, cover unauthorized access, draft leaks, evidence calculations, stale/invalid generation, repeat publishing, and the complete draft/edit/preview/publish journey.

Report separately what passed locally, in a browser, on the hosted site, in authenticated workflows, and on a physical device. A build, push, or HTTP 200 cannot establish all of these.

Look up implementation status in the owning document listed above and verify it against current source. Do not maintain a second dated feature-status snapshot in this guide.

When completing related work, update the owning document with the date, concrete checks, and any remaining hosted verification. Other documents need only a brief cross-reference where their existing summary would otherwise mislead. Before a broad repository search, consult this project map and the relevant implementation reference, then search narrowly from those landmarks. When an important file is added, moved, renamed, deleted, or changes responsibility, update this map or the relevant reference. Keep this guide current when a durable working rule or documentation ownership changes. Do not mark historical live findings resolved solely from local checks, and do not turn this guide into a transcript of temporary branch or dirty-file state.
