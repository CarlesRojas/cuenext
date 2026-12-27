import { v } from 'convex/values'
import type { TmdbEpisode } from '../src/type/tmdb'
import { tmdbTvSchema } from '../src/type/tmdb'
import { internal } from './_generated/api'
import type { ActionCtx, MutationCtx } from './_generated/server'
import { action, internalMutation, internalQuery } from './_generated/server'
import { computeNextEpisode } from './lib/nextEpisodeCompute'
import { requireUser } from './requireUser'
import { fetchSeasons } from './tmdb'
import { fetchTmdbCachedMany } from './tmdbCache'

// Explicit so the action's return type doesn't circularly depend on the generated api types.
export interface NextEpisodeData {
  showTmdbId: number
  seasonEpisodeCounts: number[]
  seasonFirstEpisodeIndex: number[]
  seasonDataUpdatedAt: number | null
  numberOfSeasons: number
  status: string
  lastWatchedAt: number | null
  seasonNumber: number
  episodeNumber: number
  watchedPercentage: number
}

const airedEpisodes = (episode: TmdbEpisode) => {
  if (!episode.air_date) return false
  const airDate = new Date(episode.air_date)
  const today = new Date()

  return airDate <= today
}

const seasonLayout = {
  showTmdbId: v.number(),
  seasonEpisodeCounts: v.array(v.number()),
  seasonFirstEpisodeIndex: v.array(v.number()),
  seasonDataUpdatedAt: v.union(v.number(), v.null()),
  numberOfSeasons: v.number(),
  status: v.string(),
}

async function applyLayout(
  context: MutationCtx,
  userId: string,
  layout: Omit<NextEpisodeData, 'lastWatchedAt' | 'seasonNumber' | 'episodeNumber' | 'watchedPercentage'>,
): Promise<NextEpisodeData> {
  const { showTmdbId, seasonEpisodeCounts, seasonFirstEpisodeIndex } = layout

  const watchedEpisodes = await context.db
    .query('episode')
    .withIndex('by_user_show', q => q.eq('userId', userId).eq('showTmdbId', showTmdbId))
    .collect()

  const updateData = {
    ...layout,
    ...computeNextEpisode(watchedEpisodes, seasonEpisodeCounts, seasonFirstEpisodeIndex),
  }

  const existing = await context.db
    .query('nextEpisode')
    .withIndex('by_user_show', q => q.eq('userId', userId).eq('showTmdbId', showTmdbId))
    .first()

  if (existing) await context.db.patch(existing._id, updateData)
  else await context.db.insert('nextEpisode', { userId, ...updateData })

  return updateData
}

// Reads the watched episodes and writes the recomputed row in one transaction, so the
// action above it only pays one internal call instead of a read query plus a write
// mutation. Takes the userId explicitly (instead of requireUser) so callers that resolve
// their user differently can share it with the Clerk-authenticated action.
export const applyNextEpisode = internalMutation({
  args: { userId: v.string(), ...seasonLayout },
  handler: async (context, { userId, ...layout }): Promise<NextEpisodeData> =>
    await applyLayout(context, userId, layout),
})

// Many shows in one transaction, so the watchlist updates once instead of once per show.
export const applyNextEpisodes = internalMutation({
  args: { userId: v.string(), layouts: v.array(v.object(seasonLayout)) },
  handler: async (context, { userId, layouts }) => {
    for (const layout of layouts) await applyLayout(context, userId, layout)
  },
})

// The row read the shared updater needs, keyed by an explicit userId. getNextEpisode
// stays as the auth-scoped public query for clients.
export const getNextEpisodeRow = internalQuery({
  args: { userId: v.string(), tmdbId: v.number() },
  handler: async (context, args) => {
    return await context.db
      .query('nextEpisode')
      .withIndex('by_user_show', q => q.eq('userId', args.userId).eq('showTmdbId', args.tmdbId))
      .unique()
  },
})

// How many aired episodes each season of these shows has. Shows TMDB fails to return are
// left out.
async function fetchSeasonLayouts(context: ActionCtx, tmdbIds: number[]) {
  const shows = await fetchTmdbCachedMany(
    context,
    tmdbTvSchema,
    tmdbIds.map(tmdbId => `/tv/${tmdbId}`),
  )

  const seasonsByShow = shows.map(show => show?.data.seasons?.filter(season => season.season_number > 0) ?? [])
  const details = await fetchSeasons(
    context,
    seasonsByShow.flatMap((seasons, index) =>
      seasons.map(season => ({ tmdbId: tmdbIds[index], seasonNumber: season.season_number })),
    ),
  )

  const seasonDataUpdatedAt = Date.now()
  let offset = 0

  return shows.flatMap((show, index) => {
    const numberOfSeasons = seasonsByShow[index].length
    const seasons = details.slice(offset, offset + numberOfSeasons)
    offset += numberOfSeasons

    if (!show || seasons.includes(null)) return []

    return [
      {
        showTmdbId: tmdbIds[index],
        seasonEpisodeCounts: seasons.map(season => season?.episodes?.filter(airedEpisodes).length ?? 0),
        seasonFirstEpisodeIndex: seasons.map(season =>
          season?.episodes && season.episodes.length > 0 ? season.episodes[0].episode_number - 1 : 0,
        ),
        seasonDataUpdatedAt,
        numberOfSeasons,
        status: show.data.status?.toLowerCase() || 'ongoing',
      },
    ]
  })
}

// The action's body with the user resolved by the caller, so it stays shareable with
// paths that don't carry a Clerk identity.
export async function updateNextEpisodeForUser(
  context: ActionCtx,
  userId: string,
  args: { tmdbId: number; forceFetch?: boolean },
): Promise<NextEpisodeData> {
  const now = Date.now()
  const oneWeekAgo = now - 7 * 24 * 60 * 60 * 1000

  const existingNextEpisode = await context.runQuery(internal.nextEpisode.getNextEpisodeRow, {
    userId,
    tmdbId: args.tmdbId,
  })

  if (
    existingNextEpisode?.seasonDataUpdatedAt &&
    existingNextEpisode.seasonDataUpdatedAt >= oneWeekAgo &&
    !args.forceFetch
  ) {
    const { showTmdbId, seasonEpisodeCounts, seasonFirstEpisodeIndex, seasonDataUpdatedAt, numberOfSeasons, status } =
      existingNextEpisode

    return await context.runMutation(internal.nextEpisode.applyNextEpisode, {
      userId,
      showTmdbId,
      seasonEpisodeCounts,
      seasonFirstEpisodeIndex,
      seasonDataUpdatedAt,
      numberOfSeasons,
      status,
    })
  }

  const layouts = await fetchSeasonLayouts(context, [args.tmdbId])
  if (layouts.length === 0) throw new Error(`Failed to fetch the seasons of show ${args.tmdbId}`)

  return await context.runMutation(internal.nextEpisode.applyNextEpisode, { userId, ...layouts[0] })
}

export const updateNextEpisode = action({
  args: { tmdbId: v.number(), forceFetch: v.optional(v.boolean()) },
  handler: async (context, args): Promise<NextEpisodeData> => {
    const userId = await requireUser(context)

    return await updateNextEpisodeForUser(context, userId, args)
  },
})

const SHOWS_PER_TRANSACTION = 25

// Looks for newly aired episodes of many shows in a single call. The client used to call
// updateNextEpisode once per show, and every one of those writes sent the whole watchlist
// again to every open screen.
export const refreshNextEpisodes = action({
  args: { tmdbIds: v.array(v.number()) },
  handler: async (context, { tmdbIds }): Promise<void> => {
    const userId = await requireUser(context)

    for (let i = 0; i < tmdbIds.length; i += SHOWS_PER_TRANSACTION) {
      const layouts = await fetchSeasonLayouts(context, tmdbIds.slice(i, i + SHOWS_PER_TRANSACTION))
      await context.runMutation(internal.nextEpisode.applyNextEpisodes, { userId, layouts })
    }
  },
})
