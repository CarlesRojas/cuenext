import { api } from '#/../convex/_generated/api'
import type { Doc, Id } from '#/../convex/_generated/dataModel'
import type { TvSections } from '#/../convex/lib/sections'
import { getMovieSection, getTvSection, groupMovieItems, groupTvItems } from '#/../convex/lib/sections'
import { computeNextEpisode, isShowFinished } from '#/../convex/lib/nextEpisodeCompute'
import type { MediaType } from '#/type/media'
import type { MovieSectionItem, TvSectionItem } from '#/type/section'
import type { OptimisticLocalStore } from 'convex/browser'
import type { FunctionArgs } from 'convex/server'

// What the server is about to answer to tracking, stopping and watching, painted right away on
// every list and button that shows the title. Convex replaces it with the real result, or takes
// it back when the mutation fails. Queries that are not loaded are left alone.

interface EpisodeId {
  seasonNumber: number
  episodeNumber: number
}

const TV_LISTS: Record<FunctionArgs<typeof api.watchlist.getTvSectionPaginated>['section'], keyof TvSections> = {
  next: 'watchNext',
  unstarted: 'haventStarted',
  stopped: 'stoppedWatching',
  finished: 'finished',
  waiting: 'waitingForEpisodes',
}

const MOVIE_LISTS = { next: 'watchNext', waiting: 'unreleased', finished: 'finished' } as const

const withId = (ids: number[], id: number) => (ids.includes(id) ? ids : [...ids, id])
const withoutId = (ids: number[], id: number) => ids.filter(other => other !== id)

function setFollowed(store: OptimisticLocalStore, type: MediaType, tmdbId: number, isFollowed: boolean) {
  const ids = store.getQuery(api.library.listFollowedIds, { type })
  if (ids) store.setQuery(api.library.listFollowedIds, { type }, (isFollowed ? withId : withoutId)(ids, tmdbId))
}

function setStopped(store: OptimisticLocalStore, tmdbId: number, isStopped: boolean) {
  const state = store.getQuery(api.stopped.listShowTrackState, {})
  if (!state) return

  const stoppedIds = (isStopped ? withId : withoutId)(state.stoppedIds, tmdbId)
  store.setQuery(api.stopped.listShowTrackState, {}, { ...state, stoppedIds })
}

const findShow = (store: OptimisticLocalStore, tmdbId: number) => {
  const sections = store.getQuery(api.watchlist.getTvSections, {})
  const pages = store.getAllQueries(api.watchlist.getTvSectionPaginated).map(({ value }) => value?.page ?? [])

  return [...Object.values(sections ?? {}), ...pages].flat().find(item => item.showTmdbId === tmdbId)
}

// Changes a show on every list, moving it to the one it belongs to. Null takes it out.
function updateShow(
  store: OptimisticLocalStore,
  tmdbId: number,
  change: (item: TvSectionItem) => TvSectionItem | null,
) {
  const changeItem = (item: TvSectionItem) => (item.showTmdbId === tmdbId ? (change(item) ?? []) : item)

  const sections = store.getQuery(api.watchlist.getTvSections, {})
  if (sections)
    store.setQuery(api.watchlist.getTvSections, {}, groupTvItems(Object.values(sections).flat().flatMap(changeItem)))

  for (const { args, value } of store.getAllQueries(api.watchlist.getTvSectionPaginated)) {
    if (!value?.page.some(item => item.showTmdbId === tmdbId)) continue

    const page = value.page.flatMap(changeItem).filter(item => getTvSection(item) === TV_LISTS[args.section])
    store.setQuery(api.watchlist.getTvSectionPaginated, args, { ...value, page })
  }
}

function updateMovie(
  store: OptimisticLocalStore,
  tmdbId: number,
  change: (item: MovieSectionItem) => MovieSectionItem | null,
  // The movie, when it may not be on the lists yet
  newItem?: MovieSectionItem,
) {
  const now = Date.now()
  const changeItem = (item: MovieSectionItem) => (item.tmdbId === tmdbId ? (change(item) ?? []) : item)

  const sections = store.getQuery(api.watchlist.getMovieSections, {})
  if (sections) {
    const items = Object.values(sections).flat()
    const isListed = items.some(item => item.tmdbId === tmdbId)
    const allItems = newItem && !isListed ? [...items, newItem] : items

    store.setQuery(api.watchlist.getMovieSections, {}, groupMovieItems(allItems.flatMap(changeItem), now))
  }

  for (const { args, value } of store.getAllQueries(api.watchlist.getMovieSectionPaginated)) {
    if (!value?.page.some(item => item.tmdbId === tmdbId)) continue

    const page = value.page.flatMap(changeItem).filter(item => getMovieSection(item, now) === MOVIE_LISTS[args.section])
    store.setQuery(api.watchlist.getMovieSectionPaginated, args, { ...value, page })
  }
}

export function optimisticFollow(store: OptimisticLocalStore, args: FunctionArgs<typeof api.library.follow>) {
  const { type, tmdbId, name, poster, backdrop, releaseDate } = args

  setFollowed(store, type, tmdbId, true)

  // A show joins the lists once the server knows its next episode
  if (type === 'tv') return setStopped(store, tmdbId, false)

  const isWatched = store.getQuery(api.media.getMediaUserState, { type, tmdbId })?.isWatched
  const now = Date.now()
  const item = { tmdbId, name, poster, backdrop, releaseDate, followedAt: now, watchedAt: isWatched ? now : null }

  updateMovie(store, tmdbId, current => current, item)
}

export function optimisticUnfollow(
  store: OptimisticLocalStore,
  { type, tmdbId }: FunctionArgs<typeof api.library.unfollow>,
) {
  setFollowed(store, type, tmdbId, false)

  if (type === 'tv') updateShow(store, tmdbId, () => null)
  else updateMovie(store, tmdbId, () => null)
}

export function optimisticStopOrUnfollow(
  store: OptimisticLocalStore,
  { tmdbId }: FunctionArgs<typeof api.stopped.stopOrUnfollow>,
) {
  const state = store.getQuery(api.stopped.listShowTrackState, {})
  // Data saved by a previous version doesn't know which shows are started
  if (!state?.startedIds) return

  if (!state.startedIds.includes(tmdbId)) return optimisticUnfollow(store, { type: 'tv', tmdbId })

  setStopped(store, tmdbId, true)
  updateShow(store, tmdbId, item => ({ ...item, manuallyStopped: true }))
}

export function optimisticUnstop(
  store: OptimisticLocalStore,
  { tmdbId }: FunctionArgs<typeof api.stopped.setUnstopped>,
) {
  setStopped(store, tmdbId, false)
  updateShow(store, tmdbId, item => ({ ...item, manuallyStopped: false }))
}

function setMovieWatched(store: OptimisticLocalStore, tmdbId: number, isWatched: boolean) {
  const args = { type: 'movie' as const, tmdbId }
  const state = store.getQuery(api.media.getMediaUserState, args)
  if (state) store.setQuery(api.media.getMediaUserState, args, { ...state, isWatched })
}

export function optimisticWatchMovie(
  store: OptimisticLocalStore,
  { tmdbId, name, poster, backdrop, releaseDate }: FunctionArgs<typeof api.watch.markMovieWatched>,
) {
  const watchedAt = Date.now()

  setMovieWatched(store, tmdbId, true)
  setFollowed(store, 'movie', tmdbId, true)
  updateMovie(store, tmdbId, item => ({ ...item, watchedAt }), {
    tmdbId,
    name,
    poster,
    backdrop,
    releaseDate,
    followedAt: watchedAt,
  })
}

export function optimisticUnwatchMovie(
  store: OptimisticLocalStore,
  { tmdbId }: FunctionArgs<typeof api.watch.unmarkMovieWatched>,
) {
  setMovieWatched(store, tmdbId, false)
  updateMovie(store, tmdbId, item => ({ ...item, watchedAt: null }))
}

const isSameEpisode = (a: EpisodeId, b: EpisodeId) =>
  a.seasonNumber === b.seasonNumber && a.episodeNumber === b.episodeNumber

type WatchedEpisode = EpisodeId & { watchedAt: number }

// The lists don't carry the watched episodes. They are taken to be all the ones before the next
// one, which is only wrong for somebody who skips episodes, until the server answers.
function guessWatchedEpisodes(item: TvSectionItem): WatchedEpisode[] {
  const { seasonEpisodeCounts = [], seasonFirstEpisodeIndex = [], seasonNumber, episodeNumber } = item
  const watchedAt = item.lastWatchedAt ?? 0

  const episodes = seasonEpisodeCounts.flatMap((count, season) =>
    Array.from({ length: count }, (_, index) => ({
      seasonNumber: season,
      episodeNumber: index + (seasonFirstEpisodeIndex[season] || 0),
      watchedAt,
    })),
  )

  const nextIndex = episodes.findIndex(episode => isSameEpisode(episode, { seasonNumber, episodeNumber }))

  return nextIndex === -1 ? episodes : episodes.slice(0, nextIndex)
}

function updateWatchedEpisodes(
  store: OptimisticLocalStore,
  showTmdbId: number,
  change: <T extends WatchedEpisode>(watched: T[], create: (episode: WatchedEpisode) => T) => T[],
) {
  const rows = store.getQuery(api.watch.getWatchedEpisodesForShow, { showTmdbId })
  const newRows =
    rows &&
    change(
      rows,
      (episode): Doc<'episode'> => ({
        ...episode,
        _id: `optimistic-${episode.seasonNumber}-${episode.episodeNumber}` as Id<'episode'>,
        _creationTime: episode.watchedAt,
        userId: '',
        showTmdbId,
      }),
    )

  if (newRows) store.setQuery(api.watch.getWatchedEpisodesForShow, { showTmdbId }, newRows)

  const next = store.getQuery(api.watch.getNextEpisode, { tmdbId: showTmdbId })
  const item = findShow(store, showTmdbId)
  const layout = next ?? item
  if (!layout?.seasonEpisodeCounts || !layout.seasonFirstEpisodeIndex) return

  const watched = newRows ?? (item && change(guessWatchedEpisodes(item), episode => episode))
  if (!watched) return

  const computed = computeNextEpisode(watched, layout.seasonEpisodeCounts, layout.seasonFirstEpisodeIndex)

  if (next) store.setQuery(api.watch.getNextEpisode, { tmdbId: showTmdbId }, { ...next, ...computed })

  const state = store.getQuery(api.stopped.listShowTrackState, {})
  if (state?.startedIds) {
    const isFinished = isShowFinished({ ...computed, status: layout.status })

    store.setQuery(
      api.stopped.listShowTrackState,
      {},
      {
        ...state,
        startedIds: (computed.lastWatchedAt !== null ? withId : withoutId)(state.startedIds, showTmdbId),
        finishedIds: (isFinished ? withId : withoutId)(state.finishedIds, showTmdbId),
      },
    )
  }

  updateShow(store, showTmdbId, current => ({
    ...current,
    ...computed,
    id: `${showTmdbId}-${computed.seasonNumber}-${computed.episodeNumber}`,
  }))
}

export function optimisticWatchEpisodes(
  store: OptimisticLocalStore,
  { showTmdbId, episodes }: { showTmdbId: number; episodes: EpisodeId[] },
) {
  const watchedAt = Date.now()

  // Watching a show tracks it and resumes it
  setFollowed(store, 'tv', showTmdbId, true)
  optimisticUnstop(store, { tmdbId: showTmdbId })

  updateWatchedEpisodes(store, showTmdbId, (watched, create) => [
    ...watched,
    ...episodes
      .filter(episode => !watched.some(other => isSameEpisode(episode, other)))
      .map(({ seasonNumber, episodeNumber }) => create({ seasonNumber, episodeNumber, watchedAt })),
  ])
}

export function optimisticUnwatchEpisodes(
  store: OptimisticLocalStore,
  { showTmdbId, episodes }: { showTmdbId: number; episodes: EpisodeId[] },
) {
  updateWatchedEpisodes(store, showTmdbId, watched =>
    watched.filter(other => !episodes.some(episode => isSameEpisode(episode, other))),
  )
}

export const optimisticWatchEpisode = (
  store: OptimisticLocalStore,
  { showTmdbId, seasonNumber, episodeNumber }: EpisodeId & { showTmdbId: number },
) => optimisticWatchEpisodes(store, { showTmdbId, episodes: [{ seasonNumber, episodeNumber }] })

export const optimisticUnwatchEpisode = (
  store: OptimisticLocalStore,
  { showTmdbId, seasonNumber, episodeNumber }: EpisodeId & { showTmdbId: number },
) => optimisticUnwatchEpisodes(store, { showTmdbId, episodes: [{ seasonNumber, episodeNumber }] })
