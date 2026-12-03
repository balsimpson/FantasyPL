import { getPlayerRoute } from "~/composables/usePlayerRoute";
import { getPublicSiteOrigin } from "~/utils/site-url";
import { articleDatabase, publishedArticleResponse } from "../utils/articles";
import { getCachedFplBootstrap } from "../utils/fpl-bootstrap";

const SOURCE_TIMEOUT_MS = 3_000;

const escapeXml = (value: string) =>
	value.replace(/[<>&'"]/g, (character) => {
		const entities: Record<string, string> = {
			"&": "&amp;",
			"<": "&lt;",
			">": "&gt;",
			"'": "&apos;",
			'"': "&quot;",
		};

		return entities[character]!;
	});

export default defineCachedEventHandler(
	async (event) => {
		const config = useRuntimeConfig(event);
		const origin = getPublicSiteOrigin(config.public.SITE_URL);
		const signal = AbortSignal.timeout(SOURCE_TIMEOUT_MS);

		// The player cache is shared. Bound this request without cancelling a
		// refresh that other routes may also be waiting on.
		let abort!: () => void;
		const deadline = new Promise<never>((_, reject) => {
			abort = () => reject(signal.reason);
			signal.addEventListener("abort", abort, { once: true });
		});
		const loadPublishedArticles = async () => {
			if (!(config.contentConvexUrl || config.CONVEX_URL) || !config.contentServiceToken) return [];
			const { client, api } = articleDatabase({
				fetch: (input, init) => fetch(input, { ...init, signal }),
			});
			const articles = await client.query(api.articles.listPublished, { limit: 100 });
			return articles.map((record) => {
				const article = publishedArticleResponse(record);
				return { loc: `${origin}/blog/${article.slug}`, lastmod: new Date(article.updatedAt).toISOString() };
			});
		};
		const [{ data }, publishedArticles] = await Promise.race([
			Promise.all([getCachedFplBootstrap(event), loadPublishedArticles()]),
			deadline,
		]).catch(() => {
			// Don't overwrite a complete sitemap with a successful partial list.
			throw createError({ statusCode: 503, statusMessage: "Sitemap temporarily unavailable" });
		}).finally(() => signal.removeEventListener("abort", abort));

		const playerUrls = (data.elements as Array<Parameters<typeof getPlayerRoute>[0]>)
			.filter((player) => player?.id !== undefined && player?.id !== null)
			.map((player) => `${origin}${getPlayerRoute(player)}`);
		const entries: { loc: string; lastmod?: string }[] = [...new Set([`${origin}/`, `${origin}/players`, `${origin}/manager`, `${origin}/blog`, `${origin}/wallpaper`, ...playerUrls])].map((loc) => ({ loc }));
		const urls = [...entries, ...publishedArticles];

		setHeader(event, "content-type", "application/xml; charset=utf-8");

		return `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${urls
			.map(
				({ loc, lastmod }) => `  <url>
    <loc>${escapeXml(loc)}</loc>${lastmod ? `
    <lastmod>${escapeXml(lastmod)}</lastmod>` : ''}
  </url>`
			)
			.join("\n")}
</urlset>
`;
	},
	{ name: "sitemap-sportsync-v4", maxAge: 5 * 60, swr: true }
);
