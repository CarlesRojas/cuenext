import type { Doc } from '../_generated/dataModel'
import type { QueryCtx } from '../_generated/server'

// Everything the watchlist and upcoming lists need about a user's shows, in three range
// reads. The next episodes come from one read of the user's rows instead of one lookup per
// followed show, which made these queries slower with every show the user tracked.
export async function loadUserShows(context: QueryCtx, userId: string) {
  const [follows, stopped, nextEpisodes] = await Promise.all([
    context.db
      .query('follow')
      .withIndex('by_user_type', q => q.eq('userId', userId).eq('type', 'tv'))
      .collect(),
    context.db
      .query('stopped')
      .withIndex('by_user', q => q.eq('userId', userId))
      .collect(),
    context.db
      .query('nextEpisode')
      .withIndex('by_user_show', q => q.eq('userId', userId))
      .collect(),
  ])

  return {
    follows,
    stoppedShowIds: new Set(stopped.map(row => row.tmdbId)),
    nextEpisodeByShow: new Map<number, Doc<'nextEpisode'>>(nextEpisodes.map(row => [row.showTmdbId, row])),
  }
}

export async function loadUserMovies(context: QueryCtx, userId: string) {
  const [follows, watched] = await Promise.all([
    context.db
      .query('follow')
      .withIndex('by_user_type', q => q.eq('userId', userId).eq('type', 'movie'))
      .collect(),
    context.db
      .query('movie')
      .withIndex('by_user', q => q.eq('userId', userId))
      .collect(),
  ])

  return { follows, watchedAtByMovie: new Map(watched.map(row => [row.tmdbId, row.watchedAt])) }
}
