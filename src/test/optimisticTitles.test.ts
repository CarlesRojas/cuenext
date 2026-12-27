import * as optimistic from '#/lib/optimisticTitles'
import type { OptimisticLocalStore } from 'convex/browser'
import { convexTest } from 'convex-test'
import type { FunctionReference } from 'convex/server'
import { getFunctionName } from 'convex/server'
import { beforeEach, expect, test } from 'vitest'
import { api } from '../../convex/_generated/api'
import { computeNextEpisode } from '../../convex/lib/nextEpisodeCompute'
import schema from '../../convex/schema'

// Each optimistic update is compared with what the real Convex functions answer after the action,
// so what is painted at once is what stays.

const USER = 'user_1'
const NOW = Date.now()
const modules = import.meta.glob('../../convex/**/!(*.d).{js,ts}')

const NEW_SHOW = 1
const HALF_SHOW = 2
const LAST_EPISODE_SHOW = 3
const STOPPED_SHOW = 4
const UNTRACKED_SHOW = 5
const MOVIE = 10
const WATCHED_MOVIE = 11
const UNRELEASED_MOVIE = 12
const UNTRACKED_MOVIE = 13

let backend: ReturnType<typeof createBackend>
const createBackend = () => convexTest(schema, modules).withIdentity({ subject: USER })

const LAYOUT = { seasonEpisodeCounts: [2, 3], seasonFirstEpisodeIndex: [0, 2] }
const EPISODES = [
  [0, 0],
  [0, 1],
  [1, 2],
  [1, 3],
  [1, 4],
].map(([seasonNumber, episodeNumber]) => ({ seasonNumber, episodeNumber }))

beforeEach(async () => {
  backend = createBackend()

  await backend.run(async context => {
    const common = { userId: USER, name: 'Title', poster: null, backdrop: null }

    const addShow = async (tmdbId: number, watchedCount: number, status: string, isTracked = true) => {
      const watched = EPISODES.slice(0, watchedCount).map((episode, index) => ({
        ...episode,
        watchedAt: NOW - 100 + index,
      }))

      for (const episode of watched)
        await context.db.insert('episode', { userId: USER, showTmdbId: tmdbId, ...episode })
      if (isTracked)
        await context.db.insert('follow', { ...common, type: 'tv', tmdbId, followedAt: NOW - tmdbId, releaseDate: 0 })

      await context.db.insert('nextEpisode', {
        userId: USER,
        showTmdbId: tmdbId,
        numberOfSeasons: 2,
        seasonDataUpdatedAt: NOW,
        status,
        ...LAYOUT,
        ...computeNextEpisode(watched, LAYOUT.seasonEpisodeCounts, LAYOUT.seasonFirstEpisodeIndex),
      })
    }

    await addShow(NEW_SHOW, 0, 'returning series')
    await addShow(HALF_SHOW, 2, 'returning series')
    await addShow(LAST_EPISODE_SHOW, 4, 'ended')
    await addShow(STOPPED_SHOW, 1, 'returning series')
    await addShow(UNTRACKED_SHOW, 0, 'returning series', false)
    await context.db.insert('stopped', { userId: USER, tmdbId: STOPPED_SHOW, stoppedAt: NOW - 50 })

    for (const tmdbId of [MOVIE, WATCHED_MOVIE, UNRELEASED_MOVIE])
      await context.db.insert('follow', {
        ...common,
        type: 'movie',
        tmdbId,
        followedAt: NOW - tmdbId,
        releaseDate: tmdbId === UNRELEASED_MOVIE ? NOW + 1e9 : 5,
      })

    await context.db.insert('movie', { userId: USER, tmdbId: WATCHED_MOVIE, watchedAt: NOW - 100 })
  })
})

type AnyQuery = FunctionReference<'query'>
type Results = Map<string, { query: AnyQuery; args: any; value: any }>

const keyOf = (query: AnyQuery, args: object = {}) => `${getFunctionName(query)} ${JSON.stringify(args)}`

const listQueries: [AnyQuery, object][] = [
  [api.watchlist.getTvSections, {}],
  [api.watchlist.getMovieSections, {}],
  [api.library.listFollowedIds, { type: 'tv' }],
  [api.library.listFollowedIds, { type: 'movie' }],
  [api.stopped.listShowTrackState, {}],
  ...(['next', 'unstarted', 'stopped', 'finished', 'waiting'] as const).map((section): [AnyQuery, object] => [
    api.watchlist.getTvSectionPaginated,
    { section, paginationOpts: { numItems: 10, cursor: null, id: 1 } },
  ]),
]

const showQueries = (tmdbId: number): [AnyQuery, object][] => [
  [api.watch.getWatchedEpisodesForShow, { showTmdbId: tmdbId }],
  [api.watch.getNextEpisode, { tmdbId }],
]

const movieQueries = (tmdbId: number): [AnyQuery, object][] => [
  [api.media.getMediaUserState, { type: 'movie', tmdbId }],
]

async function readQueries(queries: [AnyQuery, object][]) {
  const results: Results = new Map()
  for (const [query, args] of queries)
    results.set(keyOf(query, args), { query, args, value: await backend.query(query, args) })

  return results
}

const createStore = (results: Results) =>
  ({
    getQuery: (query: AnyQuery, args: object) => results.get(keyOf(query, args))?.value,
    getAllQueries: (query: AnyQuery) =>
      [...results.values()].filter(result => getFunctionName(result.query) === getFunctionName(query)),
    setQuery: (query: AnyQuery, args: object, value: unknown) => {
      expect(results.has(keyOf(query, args))).toBe(true)
      results.set(keyOf(query, args), { query, args, value })
    },
  }) as unknown as OptimisticLocalStore

// The ids and the exact moment of the action are the server's. Ids lists have no order, and a
// paginated list only gets the title that arrives with the server's answer.
function comparable(results: Results, without: number) {
  const entries = [...results.values()].map(({ query, args, value }) => {
    const text = JSON.stringify(value, (key, field) => {
      if (['_id', '_creationTime', 'userId', 'isDone', 'continueCursor'].includes(key)) return undefined
      if (typeof field === 'number' && field >= NOW && field < NOW + 1e8) return 'now'
      if (key === 'page') return field.filter((item: any) => item.showTmdbId !== without)
      if (Array.isArray(field) && field.every(item => typeof item === 'number') && !key.startsWith('season'))
        return [...field].sort()
      return field
    })

    return [keyOf(query, args), JSON.parse(text)]
  })

  return Object.fromEntries(entries)
}

const title = { name: 'Title', poster: null, backdrop: null }
const show = { showName: 'Title', showPoster: null, showBackdrop: null, releaseDate: 0 }

const watch = (showTmdbId: number, episode: number) => ({ showTmdbId, ...EPISODES[episode], ...show })

const CASES: Record<
  string,
  [
    tmdbId: number,
    mutation: FunctionReference<'mutation'>,
    update: (store: OptimisticLocalStore, args: any) => void,
    args: object,
  ]
> = {
  'watch the first episode': [
    NEW_SHOW,
    api.watch.markEpisodeWatched,
    optimistic.optimisticWatchEpisode,
    watch(NEW_SHOW, 0),
  ],
  'watch the next episode': [
    HALF_SHOW,
    api.watch.markEpisodeWatched,
    optimistic.optimisticWatchEpisode,
    watch(HALF_SHOW, 2),
  ],
  'watch the last episode': [
    LAST_EPISODE_SHOW,
    api.watch.markEpisodeWatched,
    optimistic.optimisticWatchEpisode,
    watch(LAST_EPISODE_SHOW, 4),
  ],
  'watch an episode of a stopped show': [
    STOPPED_SHOW,
    api.watch.markEpisodeWatched,
    optimistic.optimisticWatchEpisode,
    watch(STOPPED_SHOW, 1),
  ],
  'watch every episode': [
    NEW_SHOW,
    api.watch.markMultipleEpisodesAsWatched,
    optimistic.optimisticWatchEpisodes,
    { showTmdbId: NEW_SHOW, episodes: EPISODES, ...show },
  ],
  'unwatch an episode': [
    HALF_SHOW,
    api.watch.unmarkEpisodeWatched,
    optimistic.optimisticUnwatchEpisode,
    { showTmdbId: HALF_SHOW, ...EPISODES[1] },
  ],
  'unwatch every episode': [
    LAST_EPISODE_SHOW,
    api.watch.unmarkMultipleEpisodesAsWatched,
    optimistic.optimisticUnwatchEpisodes,
    { showTmdbId: LAST_EPISODE_SHOW, episodes: EPISODES },
  ],
  'stop a started show': [
    HALF_SHOW,
    api.stopped.stopOrUnfollow,
    optimistic.optimisticStopOrUnfollow,
    { tmdbId: HALF_SHOW },
  ],
  'stop a show without episodes': [
    NEW_SHOW,
    api.stopped.stopOrUnfollow,
    optimistic.optimisticStopOrUnfollow,
    { tmdbId: NEW_SHOW },
  ],
  'resume a show': [STOPPED_SHOW, api.stopped.setUnstopped, optimistic.optimisticUnstop, { tmdbId: STOPPED_SHOW }],
  'watch a movie': [
    MOVIE,
    api.watch.markMovieWatched,
    optimistic.optimisticWatchMovie,
    { tmdbId: MOVIE, ...title, releaseDate: 5 },
  ],
  'watch an untracked movie': [
    UNTRACKED_MOVIE,
    api.watch.markMovieWatched,
    optimistic.optimisticWatchMovie,
    { tmdbId: UNTRACKED_MOVIE, ...title, releaseDate: 5 },
  ],
  'unwatch a movie': [
    WATCHED_MOVIE,
    api.watch.unmarkMovieWatched,
    optimistic.optimisticUnwatchMovie,
    { tmdbId: WATCHED_MOVIE },
  ],
  'track a movie': [
    UNTRACKED_MOVIE,
    api.library.follow,
    optimistic.optimisticFollow,
    { type: 'movie', tmdbId: UNTRACKED_MOVIE, ...title, releaseDate: 5 },
  ],
  'untrack a movie': [MOVIE, api.library.unfollow, optimistic.optimisticUnfollow, { type: 'movie', tmdbId: MOVIE }],
}

for (const [name, [tmdbId, mutation, update, args]] of Object.entries(CASES)) {
  // On the title's own page its queries are loaded too. Anywhere else, only the lists.
  for (const [place, queries] of [
    ['the lists', listQueries],
    ['its page', [...listQueries, ...(tmdbId < 10 ? showQueries : movieQueries)(tmdbId)]],
  ] as const) {
    // The lists don't know when the previous episode was watched. Only the page can unwatch one.
    if (name === 'unwatch an episode' && place === 'the lists') continue

    test(`${name} from ${place}`, async () => {
      const results = await readQueries([...queries])

      update(createStore(results), args)
      const painted = comparable(results, tmdbId)

      // Convex runs it again every time it hears from the server
      update(createStore(results), args)
      expect(comparable(results, tmdbId)).toEqual(painted)

      await backend.mutation(mutation, args as never)
      expect(painted).toEqual(comparable(await readQueries([...queries]), tmdbId))
    })
  }
}

test('nothing breaks when no query is loaded', () => {
  for (const [, , update, args] of Object.values(CASES)) update(createStore(new Map()), args)
})

test('tracking a show only waits for the server to put it on the lists', async () => {
  const results = await readQueries(listQueries)
  const args = { type: 'tv' as const, tmdbId: UNTRACKED_SHOW, ...title, releaseDate: 0 }

  optimistic.optimisticFollow(createStore(results), args)

  expect(results.get(keyOf(api.library.listFollowedIds, { type: 'tv' }))?.value).toContain(UNTRACKED_SHOW)
})
