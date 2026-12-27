import { api } from '#/../convex/_generated/api'
import { useFollowedIds } from '#/hooks/useFollowedIds'
import { useShowTrackState } from '#/hooks/useShowTrackState'
import { useUndoableAction } from '#/hooks/useUndoableAction'
import type { TmdbTvMinimal } from '#/type/tmdb'
import { useClerk } from '@clerk/tanstack-react-start'
import { useMutation as useDbMutation } from 'convex/react'

// The one track button of a show, shared by the show page and the cards: tracks an
// untracked show, resumes a stopped one and stops any other. Stopping a show with no
// watched episodes untracks it, the backend decides which of the two applies.
export function useFollowEpisode(episode: TmdbTvMinimal) {
  const clerk = useClerk()

  const { followedIds, isFollowedLoading } = useFollowedIds('tv')
  const { stoppedIds, finishedIds, isTrackStateLoading } = useShowTrackState()

  const isFollowed = followedIds.has(episode.id)
  const isStopped = isFollowed && stoppedIds.has(episode.id)
  const isFinished = isFollowed && finishedIds.has(episode.id)

  const markAsFollowed = useDbMutation(api.library.follow)
  const stopOrUnfollow = useDbMutation(api.stopped.stopOrUnfollow)
  const setUnstopped = useDbMutation(api.stopped.setUnstopped)
  const { run, isPending } = useUndoableAction()

  const toggleFollow = (id: number, title: string) => {
    if (!clerk.isSignedIn) return clerk.openSignIn({ forceRedirectUrl: window.location.href })

    const target = { type: 'tv' as const, tmdbId: id, title }

    if (!isFollowed) {
      const action = markAsFollowed({
        type: 'tv',
        tmdbId: id,
        name: episode.name,
        poster: episode.poster_path ?? null,
        backdrop: episode.backdrop_path ?? null,
        releaseDate: 0,
      })

      run({
        ...target,
        actionType: 'follow',
        // A show without a next episode row doesn't show up in any list, so build it.
        action: action.then(result => ({ ...result, nextEpisodeRecomputed: false })),
      })
    } else if (isStopped) run({ ...target, actionType: 'unstop', action: setUnstopped({ tmdbId: id }) })
    else
      run({
        ...target,
        actionType: 'stop',
        action: stopOrUnfollow({ tmdbId: id }).then(({ undo, unfollowed }) => ({
          undo,
          actionType: unfollowed ? 'unfollow' : 'stop',
        })),
      })
  }

  const isLoading = isFollowedLoading || isTrackStateLoading || isPending

  return {
    isFollowed,
    isStopped,
    isFinished,
    isFollowedLoading: isLoading,
    toggleFollow,
  }
}
