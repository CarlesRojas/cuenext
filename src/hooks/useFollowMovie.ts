import { api } from '#/../convex/_generated/api'
import { useFollowedIds } from '#/hooks/useFollowedIds'
import { useIsSignedIn } from '#/hooks/useIsSignedIn'
import { useOptimisticMutation } from '#/hooks/useOptimisticMutation'
import { useUndoableAction } from '#/hooks/useUndoableAction'
import { optimisticFollow, optimisticUnfollow } from '#/lib/optimisticTitles'
import type { TmdbMovieMinimal } from '#/type/tmdb'
import { useClerk } from '@clerk/tanstack-react-start'

export function useFollowMovie(movie: TmdbMovieMinimal) {
  const clerk = useClerk()
  const isSignedIn = useIsSignedIn()

  const { followedIds, isFollowedLoading } = useFollowedIds('movie')
  const isFollowed = followedIds.has(movie.id)

  const markAsFollowed = useOptimisticMutation(api.library.follow, optimisticFollow)
  const unmarkAsFollowed = useOptimisticMutation(api.library.unfollow, optimisticUnfollow)

  const run = useUndoableAction()

  const toggleFollow = (id: number, title: string) => {
    if (!isSignedIn) return clerk.openSignIn({ forceRedirectUrl: window.location.href })

    const target = { type: 'movie' as const, tmdbId: id, title }

    if (isFollowed) run({ ...target, actionType: 'unfollow', action: unmarkAsFollowed({ type: 'movie', tmdbId: id }) })
    else
      run({
        ...target,
        actionType: 'follow',
        action: markAsFollowed({
          type: 'movie',
          tmdbId: id,
          name: movie.title,
          poster: movie.poster_path ?? null,
          backdrop: movie.backdrop_path ?? null,
          releaseDate: new Date(movie.release_date).getTime(),
        }),
      })
  }

  return {
    isFollowed,
    isFollowedLoading,
    toggleFollow,
  }
}
