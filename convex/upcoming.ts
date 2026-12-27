import type { QueryCtx } from './_generated/server'
import { query } from './_generated/server'
import { loadUserMovies, loadUserShows } from './lib/userShows'
import { requireUser } from './requireUser'

// Plain helpers shared with the widget payload (convex/widget.ts), so the widget's
// Upcoming list can't drift from the page's.
export async function buildUpcomingTv(context: QueryCtx, userId: string) {
  const { follows, stoppedShowIds, nextEpisodeByShow } = await loadUserShows(context, userId)

  const tvUpcoming: Array<{
    tmdbId: number
    name: string
    poster: string | null
    backdrop: string | null
    type: 'tv'
  }> = []

  for (const follow of follows) {
    if (stoppedShowIds.has(follow.tmdbId)) continue

    const nextEp = nextEpisodeByShow.get(follow.tmdbId)
    if (!nextEp) continue

    const isFinished =
      nextEp.seasonNumber === -1 && nextEp.episodeNumber === -1 && ['ended', 'canceled'].includes(nextEp.status)
    if (isFinished) continue

    tvUpcoming.push({
      tmdbId: follow.tmdbId,
      name: follow.name,
      poster: follow.poster,
      backdrop: follow.backdrop,
      type: 'tv',
    })
  }

  return tvUpcoming
}

export const getUpcomingTvWatchlist = query({
  args: {},
  handler: async context => {
    const userId = await requireUser(context)

    return await buildUpcomingTv(context, userId)
  },
})

export async function buildUpcomingMovies(context: QueryCtx, userId: string) {
  const { follows, watchedAtByMovie } = await loadUserMovies(context, userId)

  const movieUpcoming: Array<{
    tmdbId: number
    name: string
    poster: string | null
    backdrop: string | null
    type: 'movie'
  }> = []

  for (const follow of follows) {
    if (watchedAtByMovie.has(follow.tmdbId)) continue

    movieUpcoming.push({
      tmdbId: follow.tmdbId,
      name: follow.name,
      poster: follow.poster,
      backdrop: follow.backdrop,
      type: 'movie',
    })
  }

  return movieUpcoming
}

export const getUpcomingMoviesWatchlist = query({
  args: {},
  handler: async context => {
    const userId = await requireUser(context)

    return await buildUpcomingMovies(context, userId)
  },
})
