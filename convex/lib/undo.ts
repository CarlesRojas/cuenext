import type { Infer } from 'convex/values'
import { v } from 'convex/values'
import type { MutationCtx } from '../_generated/server'
import schema from '../schema'
import { recomputeNextEpisodeInDb } from './nextEpisodeCompute'
import { applyStatsDelta, getEpisodeRuntime, getMovieRuntime } from './statsDelta'

// Undo puts back the rows an action changed instead of running the opposite action, which
// would lose dates, copied metadata and episodes that were already watched. Every undoable
// mutation runs through recordUndo and returns the resulting snapshot; the client hands it
// back to undo.undoAction.

const nullableNumber = v.union(v.number(), v.null())

// Rows are identified by their date: the action's own write is the only one that can have
// left that exact date, so a different one means the row changed again since.
const dateChange = v.object({ before: nullableNumber, after: nullableNumber })

const followRow = schema.tables.follow.validator.omit('userId', 'type', 'tmdbId')

export const undoSnapshot = v.object({
  type: v.union(v.literal('movie'), v.literal('tv')),
  tmdbId: v.number(),
  follow: v.optional(v.object({ before: v.union(followRow, v.null()), after: nullableNumber })),
  stopped: v.optional(dateChange),
  movie: v.optional(dateChange),
  episodes: v.array(
    v.object({ seasonNumber: v.number(), episodeNumber: v.number(), before: nullableNumber, after: nullableNumber }),
  ),
})

export type UndoSnapshot = Infer<typeof undoSnapshot>

type Title = Pick<UndoSnapshot, 'type' | 'tmdbId'>
type EpisodeId = { seasonNumber: number; episodeNumber: number }

const episodeKey = (episode: EpisodeId) => `${episode.seasonNumber}-${episode.episodeNumber}`

async function readTitle(context: MutationCtx, userId: string, { type, tmdbId }: Title, episodes: EpisodeId[]) {
  const follow = await context.db
    .query('follow')
    .withIndex('by_user_type_tmdbId', q => q.eq('userId', userId).eq('type', type).eq('tmdbId', tmdbId))
    .unique()

  if (type === 'movie') {
    const movie = await context.db
      .query('movie')
      .withIndex('by_user_tmdbId', q => q.eq('userId', userId).eq('tmdbId', tmdbId))
      .unique()

    return { follow, stopped: null, movie, episodes: new Map() }
  }

  const stopped = await context.db
    .query('stopped')
    .withIndex('by_user_tmdbId', q => q.eq('userId', userId).eq('tmdbId', tmdbId))
    .unique()

  // One range per season instead of one lookup per episode, so long shows stay well within
  // the query limit of a mutation.
  const isSingle = episodes.length === 1
  const seasons = [...new Set(episodes.map(episode => episode.seasonNumber))]
  const seasonRows = await Promise.all(
    seasons.map(season =>
      context.db
        .query('episode')
        .withIndex('by_user_show_season_episode', q => {
          const inSeason = q.eq('userId', userId).eq('showTmdbId', tmdbId).eq('seasonNumber', season)
          return isSingle ? inSeason.eq('episodeNumber', episodes[0].episodeNumber) : inSeason
        })
        .collect(),
    ),
  )

  return { follow, stopped, movie: null, episodes: new Map(seasonRows.flat().map(row => [episodeKey(row), row])) }
}

// Runs an action on a title and returns, next to its result, what is needed to undo it.
// `episodes` lists the episodes the action may touch. The snapshot is null when the action
// changed nothing.
export async function recordUndo<T extends object>(
  context: MutationCtx,
  userId: string,
  { type, tmdbId, episodes = [] }: Title & { episodes?: EpisodeId[] },
  action: () => Promise<T>,
): Promise<T & { undo: UndoSnapshot | null }> {
  const title = { type, tmdbId }

  const before = await readTitle(context, userId, title, episodes)
  const result = await action()
  const after = await readTitle(context, userId, title, episodes)

  const snapshot: UndoSnapshot = { ...title, episodes: [] }

  if (before.follow?._id !== after.follow?._id) {
    const { _id, _creationTime, userId: _userId, type: _type, tmdbId: _tmdbId, ...row } = before.follow ?? {}
    snapshot.follow = {
      before: before.follow && (row as Infer<typeof followRow>),
      after: after.follow?.followedAt ?? null,
    }
  }

  if (before.stopped?._id !== after.stopped?._id)
    snapshot.stopped = { before: before.stopped?.stoppedAt ?? null, after: after.stopped?.stoppedAt ?? null }

  if (before.movie?._id !== after.movie?._id)
    snapshot.movie = { before: before.movie?.watchedAt ?? null, after: after.movie?.watchedAt ?? null }

  for (const [key, { seasonNumber, episodeNumber }] of new Map(episodes.map(ep => [episodeKey(ep), ep]))) {
    const rowBefore = before.episodes.get(key)
    const rowAfter = after.episodes.get(key)

    if (rowBefore?._id !== rowAfter?._id)
      snapshot.episodes.push({
        seasonNumber,
        episodeNumber,
        before: rowBefore?.watchedAt ?? null,
        after: rowAfter?.watchedAt ?? null,
      })
  }

  const hasChanges = snapshot.follow || snapshot.stopped || snapshot.movie || snapshot.episodes.length > 0

  return { ...result, undo: hasChanges ? snapshot : null }
}

// All or nothing: when any of the rows changed again after the action (another device, or a
// later action on the same title) nothing is written and the caller has to tell the user.
export async function restoreUndo(context: MutationCtx, userId: string, snapshot: UndoSnapshot) {
  const { type, tmdbId, follow, stopped, movie, episodes } = snapshot
  const current = await readTitle(context, userId, snapshot, episodes)

  const episodeChanges = episodes.map(change => ({ ...change, row: current.episodes.get(episodeKey(change)) }))

  const canRestore = (date: number | undefined, before: number | null | undefined, after: number | null) =>
    (date ?? null) === after || (date ?? null) === (before ?? null)

  if (
    (follow && !canRestore(current.follow?.followedAt, follow.before?.followedAt, follow.after)) ||
    (stopped && !canRestore(current.stopped?.stoppedAt, stopped.before, stopped.after)) ||
    (movie && !canRestore(current.movie?.watchedAt, movie.before, movie.after)) ||
    episodeChanges.some(({ row, before, after }) => !canRestore(row?.watchedAt, before, after))
  )
    return { status: 'conflict' as const }

  if (follow) {
    if (current.follow) await context.db.delete(current.follow._id)
    if (follow.before) await context.db.insert('follow', { userId, type, tmdbId, ...follow.before })
  }

  if (stopped) {
    if (current.stopped) await context.db.delete(current.stopped._id)
    if (stopped.before !== null) await context.db.insert('stopped', { userId, tmdbId, stoppedAt: stopped.before })
  }

  if (movie) {
    if (current.movie) await context.db.delete(current.movie._id)
    if (movie.before !== null) await context.db.insert('movie', { userId, tmdbId, watchedAt: movie.before })

    const count = Number(movie.before !== null) - Number(!!current.movie)
    const runtime = await getMovieRuntime(context, tmdbId)
    if (count !== 0)
      await applyStatsDelta(context, userId, { moviesWatchedCount: count, movieTimeMinutes: count * runtime })
  }

  let episodeCount = 0
  let episodeMinutes = 0

  for (const { seasonNumber, episodeNumber, before, row } of episodeChanges) {
    if (row) await context.db.delete(row._id)
    if (before !== null)
      await context.db.insert('episode', { userId, showTmdbId: tmdbId, seasonNumber, episodeNumber, watchedAt: before })

    const count = Number(before !== null) - Number(!!row)
    if (count === 0) continue

    episodeCount += count
    episodeMinutes += count * (await getEpisodeRuntime(context, tmdbId, seasonNumber, episodeNumber))
  }

  if (episodeCount !== 0)
    await applyStatsDelta(context, userId, { episodesWatchedCount: episodeCount, showTimeMinutes: episodeMinutes })

  // The season layout is accepted even when stale: it is the one the row had before the
  // action, and undoing must not depend on TMDB answering.
  const recomputed = type === 'movie' || (await recomputeNextEpisodeInDb(context, userId, tmdbId, { allowStale: true }))

  // A tracked show without a row stays out of every list until the client builds it.
  const isFollowed = follow ? !!follow.before : !!current.follow

  return { status: 'undone' as const, needsNextEpisode: !recomputed && isFollowed }
}
