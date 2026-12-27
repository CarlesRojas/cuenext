import type { MovieSectionItem, TvSectionItem } from '../../src/type/section'
import { isShowFinished } from './nextEpisodeCompute'

// Which list of the watchlist each title belongs to, and in what order. The queries and the
// optimistic updates of the client share it, so a title lands at once where the server will put it.

export interface TvSections {
  watchNext: TvSectionItem[]
  haventStarted: TvSectionItem[]
  stoppedWatching: TvSectionItem[]
  finished: TvSectionItem[]
  waitingForEpisodes: TvSectionItem[]
}

export interface MovieSections {
  watchNext: MovieSectionItem[]
  unreleased: MovieSectionItem[]
  finished: MovieSectionItem[]
}

export function getTvSection(item: TvSectionItem): keyof TvSections {
  if (isShowFinished(item)) return 'finished'
  if (item.manuallyStopped) return 'stoppedWatching'
  if (item.seasonNumber === -1 && item.episodeNumber === -1) return 'waitingForEpisodes'
  if (item.seasonNumber === 0 && item.episodeNumber === 0) return 'haventStarted'

  return 'watchNext'
}

export function groupTvItems(items: TvSectionItem[]) {
  const sections: TvSections = {
    watchNext: [],
    haventStarted: [],
    stoppedWatching: [],
    finished: [],
    waitingForEpisodes: [],
  }

  for (const item of items) sections[getTvSection(item)].push(item)

  sections.watchNext.sort((a, b) => (b.followedAt || 0) - (a.followedAt || 0))
  sections.haventStarted.sort((a, b) => (b.followedAt || 0) - (a.followedAt || 0))
  sections.stoppedWatching.sort((a, b) => (b.followedAt || 0) - (a.followedAt || 0))
  sections.finished.sort((a, b) => (b.lastWatchedAt || 0) - (a.lastWatchedAt || 0))
  sections.waitingForEpisodes.sort((a, b) => (b.lastWatchedAt || 0) - (a.lastWatchedAt || 0))

  return sections
}

export function getMovieSection(item: MovieSectionItem, now: number): keyof MovieSections {
  if (item.watchedAt) return 'finished'

  return item.releaseDate > now ? 'unreleased' : 'watchNext'
}

export function groupMovieItems(items: MovieSectionItem[], now: number) {
  const sections: MovieSections = { watchNext: [], unreleased: [], finished: [] }

  for (const item of items) sections[getMovieSection(item, now)].push(item)

  sections.watchNext.sort((a, b) => (b.followedAt || 0) - (a.followedAt || 0))
  sections.unreleased.sort((a, b) => (b.followedAt || 0) - (a.followedAt || 0))
  sections.finished.sort((a, b) => (b.watchedAt || 0) - (a.watchedAt || 0))

  return sections
}
