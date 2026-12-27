import { api } from '#/../convex/_generated/api'
import { useFollowedIds } from '#/hooks/useFollowedIds'
import { useShowTrackState } from '#/hooks/useShowTrackState'
import { useUndoToast } from '#/hooks/useUndoToast'
import type { TmdbTvMinimal } from '#/type/tmdb'
import { useClerk } from '@clerk/tanstack-react-start'
import { useMutation } from '@tanstack/react-query'
import { useAction, useMutation as useDbMutation } from 'convex/react'

// The one track button of a show, shared by the show page and the cards: tracks an
// untracked show, resumes a stopped one and stops any other. Stopping a show with no
// watched episodes untracks it, the backend decides which of the two applies.
export function useFollowEpisode(episode: TmdbTvMinimal) {
  const clerk = useClerk()
  const { showUndoToast } = useUndoToast()

  const { followedIds, isFollowedLoading } = useFollowedIds('tv')
  const { stoppedIds, finishedIds, isTrackStateLoading } = useShowTrackState()

  const isFollowed = followedIds.has(episode.id)
  const isStopped = isFollowed && stoppedIds.has(episode.id)
  const isFinished = isFollowed && finishedIds.has(episode.id)

  const markAsFollowed = useDbMutation(api.library.follow)
  const unmarkAsFollowed = useDbMutation(api.library.unfollow)
  const stopOrUnfollow = useDbMutation(api.stopped.stopOrUnfollow)
  const setStopped = useDbMutation(api.stopped.setStopped)
  const setUnstopped = useDbMutation(api.stopped.setUnstopped)
  const updateNextEpisode = useAction(api.nextEpisode.updateNextEpisode)

  const follow = useMutation({
    mutationFn: async ({ id, followedAt, stopped }: { id: number; followedAt?: number; stopped?: boolean }) => {
      await markAsFollowed({
        type: 'tv',
        tmdbId: id,
        name: episode.name,
        poster: episode.poster_path ?? null,
        backdrop: episode.backdrop_path ?? null,
        releaseDate: 0,
        followedAt,
      })
      if (stopped) await setStopped({ tmdbId: id })
      await updateNextEpisode({ tmdbId: id })
    },
  })

  const unfollow = useMutation({
    mutationFn: async ({ id }: { id: number }) => await unmarkAsFollowed({ type: 'tv', tmdbId: id }),
  })

  const stop = useMutation({
    mutationFn: async ({ id }: { id: number }) => await stopOrUnfollow({ tmdbId: id }),
  })

  const resume = useMutation({
    mutationFn: async ({ id }: { id: number }) => await setUnstopped({ tmdbId: id }),
  })

  const toggleFollow = async (id: number, title: string) => {
    if (!clerk.isSignedIn) return clerk.openSignIn({ forceRedirectUrl: window.location.href })

    const mediaKey = `tv-${id}`

    if (!isFollowed) {
      await follow.mutateAsync({ id })
      showUndoToast(title, 'follow', mediaKey, async () => await unfollow.mutateAsync({ id }))
    } else if (isStopped) {
      await resume.mutateAsync({ id })
      showUndoToast(title, 'unstop', mediaKey, async () => await setStopped({ tmdbId: id }))
    } else {
      const { unfollowed } = await stop.mutateAsync({ id })

      if (unfollowed)
        showUndoToast(title, 'unfollow', mediaKey, async () => await follow.mutateAsync({ id, ...unfollowed }))
      else showUndoToast(title, 'stop', mediaKey, async () => await resume.mutateAsync({ id }))
    }
  }

  const isLoading =
    isFollowedLoading ||
    isTrackStateLoading ||
    follow.isPending ||
    unfollow.isPending ||
    stop.isPending ||
    resume.isPending

  return {
    isFollowed,
    isStopped,
    isFinished,
    isFollowedLoading: isLoading,
    toggleFollow,
  }
}
