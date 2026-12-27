import { api } from '#/../convex/_generated/api'
import { useMediaUserState } from '#/hooks/useMediaUserState'
import { useIsSignedIn } from '#/hooks/useIsSignedIn'
import { useOptimisticMutation } from '#/hooks/useOptimisticMutation'
import { useUndoableAction } from '#/hooks/useUndoableAction'
import { optimisticUnwatchMovie, optimisticWatchMovie } from '#/lib/optimisticTitles'
import type { MovieSectionItem } from '#/type/section'
import { useClerk } from '@clerk/tanstack-react-start'

// Section items already carry watchedAt, so watchlist cards derive the watched state
// locally by passing `knownIsWatched` and skip the query; the detail page (which builds
// the item from TMDB data) leaves it undefined and subscribes to the shared per-title
// user-state query.
export function useWatchMovie(movie: MovieSectionItem, knownIsWatched?: boolean) {
  const clerk = useClerk()
  const isSignedIn = useIsSignedIn()

  const { userState, isUserStateLoading } = useMediaUserState('movie', movie.tmdbId, knownIsWatched === undefined)
  const isWatched = knownIsWatched !== undefined ? knownIsWatched : userState?.isWatched
  const isWatchedLoading = knownIsWatched === undefined && isUserStateLoading

  const markMovieWatched = useOptimisticMutation(api.watch.markMovieWatched, optimisticWatchMovie)
  const unmarkMovieWatched = useOptimisticMutation(api.watch.unmarkMovieWatched, optimisticUnwatchMovie)

  const run = useUndoableAction()

  const onToggleWatch = () => {
    if (!isSignedIn) return clerk.openSignIn({ forceRedirectUrl: window.location.href })

    const target = { type: 'movie' as const, tmdbId: movie.tmdbId, title: movie.name }

    if (isWatched) run({ ...target, actionType: 'unwatch', action: unmarkMovieWatched({ tmdbId: movie.tmdbId }) })
    else
      run({
        ...target,
        actionType: 'watch',
        action: markMovieWatched({
          tmdbId: movie.tmdbId,
          name: movie.name,
          poster: movie.poster ?? null,
          backdrop: movie.backdrop ?? null,
          releaseDate: movie.releaseDate,
        }),
      })
  }

  return {
    isWatched,
    isWatchedLoading,
    onToggleWatch,
  }
}
