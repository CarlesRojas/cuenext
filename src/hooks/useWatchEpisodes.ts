import { api } from '#/../convex/_generated/api'
import { useUndoableAction } from '#/hooks/useUndoableAction'
import { useClerk } from '@clerk/tanstack-react-start'
import { useMutation as useDbMutation } from 'convex/react'

interface UseWatchEpisodesProps {
  showId: number
  showName: string
  showPoster?: string | null
  showBackdrop?: string | null
}

interface EpisodeIdentifier {
  seasonNumber: number
  episodeNumber: number
}

export function useWatchEpisodes({ showId, showName, showPoster, showBackdrop }: UseWatchEpisodesProps) {
  const clerk = useClerk()

  const markEpisodesWatched = useDbMutation(api.watch.markMultipleEpisodesAsWatched)
  const unmarkEpisodesWatched = useDbMutation(api.watch.unmarkMultipleEpisodesAsWatched)
  const { run, isPending } = useUndoableAction()

  const watchMultipleEpisodes = (episodes: EpisodeIdentifier[], title: string) => {
    if (!clerk.isSignedIn) return clerk.openSignIn({ forceRedirectUrl: window.location.href })

    run({
      type: 'tv',
      tmdbId: showId,
      title,
      actionType: 'watchMultiple',
      action: markEpisodesWatched({
        showTmdbId: showId,
        episodes,
        showName,
        showPoster: showPoster ?? null,
        showBackdrop: showBackdrop ?? null,
        releaseDate: 0,
      }),
    })
  }

  const unwatchMultipleEpisodes = (episodes: EpisodeIdentifier[], title: string) => {
    if (!clerk.isSignedIn) return clerk.openSignIn({ forceRedirectUrl: window.location.href })

    run({
      type: 'tv',
      tmdbId: showId,
      title,
      actionType: 'unwatchMultiple',
      action: unmarkEpisodesWatched({ showTmdbId: showId, episodes }),
    })
  }

  return { isWatchEpisodesLoading: isPending, watchMultipleEpisodes, unwatchMultipleEpisodes }
}
