import { v } from 'convex/values'
import type { QueryCtx } from './_generated/server'
import { internalQuery, mutation, query } from './_generated/server'
import { optionalUser, requireUser } from './requireUser'

const mediaType = v.union(v.literal('movie'), v.literal('tv'))

// The covers a user picked over TMDB's default one. They live in their own table instead of
// overwriting follow.poster, so a choice works on titles that are not tracked and survives
// untracking and any refresh of the copied title metadata. Readers put it on top of
// whatever poster they already have.
export async function collectCustomPosters(context: QueryCtx, userId: string) {
  const rows = await context.db
    .query('customPoster')
    .withIndex('by_user_type_tmdbId', q => q.eq('userId', userId))
    .collect()

  return rows.map(({ type, tmdbId, poster }) => ({ type, tmdbId, poster }))
}

export const getMyCustomPosters = query({
  args: {},
  handler: async context => {
    const userId = await optionalUser(context)
    if (!userId) return []

    return await collectCustomPosters(context, userId)
  },
})

// For the widget endpoint, which authenticates with its own token instead of Clerk.
export const getCustomPostersOfUser = internalQuery({
  args: { userId: v.string() },
  handler: async (context, { userId }) => await collectCustomPosters(context, userId),
})

export const setCustomPoster = mutation({
  args: { type: mediaType, tmdbId: v.number(), poster: v.string() },
  handler: async (context, args) => {
    const userId = await requireUser(context)

    const existing = await context.db
      .query('customPoster')
      .withIndex('by_user_type_tmdbId', q => q.eq('userId', userId).eq('type', args.type).eq('tmdbId', args.tmdbId))
      .unique()

    if (existing) await context.db.patch(existing._id, { poster: args.poster })
    else await context.db.insert('customPoster', { userId, ...args })
  },
})
