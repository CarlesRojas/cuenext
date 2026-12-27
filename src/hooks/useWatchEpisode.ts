import { api } from '#/../convex/_generated/api'
import { useIsSignedIn } from '#/hooks/useIsSignedIn'
import { useOptimisticMutation } from '#/hooks/useOptimisticMutation'
import { useUndoableAction } from '#/hooks/useUndoableAction'
import { optimisticUnwatchEpisode, optimisticWatchEpisode } from '#/lib/optimisticTitles'
import type { TvSectionItemMinimal } from '#/type/section'
import { useClerk } from '@clerk/tanstack-react-start'
import { convexQuery } from '@convex-dev/react-query'
import { useQuery } from '@tanstack/react-query'

// All episode rows of a show share one getWatchedEpisodesForShow subscription (the show page
// already loads it with identical args, so react-query dedupes them) instead of each row
// issuing its own per-episode lookup. Callers that already know the watched state
// (watchlist cards, whose item is by definition the next unwatched episode) pass
// `knownIsWatched` to skip the query entirely.
export function useWatchEpisode(episode: TvSectionItemMinimal, knownIsWatched?: boolean) {
  const clerk = useClerk()
  const isSignedIn = useIsSignedIn()

  const { data: watchedEpisodes, isLoading } = useQuery({
    ...convexQuery(api.watch.getWatchedEpisodesForShow, { showTmdbId: episode.showTmdbId }),
    enabled: isSignedIn && knownIsWatched === undefined,
  })

  const isWatched =
    knownIsWatched !== undefined
      ? knownIsWatched
      : watchedEpisodes?.some(
          we => we.seasonNumber === episode.seasonNumber && we.episodeNumber === episode.episodeNumber,
        )

  const isWatchedLoading = knownIsWatched === undefined && isLoading

  const markEpisodeWatched = useOptimisticMutation(api.watch.markEpisodeWatched, optimisticWatchEpisode)
  const unmarkEpisodeWatched = useOptimisticMutation(api.watch.unmarkEpisodeWatched, optimisticUnwatchEpisode)
  const run = useUndoableAction()

  const onToggleWatch = () => {
    if (!isSignedIn) return clerk.openSignIn({ forceRedirectUrl: window.location.href })

    const { showTmdbId, seasonNumber, episodeNumber, name } = episode

    const target = {
      type: 'tv' as const,
      tmdbId: showTmdbId,
      title: `S${seasonNumber + 1} E${episodeNumber + 1} of ${name}`,
    }

    if (isWatched)
      run({
        ...target,
        actionType: 'unwatch',
        action: unmarkEpisodeWatched({ showTmdbId, seasonNumber, episodeNumber }),
      })
    else
      run({
        ...target,
        actionType: 'watch',
        action: markEpisodeWatched({
          showTmdbId,
          seasonNumber,
          episodeNumber,
          showName: name,
          showPoster: episode.poster ?? null,
          showBackdrop: episode.backdrop ?? null,
          releaseDate: 0,
        }),
      })
  }

  return {
    isWatched,
    isWatchedLoading,
    onToggleWatch,
  }
}
