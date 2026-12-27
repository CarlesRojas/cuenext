import { v } from 'convex/values'
import type { MovieSectionItem, TvSectionItem } from '../src/type/section'
import type { QueryCtx } from './_generated/server'
import { query } from './_generated/server'
import { groupMovieItems, groupTvItems } from './lib/sections'
import { loadUserMovies, loadUserShows } from './lib/userShows'
import { requireUser } from './requireUser'

// Plain helpers shared by the full-sections queries, the paginated ones and the widget
// endpoint, so none of them pays a nested runQuery (which bills as a second function call).
export async function buildTvSections(context: QueryCtx, userId: string) {
  const { follows, stoppedShowIds, nextEpisodeByShow } = await loadUserShows(context, userId)

  const items: TvSectionItem[] = []

  for (const follow of follows) {
    const nextEp = nextEpisodeByShow.get(follow.tmdbId)
    if (!nextEp) continue

    items.push({
      id: `${follow.tmdbId}-${nextEp.seasonNumber}-${nextEp.episodeNumber}`,
      showTmdbId: follow.tmdbId,
      lastWatchedAt: nextEp.lastWatchedAt,
      manuallyStopped: stoppedShowIds.has(follow.tmdbId),
      seasonNumber: nextEp.seasonNumber,
      episodeNumber: nextEp.episodeNumber,
      followedAt: follow.followedAt,
      watchedPercentage: nextEp.watchedPercentage,
      status: nextEp.status,
      name: follow.name,
      poster: follow.poster,
      backdrop: follow.backdrop,
      numberOfSeasons: nextEp.numberOfSeasons,
      seasonEpisodeCounts: nextEp.seasonEpisodeCounts,
      seasonFirstEpisodeIndex: nextEp.seasonFirstEpisodeIndex,
    })
  }

  return groupTvItems(items)
}

export async function buildMovieSections(context: QueryCtx, userId: string) {
  const { follows, watchedAtByMovie } = await loadUserMovies(context, userId)

  const items = follows.map(
    (follow): MovieSectionItem => ({
      tmdbId: follow.tmdbId,
      watchedAt: watchedAtByMovie.get(follow.tmdbId) || null,
      followedAt: follow.followedAt,
      name: follow.name,
      poster: follow.poster,
      backdrop: follow.backdrop,
      releaseDate: follow.releaseDate,
    }),
  )

  return groupMovieItems(items, Date.now())
}

export const getTvSections = query({
  args: {},
  handler: async context => {
    const userId = await requireUser(context)

    return await buildTvSections(context, userId)
  },
})

export const getMovieSections = query({
  args: {},
  handler: async context => {
    const userId = await requireUser(context)

    return await buildMovieSections(context, userId)
  },
})

export const getTvSectionPaginated = query({
  args: {
    section: v.union(
      v.literal('next'),
      v.literal('unstarted'),
      v.literal('stopped'),
      v.literal('finished'),
      v.literal('waiting'),
    ),
    paginationOpts: v.object({
      numItems: v.number(),
      cursor: v.union(v.string(), v.null()),
      id: v.number(),
    }),
  },
  handler: async (context, { section, paginationOpts }) => {
    const userId = await requireUser(context)

    const sections = await buildTvSections(context, userId)

    let sectionItems: TvSectionItem[]
    switch (section) {
      case 'next':
        sectionItems = sections.watchNext
        break
      case 'unstarted':
        sectionItems = sections.haventStarted
        break
      case 'stopped':
        sectionItems = sections.stoppedWatching
        break
      case 'finished':
        sectionItems = sections.finished
        break
      case 'waiting':
        sectionItems = sections.waitingForEpisodes
        break
      default:
        sectionItems = []
    }

    // Convert to paginated format for convex
    const startIndex = paginationOpts.cursor ? parseInt(paginationOpts.cursor) : 0
    const endIndex = startIndex + paginationOpts.numItems
    const results = sectionItems.slice(startIndex, endIndex)

    return {
      page: results,
      isDone: endIndex >= sectionItems.length,
      continueCursor: endIndex >= sectionItems.length ? sectionItems.length.toString() : endIndex.toString(),
    }
  },
})

export const getMovieSectionPaginated = query({
  args: {
    section: v.union(v.literal('next'), v.literal('waiting'), v.literal('finished')),
    paginationOpts: v.object({
      numItems: v.number(),
      cursor: v.union(v.string(), v.null()),
      id: v.number(),
    }),
  },
  handler: async (context, { section, paginationOpts }) => {
    const userId = await requireUser(context)

    const sections = await buildMovieSections(context, userId)

    let sectionItems: MovieSectionItem[]
    switch (section) {
      case 'next':
        sectionItems = sections.watchNext
        break
      case 'waiting':
        sectionItems = sections.unreleased
        break
      case 'finished':
        sectionItems = sections.finished
        break
      default:
        sectionItems = []
    }

    // Convert to paginated format for convex
    const startIndex = paginationOpts.cursor ? parseInt(paginationOpts.cursor) : 0
    const endIndex = startIndex + paginationOpts.numItems
    const results = sectionItems.slice(startIndex, endIndex)

    return {
      page: results,
      isDone: endIndex >= sectionItems.length,
      continueCursor: endIndex >= sectionItems.length ? sectionItems.length.toString() : endIndex.toString(),
    }
  },
})
