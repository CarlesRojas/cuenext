import { v } from 'convex/values'
import { mutation, query } from './_generated/server'
import { isShowFinished } from './lib/nextEpisodeCompute'
import { recordUndo } from './lib/undo'
import { requireUser } from './requireUser'

// TODO optimistic update
export const setStopped = mutation({
  args: {
    tmdbId: v.number(),
  },
  handler: async (context, args) => {
    const userId = await requireUser(context)

    const existingStopped = await context.db
      .query('stopped')
      .withIndex('by_user_tmdbId', q => q.eq('userId', userId).eq('tmdbId', args.tmdbId))
      .unique()

    if (!existingStopped) await context.db.insert('stopped', { userId, tmdbId: args.tmdbId, stoppedAt: Date.now() })
  },
})

// The single "Stop Watching" action. A show with watched episodes moves to the stopped
// list, one with none is untracked. Specials (season -1) don't count as watched, same as in
// the progress.
export const stopOrUnfollow = mutation({
  args: {
    tmdbId: v.number(),
  },
  handler: async (context, args) => {
    const userId = await requireUser(context)

    return await recordUndo(context, userId, { type: 'tv', tmdbId: args.tmdbId }, async () => {
      const watchedEpisode = await context.db
        .query('episode')
        .withIndex('by_user_show_season_episode', q =>
          q.eq('userId', userId).eq('showTmdbId', args.tmdbId).gte('seasonNumber', 0),
        )
        .first()

      const stopped = await context.db
        .query('stopped')
        .withIndex('by_user_tmdbId', q => q.eq('userId', userId).eq('tmdbId', args.tmdbId))
        .unique()

      if (watchedEpisode) {
        if (!stopped) await context.db.insert('stopped', { userId, tmdbId: args.tmdbId, stoppedAt: Date.now() })
        return { unfollowed: false }
      }

      const follow = await context.db
        .query('follow')
        .withIndex('by_user_type_tmdbId', q => q.eq('userId', userId).eq('type', 'tv').eq('tmdbId', args.tmdbId))
        .unique()

      if (stopped) await context.db.delete(stopped._id)
      if (follow) await context.db.delete(follow._id)

      return { unfollowed: true }
    })
  },
})

// Tells the track buttons which shows can be resumed and which have nothing left to stop.
// A stopped show with no watched episodes is left out, so its button untracks it.
export const listShowTrackState = query({
  args: {},
  handler: async context => {
    const userId = await requireUser(context)

    const stoppedShows = await context.db
      .query('stopped')
      .withIndex('by_user', q => q.eq('userId', userId))
      .collect()

    const nextEpisodes = await context.db
      .query('nextEpisode')
      .withIndex('by_user_show', q => q.eq('userId', userId))
      .collect()

    const startedIds = new Set(nextEpisodes.filter(ep => ep.lastWatchedAt !== null).map(ep => ep.showTmdbId))

    return {
      startedIds: [...startedIds],
      stoppedIds: stoppedShows.map(show => show.tmdbId).filter(id => startedIds.has(id)),
      finishedIds: nextEpisodes.filter(isShowFinished).map(ep => ep.showTmdbId),
    }
  },
})

// TODO optimistic update
export const setUnstopped = mutation({
  args: {
    tmdbId: v.number(),
  },
  handler: async (context, args) => {
    const userId = await requireUser(context)

    return await recordUndo(context, userId, { type: 'tv', tmdbId: args.tmdbId }, async () => {
      const existingStopped = await context.db
        .query('stopped')
        .withIndex('by_user_tmdbId', q => q.eq('userId', userId).eq('tmdbId', args.tmdbId))
        .unique()

      if (existingStopped) await context.db.delete(existingStopped._id)

      return {}
    })
  },
})
