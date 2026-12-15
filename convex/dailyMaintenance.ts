import { v } from 'convex/values'
import { internalMutation } from './_generated/server'

/**
 * Removes scheduler history rows for one exact requestId on both channels.
 * Used only to clear an owner-deleted daily record so the cron can retry it.
 * Deletes nothing from Buffer; a post that still exists there is untouched.
 */
export const clearDailyRequest = internalMutation({
  args: { secret: v.string(), requestId: v.string(), allowOrphaned: v.boolean() },
  returns: v.object({ removed: v.number(), withBuffer: v.array(v.string()) }),
  handler: async (ctx, args) => {
    if (!process.env.SCHEDULER_SERVICE_TOKEN || args.secret !== process.env.SCHEDULER_SERVICE_TOKEN) throw new Error('Scheduler access denied.')
    const rows = await ctx.db.query('schedulerPosts').filter(q => q.eq(q.field('requestId'), args.requestId)).take(10)
    let removed = 0
    const withBuffer: string[] = []
    for (const row of rows) {
      // A record that still names a provider post is left alone unless the owner confirmed that post was deleted.
      if (row.bufferPostId && !args.allowOrphaned) { withBuffer.push(`${row.platform ?? 'unknown'}:${row.bufferPostId}`); continue }
      if (row.bufferPostId) withBuffer.push(`${row.platform ?? 'unknown'}:${row.bufferPostId}`)
      const players = await ctx.db.query('schedulerPostPlayers').withIndex('by_postId', q => q.eq('postId', row._id)).take(6)
      for (const player of players) await ctx.db.delete(player._id)
      await ctx.db.delete(row._id)
      removed++
    }
    return { removed, withBuffer }
  },
})
