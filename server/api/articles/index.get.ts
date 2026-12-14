import { articleDatabase, publishedArticleResponse, articleStorageError } from '../../utils/articles'
import { getArticlePreviewPlayers } from '../../../utils/article-preview'

export default defineEventHandler(async event => {
  setHeader(event, 'Cache-Control', 'public, max-age=60, s-maxage=300, stale-while-revalidate=600')
  const { client, api } = articleDatabase()
  try {
    const edit = getQuery(event).view === 'matchday'
    const articles = await client.query(api.articles.listPublished, { limit: edit ? 2 : 100 })
    if (edit) return articles.map(record => {
      const { title, slug, template, body, gameweek } = publishedArticleResponse(record)
      return { title, slug, template, gameweek, code: getArticlePreviewPlayers(body, template)[0]?.photoCode }
    })
    return articles.map(article => publishedArticleResponse(article))
  } catch (error) { throw articleStorageError(error) }
})
