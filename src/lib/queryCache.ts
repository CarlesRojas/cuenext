import type { CacheEntry } from '#/lib/cacheDatabase'
import { clearCache, pruneCache, readCacheEntries, readCacheEntry, writeCacheEntries } from '#/lib/cacheDatabase'
import { clearSectionCounts } from '#/lib/sectionCounts'
import { getSignedInHint } from '#/lib/signedInHint'
import type { Query, QueryClient, QueryFunctionContext, QueryKey } from '@tanstack/react-query'
import { notifyManager } from '@tanstack/react-query'

// Where previous versions of the app kept the whole cache
const OLD_CACHE_STORAGE_KEY = 'REACT_QUERY_OFFLINE_CACHE'

const WRITE_DELAY_MS = 500
const PRUNE_DELAY_MS = 10_000

// Data that didn't change is only written again when its date is about to matter
const REFRESH_DATE_AFTER_MS = 24 * 60 * 60 * 1000

// What the server last sent for every Convex query, also after leaving the screen that used it.
// A screen shows it at once while its subscription brings the current data.
const convexEntries = new Map<string, CacheEntry>()
const unsavedEntries = new Map<string, CacheEntry>()

let writeTimeout: ReturnType<typeof setTimeout> | undefined

const isConvexQuery = (query: Query) => query.queryKey[0] === 'convexQuery'

function restoreQuery(query: Query) {
  const entry = convexEntries.get(query.queryHash)
  if (!entry || query.state.data !== undefined) return

  query.setState({ data: entry.data, dataUpdatedAt: entry.updatedAt, status: 'success' })
}

function saveUnsavedEntries() {
  clearTimeout(writeTimeout)
  writeTimeout = undefined

  if (unsavedEntries.size === 0) return

  writeCacheEntries('convex', [...unsavedEntries])
  unsavedEntries.clear()
}

function saveQuery({ queryHash, state }: Query) {
  if (state.data === undefined) return

  const previous = convexEntries.get(queryHash)
  if (previous?.data === state.data && state.dataUpdatedAt - previous.updatedAt < REFRESH_DATE_AFTER_MS) return

  const entry = { data: state.data, updatedAt: state.dataUpdatedAt }
  convexEntries.set(queryHash, entry)
  unsavedEntries.set(queryHash, entry)
  writeTimeout ??= setTimeout(saveUnsavedEntries, WRITE_DELAY_MS)
}

export function connectQueryCache(queryClient: QueryClient) {
  if (typeof window === 'undefined') return

  const queryCache = queryClient.getQueryCache()

  queryCache.subscribe(event => {
    if (!isConvexQuery(event.query)) return

    if (event.type === 'added') restoreQuery(event.query)
    if (event.type === 'updated' && event.action.type === 'success') saveQuery(event.query)
  })

  // Without a signed in user the cache can only be the previous user's, about to be deleted
  if (getSignedInHint())
    readCacheEntries('convex').then(entries => {
      for (const [key, entry] of entries) if (!convexEntries.has(key)) convexEntries.set(key, entry)

      notifyManager.batch(() => {
        for (const query of queryCache.getAll()) if (isConvexQuery(query)) restoreQuery(query)
      })
    })

  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') saveUnsavedEntries()
  })

  setTimeout(() => {
    window.localStorage.removeItem(OLD_CACHE_STORAGE_KEY)
    pruneCache('convex')
    pruneCache('tmdb')
  }, PRUNE_DELAY_MS)
}

// Runs in place of the fetch of every query. TMDB answers saved on the device are returned
// first, and fetched again afterwards only when they are stale.
export async function persistTmdbQuery<T, TQueryKey extends QueryKey>(
  queryFn: (context: QueryFunctionContext<TQueryKey>) => T | Promise<T>,
  context: QueryFunctionContext<TQueryKey>,
  query: Query,
): Promise<T> {
  if (typeof window === 'undefined' || isConvexQuery(query)) return await queryFn(context)

  if (query.state.data === undefined) {
    const entry = await readCacheEntry('tmdb', query.queryHash)

    if (entry) {
      notifyManager.schedule(() => {
        query.setState({ dataUpdatedAt: entry.updatedAt })
        if (query.isStale()) query.fetch()
      })

      return entry.data as T
    }
  }

  const data = await queryFn(context)
  writeCacheEntries('tmdb', [[query.queryHash, { data, updatedAt: Date.now() }]])

  return data
}

export function clearQueryCache(queryClient: QueryClient) {
  convexEntries.clear()
  unsavedEntries.clear()
  clearCache()
  clearSectionCounts()
  queryClient.clear()
}
