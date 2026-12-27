// @vitest-environment jsdom
import { Toaster } from '#/component/ui/sonner'
import { useFollowEpisode } from '#/hooks/useFollowEpisode'
import { useFollowMovie } from '#/hooks/useFollowMovie'
import { ToastProvider } from '#/hooks/useUndoToast'
import { useWatchEpisode } from '#/hooks/useWatchEpisode'
import { useWatchEpisodes } from '#/hooks/useWatchEpisodes'
import { useWatchMovie } from '#/hooks/useWatchMovie'
import type { TmdbMovieMinimal, TmdbTvMinimal } from '#/type/tmdb'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { convexTest } from 'convex-test'
import type { FunctionReference } from 'convex/server'
import { getFunctionName, makeFunctionReference } from 'convex/server'
import type { ReactNode } from 'react'
import { toast } from 'sonner'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { computeNextEpisode } from '../../convex/lib/nextEpisodeCompute'
import schema from '../../convex/schema'

// The real hooks, provider and toaster run against the real Convex functions on an in-memory
// database. Only the transport is replaced, so a call can be delayed or made to fail.

const USER = 'user_1'
const SHOW = 100
const MOVIE = 200
const DAY = 24 * 60 * 60 * 1000
const OLD = Date.now() - 100 * DAY

const modules = import.meta.glob('../../convex/**/!(*.d).{js,ts}')

type Transport = (name: string, run: () => Promise<unknown>) => Promise<unknown>

let backend: ReturnType<typeof createBackend>
let queryClient: QueryClient
let transport: Transport

const createBackend = () => convexTest(schema, modules).withIdentity({ subject: USER })

vi.mock('convex/react', () => {
  const call =
    (invoke: (reference: never, args: never) => Promise<unknown>) =>
    (reference: FunctionReference<'mutation' | 'action'>) =>
    async (args: unknown) => {
      const result = await transport(getFunctionName(reference), () => invoke(reference as never, args as never))
      await queryClient.invalidateQueries()
      return result
    }
  const mutation = call((reference, args) => backend.mutation(reference, args))

  return {
    // The optimistic updates have their own test
    useMutation: (reference: FunctionReference<'mutation'>) =>
      Object.assign(mutation(reference), { withOptimisticUpdate: () => mutation(reference) }),
    useAction: call((reference, args) => backend.action(reference, args)),
  }
})

vi.mock('@clerk/tanstack-react-start', () => ({ useClerk: () => ({}), useAuth: () => ({ isSignedIn: true }) }))

beforeEach(() => {
  backend = createBackend()
  transport = async (name, run) => (name === 'nextEpisode:updateNextEpisode' ? null : await run())
  queryClient = new QueryClient({
    defaultOptions: {
      queries: {
        retry: false,
        queryFn: ({ queryKey }) =>
          backend.query(makeFunctionReference<'query'>(queryKey[1] as string), queryKey[2] as Record<string, unknown>),
      },
    },
  })
})

afterEach(async () => {
  await act(async () => {
    toast.dismiss()
    await new Promise(resolve => setTimeout(resolve, 300))
  })
  cleanup()
})

const show = { id: SHOW, name: 'Show', poster_path: '/new.jpg', backdrop_path: null } as unknown as TmdbTvMinimal
const movie = {
  id: MOVIE,
  title: 'Movie',
  poster_path: '/new.jpg',
  backdrop_path: null,
  release_date: '2020-01-01',
} as unknown as TmdbMovieMinimal

const seed = async (rows: {
  follow?: ('tv' | 'movie')[]
  stopped?: boolean
  movie?: boolean
  episodes?: [season: number, episode: number][]
  showId?: number
}) => {
  const showId = rows.showId ?? SHOW

  await backend.run(async context => {
    for (const type of rows.follow ?? [])
      await context.db.insert('follow', {
        userId: USER,
        type,
        tmdbId: type === 'tv' ? showId : MOVIE,
        name: 'Original name',
        poster: '/original.jpg',
        backdrop: null,
        releaseDate: 5,
        followedAt: OLD,
      })

    if (rows.stopped) await context.db.insert('stopped', { userId: USER, tmdbId: showId, stoppedAt: OLD + 5 })
    if (rows.movie) await context.db.insert('movie', { userId: USER, tmdbId: MOVIE, watchedAt: OLD + 6 })

    const episodes = rows.episodes ?? []
    for (const [seasonNumber, episodeNumber] of episodes)
      await context.db.insert('episode', {
        userId: USER,
        showTmdbId: showId,
        seasonNumber,
        episodeNumber,
        watchedAt: OLD + 10 + episodeNumber,
      })

    for (let episodeNumber = 0; episodeNumber < 5; episodeNumber++)
      await context.db.insert('episodeInfo', {
        showTmdbId: showId,
        seasonNumber: 0,
        episodeNumber,
        runtime: 40,
        updatedAt: OLD,
      })

    const watched = episodes.map(([seasonNumber, episodeNumber]) => ({
      seasonNumber,
      episodeNumber,
      watchedAt: OLD + 10 + episodeNumber,
    }))
    await context.db.insert('nextEpisode', {
      userId: USER,
      showTmdbId: showId,
      numberOfSeasons: 1,
      seasonEpisodeCounts: [5],
      seasonFirstEpisodeIndex: [0],
      seasonDataUpdatedAt: Date.now(),
      status: 'ongoing',
      ...computeNextEpisode(watched, [5], [0]),
    })

    const stats = await context.db.query('userStats').first()
    if (!stats)
      await context.db.insert('userStats', {
        userId: USER,
        episodesWatchedCount: 50,
        showTimeMinutes: 2000,
        moviesWatchedCount: 50,
        movieTimeMinutes: 5000,
        recomputedAt: OLD,
      })
  })
}

// Everything the user owns, without the ids Convex assigns to re-inserted rows.
const readDatabase = async () =>
  await backend.run(async context => {
    const tables = ['follow', 'stopped', 'movie', 'episode', 'nextEpisode', 'userStats'] as const
    const result: Record<string, string[]> = {}

    for (const table of tables) {
      const rows = await context.db.query(table).collect()
      result[table] = rows.map(({ _id, _creationTime, ...row }) => JSON.stringify(row, Object.keys(row).sort())).sort()
    }

    return result
  })

const renderApp = (children: ReactNode) => {
  const app = (content: ReactNode) => (
    <QueryClientProvider client={queryClient}>
      <ToastProvider>{content}</ToastProvider>
      <Toaster />
    </QueryClientProvider>
  )
  const view = render(app(children))

  return { navigateAway: () => view.rerender(app(null)) }
}

const FollowShow = () => {
  const { isFollowedLoading, toggleFollow } = useFollowEpisode(show)
  return (
    <button disabled={isFollowedLoading} onClick={() => toggleFollow(SHOW, 'Show')}>
      act
    </button>
  )
}

const FollowMovie = () => {
  const { isFollowedLoading, toggleFollow } = useFollowMovie(movie)
  return (
    <button disabled={isFollowedLoading} onClick={() => toggleFollow(MOVIE, 'Movie')}>
      act
    </button>
  )
}

const WatchEpisode = ({ episode = 2, showId = SHOW, label = 'act' }) => {
  const { isWatchedLoading, onToggleWatch } = useWatchEpisode({
    showTmdbId: showId,
    seasonNumber: 0,
    episodeNumber: episode,
    name: 'Show',
    poster: '/new.jpg',
  })
  return (
    <button disabled={isWatchedLoading} onClick={onToggleWatch}>
      {label}
    </button>
  )
}

const WatchEpisodes = ({ unwatch = false }) => {
  const { watchMultipleEpisodes, unwatchMultipleEpisodes } = useWatchEpisodes({ showId: SHOW, showName: 'Show' })
  const episodes = [0, 1, 2, 3, 4].map(episodeNumber => ({ seasonNumber: 0, episodeNumber }))
  return (
    <button onClick={() => (unwatch ? unwatchMultipleEpisodes : watchMultipleEpisodes)(episodes, 'Season 1')}>
      act
    </button>
  )
}

const WatchMovie = () => {
  const { isWatchedLoading, onToggleWatch } = useWatchMovie({ tmdbId: MOVIE, name: 'Movie', releaseDate: 0 })
  return (
    <button disabled={isWatchedLoading} onClick={onToggleWatch}>
      act
    </button>
  )
}

const press = async (label = 'act') => {
  const button = await screen.findByRole<HTMLButtonElement>('button', { name: label })
  await waitFor(() => expect(button.disabled).toBe(false))
  fireEvent.click(button)
}

const pressUndo = async () => fireEvent.click(await screen.findByRole('button', { name: 'Undo' }))

const cases: [name: string, component: ReactNode, rows: Parameters<typeof seed>[0]][] = [
  ['track a show', <FollowShow />, {}],
  ['track a show with leftovers of an earlier time', <FollowShow />, { stopped: true, episodes: [[0, 0]] }],
  ['untrack a show', <FollowShow />, { follow: ['tv'] }],
  ['untrack a stopped show without episodes', <FollowShow />, { follow: ['tv'], stopped: true }],
  ['stop a show', <FollowShow />, { follow: ['tv'], episodes: [[0, 0]] }],
  ['resume a show', <FollowShow />, { follow: ['tv'], stopped: true, episodes: [[0, 0]] }],
  ['track a movie', <FollowMovie />, {}],
  ['untrack a movie', <FollowMovie />, { follow: ['movie'] }],
  ['watch a movie', <WatchMovie />, { follow: ['movie'] }],
  ['watch an untracked movie', <WatchMovie />, {}],
  ['unwatch a movie', <WatchMovie />, { follow: ['movie'], movie: true }],
  ['unwatch an untracked movie', <WatchMovie />, { movie: true }],
  ['watch an episode', <WatchEpisode />, { follow: ['tv'], episodes: [[0, 0]] }],
  ['watch an episode of an untracked show', <WatchEpisode />, {}],
  ['watch an episode of a stopped show', <WatchEpisode />, { follow: ['tv'], stopped: true, episodes: [[0, 0]] }],
  [
    'unwatch an episode',
    <WatchEpisode />,
    {
      follow: ['tv'],
      episodes: [
        [0, 1],
        [0, 2],
      ],
    },
  ],
  ['unwatch an episode of a stopped show', <WatchEpisode />, { follow: ['tv'], stopped: true, episodes: [[0, 2]] }],
  [
    'watch a half watched season',
    <WatchEpisodes />,
    {
      follow: ['tv'],
      stopped: true,
      episodes: [
        [0, 0],
        [0, 1],
      ],
    },
  ],
  ['watch a season of an untracked show', <WatchEpisodes />, {}],
  [
    'unwatch a season',
    <WatchEpisodes unwatch />,
    {
      follow: ['tv'],
      episodes: [
        [0, 0],
        [0, 1],
        [0, 2],
      ],
    },
  ],
]

test.each(cases)('undo restores the database after: %s', async (_name, component, rows) => {
  await seed(rows)
  const before = await readDatabase()
  const app = renderApp(component)

  await press()
  await waitFor(async () => expect(await readDatabase()).not.toEqual(before))

  // The card is usually gone by now: it left the list or the user changed screen.
  app.navigateAway()
  await pressUndo()

  await waitFor(async () => expect(await readDatabase()).toEqual(before))
  await waitFor(() => expect(screen.queryByText(/^Undoing/)).toBeNull())
  expect(screen.queryByText(/Couldn't/)).toBeNull()
})

const NEXT_EPISODE = 'nextEpisode:updateNextEpisode'
const UNDO = 'undo:undoAction'
const wait = (ms: number) => act(() => new Promise<void>(resolve => setTimeout(resolve, ms)))
const watchedEpisodes = async (showId = SHOW) =>
  await backend.run(async context => {
    const rows = await context.db.query('episode').collect()
    return rows.filter(row => row.showTmdbId === showId).map(row => row.episodeNumber)
  })

test('undo pressed before the server has answered waits for the action and then reverts it', async () => {
  await seed({ follow: ['tv'], episodes: [[0, 0]] })
  const before = await readDatabase()

  let answer = () => {}
  const answered = new Promise<void>(resolve => (answer = resolve))
  transport = async (name, run) => {
    if (name === 'watch:markEpisodeWatched') await answered
    return await run()
  }

  renderApp(<WatchEpisode />)
  await press()
  await pressUndo()
  await screen.findByText(/^Undoing/)

  answer()
  await waitFor(() => expect(screen.queryByText(/^Undoing/)).toBeNull())
  expect(await readDatabase()).toEqual(before)
})

test('the toast outlives a slow action, then leaves after its usual time', async () => {
  await seed({ follow: ['tv'] })
  transport = async (_name, run) => {
    await new Promise(resolve => setTimeout(resolve, 5000))
    return await run()
  }

  renderApp(<WatchEpisode />)
  await press()
  await wait(4700)
  screen.getByRole('button', { name: 'Undo' })
  await wait(1500)
  screen.getByRole('button', { name: 'Undo' })
  await waitFor(() => expect(screen.queryByRole('button', { name: 'Undo' })).toBeNull(), { timeout: 5000 })
}, 15000)

test('the action can be undone when refreshing the next episode fails', async () => {
  const before = await readDatabase()
  transport = async (name, run) => {
    if (name === NEXT_EPISODE) throw new Error('TMDB is down')
    return await run()
  }

  renderApp(<FollowShow />)
  await press()
  await waitFor(async () => expect(await readDatabase()).not.toEqual(before))
  await pressUndo()

  await waitFor(async () => expect(await readDatabase()).toEqual(before))
})

test('the action can be undone while the next episode is still refreshing', async () => {
  const before = await readDatabase()
  transport = async (name, run) => (name === NEXT_EPISODE ? await new Promise(() => {}) : await run())

  renderApp(<FollowShow />)
  await press()
  await waitFor(async () => expect(await readDatabase()).not.toEqual(before))
  await pressUndo()

  await waitFor(async () => expect(await readDatabase()).toEqual(before))
})

test('undo does not depend on fresh season data', async () => {
  await seed({ follow: ['tv'], episodes: [[0, 0]] })
  await backend.run(async context => {
    const row = await context.db.query('nextEpisode').first()
    await context.db.patch(row!._id, { seasonDataUpdatedAt: OLD })
  })
  const before = await readDatabase()

  renderApp(<WatchEpisode episode={1} />)
  await press()
  await waitFor(async () => expect(await watchedEpisodes()).toEqual([0, 1]))
  await pressUndo()

  await waitFor(async () => expect(await readDatabase()).toEqual(before))
})

test('a failed undo tells the user and can be retried', async () => {
  await seed({ follow: ['tv'] })
  const before = await readDatabase()

  let failures = 1
  transport = async (name, run) => {
    if (name === UNDO && failures-- > 0) throw new Error('Server error')
    return await run()
  }

  renderApp(<WatchEpisode />)
  await press()
  await waitFor(async () => expect(await watchedEpisodes()).toEqual([2]))
  await pressUndo()

  await screen.findByText("Couldn't undo S1 E3 of Show")
  expect(await watchedEpisodes()).toEqual([2])

  fireEvent.click(screen.getByRole('button', { name: 'Retry' }))
  await waitFor(async () => expect(await readDatabase()).toEqual(before))
})

test('a failed action tells the user and offers no undo', async () => {
  await seed({ follow: ['tv'] })
  transport = async () => await Promise.reject(new Error('Server error'))

  renderApp(<WatchEpisode />)
  await press()

  await screen.findByText("Couldn't update S1 E3 of Show")
  await waitFor(() => expect(screen.queryByRole('button', { name: 'Undo' })).toBeNull())
})

test('undo changes nothing and tells the user when the title changed on another device', async () => {
  await seed({ follow: ['tv'], episodes: [[0, 0]] })

  renderApp(<FollowShow />)
  await press()
  await screen.findByText('Stopped watching Show')
  await waitFor(async () => expect((await readDatabase()).stopped).toHaveLength(1))

  await backend.run(async context => {
    const row = await context.db.query('stopped').first()
    await context.db.patch(row!._id, { stoppedAt: 123 })
  })
  const changed = await readDatabase()
  await pressUndo()

  await screen.findByText("Couldn't undo, Show has changed since")
  expect(await readDatabase()).toEqual(changed)
})

test('several actions on the same title are undone one by one, newest first', async () => {
  const before = await readDatabase()

  renderApp(
    <>
      <WatchEpisode episode={0} label="first" />
      <WatchEpisode episode={1} label="second" />
      <WatchEpisode episode={2} label="third" />
    </>,
  )

  await press('first')
  await press('second')
  await press('third')
  await waitFor(async () => expect(await watchedEpisodes()).toEqual([0, 1, 2]))

  for (const [message, remaining] of [
    ['Watched S1 E3 of Show', [0, 1]],
    ['Watched S1 E2 of Show', [0]],
    ['Watched S1 E1 of Show', []],
  ] as const) {
    await screen.findByText(message)
    await waitFor(() => expect(screen.getAllByRole('button', { name: 'Undo' })).toHaveLength(1))
    await pressUndo()
    await waitFor(async () => expect(await watchedEpisodes()).toEqual(remaining))
  }

  await waitFor(async () => expect(await readDatabase()).toEqual(before))
})

test('actions on different titles are undone independently', async () => {
  await seed({ follow: ['tv'] })
  await seed({ follow: ['tv'], showId: 101 })

  renderApp(
    <>
      <WatchEpisode episode={0} label="first" />
      <WatchEpisode episode={1} showId={101} label="second" />
    </>,
  )

  await press('first')
  await press('second')
  await waitFor(async () => expect([await watchedEpisodes(), await watchedEpisodes(101)]).toEqual([[0], [1]]))

  const message = await screen.findByText('Watched S1 E1 of Show')
  fireEvent.click(message.closest('li')!.querySelector('button')!)

  await waitFor(async () => expect(await watchedEpisodes()).toEqual([]))
  expect(await watchedEpisodes(101)).toEqual([1])
  screen.getByText('Watched S1 E2 of Show')
})

test('pressing undo twice reverts only one action', async () => {
  await seed({ follow: ['tv'] })
  const undone = vi.fn()
  transport = async (name, run) => {
    if (name === UNDO) undone()
    return await run()
  }

  renderApp(<WatchEpisode />)
  await press()
  const button = await screen.findByRole('button', { name: 'Undo' })
  fireEvent.click(button)
  fireEvent.click(button)

  await waitFor(async () => expect(await watchedEpisodes()).toEqual([]))
  await waitFor(() => expect(screen.queryByText(/^Undoing/)).toBeNull())
  expect(undone).toHaveBeenCalledTimes(1)
})
