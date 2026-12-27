import { api } from '#/../convex/_generated/api'
import { useIsSignedIn } from '#/hooks/useIsSignedIn'
import { useOptimisticMutation } from '#/hooks/useOptimisticMutation'
import { useUndoableAction } from '#/hooks/useUndoableAction'
import { optimisticUnwatchEpisodes, optimisticWatchEpisodes } from '#/lib/optimisticTitles'
import { useClerk } from '@clerk/tanstack-react-start'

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
  const isSignedIn = useIsSignedIn()

  const markEpisodesWatched = useOptimisticMutation(api.watch.markMultipleEpisodesAsWatched, optimisticWatchEpisodes)
  const unmarkEpisodesWatched = useOptimisticMutation(
    api.watch.unmarkMultipleEpisodesAsWatched,
    optimisticUnwatchEpisodes,
  )
  const run = useUndoableAction()

  const watchMultipleEpisodes = (episodes: EpisodeIdentifier[], title: string) => {
    if (!isSignedIn) return clerk.openSignIn({ forceRedirectUrl: window.location.href })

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
    if (!isSignedIn) return clerk.openSignIn({ forceRedirectUrl: window.location.href })

    run({
      type: 'tv',
      tmdbId: showId,
      title,
      actionType: 'unwatchMultiple',
      action: unmarkEpisodesWatched({ showTmdbId: showId, episodes }),
    })
  }

  return { watchMultipleEpisodes, unwatchMultipleEpisodes }
}
