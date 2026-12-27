import { api } from '#/../convex/_generated/api'
import ShowEpisode, { ShowEpisodeSkeleton } from '#/component/ShowEpisode'
import { ShowSeason } from '#/component/ShowSeason'
import { useFollowedIds } from '#/hooks/useFollowedIds'
import { useIsSignedIn } from '#/hooks/useIsSignedIn'
import useShowInfo from '#/hooks/useShowInfo'
import { useShowTrackState } from '#/hooks/useShowTrackState'
import { TMDB_STALE_TIME, tmdbStale } from '#/lib/tmdbQuery'
import type { TmdbTv } from '#/type/tmdb'
import { convexAction, convexQuery } from '@convex-dev/react-query'
import { useQueries, useQuery } from '@tanstack/react-query'
import { AnimatePresence, motion } from 'motion/react'

// Enough to reach the bottom of the screen, so what comes after them shows up below it
const PLACEHOLDER_SEASONS = 8

interface Props {
  showId: number
  // Missing until it loads
  show?: TmdbTv
}

export function ShowSeasons({ showId, show }: Props) {
  const isSignedIn = useIsSignedIn()

  // The show already says which seasons it has, so their cards are drawn before their episodes arrive
  const seasonList = (show?.seasons ?? []).filter(season => season.season_number !== 0 && season.episode_count > 0)

  const seasonQueries = useQueries({
    queries: seasonList.map(season => ({
      ...convexAction(api.tmdb.getShowSeasonDetails, { tmdbId: showId, seasonNumber: season.season_number }),
      ...tmdbStale(TMDB_STALE_TIME.SIX_HOURS),
    })),
  })

  const watchedEpisodes = useQuery({
    ...convexQuery(api.watch.getWatchedEpisodesForShow, { showTmdbId: showId }),
    enabled: isSignedIn,
  })

  const showInfo = useShowInfo({ showId })

  const { data: nextEpisode, isLoading: isNextEpisodeLoading } = useQuery({
    ...convexQuery(api.watch.getNextEpisode, { tmdbId: showId }),
    enabled: isSignedIn,
  })

  const { followedIds, isFollowedLoading } = useFollowedIds('tv')
  const { finishedIds } = useShowTrackState()

  // Also until it is known whether there is a next episode, because it goes above the seasons
  if (!show || (isNextEpisodeLoading && isFollowedLoading))
    return (
      <div className="screen-px pb-8">
        <div className="page-width flex flex-col gap-3">
          <div className="flex h-7 items-center">
            <div className="h-5 w-32 animate-pulse rounded-lg bg-neutral-800" />
          </div>

          {Array.from({ length: PLACEHOLDER_SEASONS }, (_, index) => (
            <div key={index} className="h-24.5 animate-pulse rounded-[22px] bg-neutral-800" />
          ))}
        </div>
      </div>
    )

  const regularSeasons = seasonList.flatMap((season, index) =>
    seasonQueries[index].isError ? [] : [{ ...season, episodes: seasonQueries[index].data?.episodes }],
  )

  if (regularSeasons.length === 0) return null

  const nextSeason = nextEpisode && regularSeasons.find(season => season.season_number - 1 === nextEpisode.seasonNumber)
  const completeNextEpisode = nextSeason?.episodes?.find(
    episode => episode.episode_number - 1 === nextEpisode?.episodeNumber,
  )

  // Its space is kept while the episodes of its season are on their way, or while the user's data is
  // and the show is one of theirs
  const hasNextEpisode = isNextEpisodeLoading
    ? followedIds.has(showId) && !finishedIds.has(showId)
    : !!completeNextEpisode || (!!nextSeason && !nextSeason.episodes)

  const continuousEpisodeNumbers = showInfo.data?.continuousEpisodeNumbers || regularSeasons.length === 1

  return (
    <div className="screen-px pb-8">
      {/* Tracking or finishing the show slides it in and out */}
      <AnimatePresence initial={false}>
        {hasNextEpisode && (
          <motion.div
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: 'auto', opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ type: 'spring', stiffness: 300, damping: 30 }}
            className="overflow-hidden"
          >
            <div className="page-width flex flex-col gap-3 pb-11">
              <h2 className="text-lg font-semibold opacity-80">Next Episode</h2>

              {completeNextEpisode ? (
                <ShowEpisode
                  episode={completeNextEpisode}
                  continuousEpisodeNumbers={continuousEpisodeNumbers}
                  showName={show.name}
                  showPoster={show.poster_path}
                  showBackdrop={show.backdrop_path}
                  showId={show.id}
                />
              ) : (
                <ShowEpisodeSkeleton />
              )}
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      <div className="page-width flex flex-col gap-3">
        <h2 className="text-lg font-semibold opacity-80">All episodes</h2>

        {regularSeasons.map((season, index) => (
          <ShowSeason
            key={season.id}
            showId={show.id}
            season={season}
            episodeCount={season.episode_count}
            continuousEpisodeNumbers={continuousEpisodeNumbers}
            showName={show.name}
            showPoster={show.poster_path}
            showBackdrop={show.backdrop_path}
            seasonWatchedEpisodes={watchedEpisodes.data?.filter(we => we.seasonNumber === season.season_number - 1)}
            previousUnwatchedEpisodes={
              watchedEpisodes.data
                ? regularSeasons
                    .slice(0, index)
                    .flatMap(s => s.episodes || [])
                    .filter(
                      ep =>
                        !watchedEpisodes.data.some(
                          we => we.seasonNumber === ep.season_number - 1 && we.episodeNumber === ep.episode_number - 1,
                        ),
                    )
                : undefined
            }
          />
        ))}

        {/* {specials && (
          <h2
            className={cn(
              'tracking mt-4 text-lg font-semibold opacity-80',
              (completeNextEpisode || regularSeasons.length > 0) && 'mt-4',
            )}
          >
            Specials
          </h2>
        )}

        {specials && (
          <ShowSeason
            key={specials.id}
            showId={show.id}
            season={specials}
            isSpecials
            continuousEpisodeNumbers={continuousEpisodeNumbers}
            showName={show.name}
            showPoster={show.poster_path}
            showBackdrop={show.backdrop_path}
            previousUnwatchedEpisodes={[]}
          />
        )} */}
      </div>
    </div>
  )
}
