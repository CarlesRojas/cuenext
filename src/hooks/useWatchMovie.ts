import { api } from '#/../convex/_generated/api'
import { useMediaUserState } from '#/hooks/useMediaUserState'
import { useUndoableAction } from '#/hooks/useUndoableAction'
import type { MovieSectionItem } from '#/type/section'
import { useClerk } from '@clerk/tanstack-react-start'
import { useMutation as useDbMutation } from 'convex/react'

// Section items already carry watchedAt, so watchlist cards derive the watched state
// locally by passing `knownIsWatched` and skip the query; the detail page (which builds
// the item from TMDB data) leaves it undefined and subscribes to the shared per-title
// user-state query.
export function useWatchMovie(movie: MovieSectionItem, knownIsWatched?: boolean) {
  const clerk = useClerk()

  const { userState, isUserStateLoading } = useMediaUserState('movie', movie.tmdbId, knownIsWatched === undefined)
  const isWatched = knownIsWatched !== undefined ? knownIsWatched : userState?.isWatched
  const isWatchedLoading = knownIsWatched === undefined && isUserStateLoading

  const markMovieWatched = useDbMutation(api.watch.markMovieWatched)
  const unmarkMovieWatched = useDbMutation(api.watch.unmarkMovieWatched)

  const { run, isPending } = useUndoableAction()

  const onToggleWatch = () => {
    if (!clerk.isSignedIn) return clerk.openSignIn({ forceRedirectUrl: window.location.href })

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

  const isLoading = isWatchedLoading || isPending

  return {
    isWatched,
    isWatchedLoading: isLoading,
    onToggleWatch,
  }
}
