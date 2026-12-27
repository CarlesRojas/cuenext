import { api } from '#/../convex/_generated/api'
import { useFollowedIds } from '#/hooks/useFollowedIds'
import { useUndoableAction } from '#/hooks/useUndoableAction'
import type { TmdbMovieMinimal } from '#/type/tmdb'
import { useClerk } from '@clerk/tanstack-react-start'
import { useMutation as useDbMutation } from 'convex/react'

export function useFollowMovie(movie: TmdbMovieMinimal) {
  const clerk = useClerk()

  const { followedIds, isFollowedLoading } = useFollowedIds('movie')
  const isFollowed = followedIds.has(movie.id)

  const markAsFollowed = useDbMutation(api.library.follow)
  const unmarkAsFollowed = useDbMutation(api.library.unfollow)

  const { run, isPending } = useUndoableAction()

  const toggleFollow = (id: number, title: string) => {
    if (!clerk.isSignedIn) return clerk.openSignIn({ forceRedirectUrl: window.location.href })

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

  const isLoading = isFollowedLoading || isPending

  return {
    isFollowed,
    isFollowedLoading: isLoading,
    toggleFollow,
  }
}
