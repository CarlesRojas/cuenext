// Increase it when a query changes the shape of its result in a way the previous screens can't
// read: every device then starts from an empty cache.
const CACHE_VERSION = 1

const DATABASE_NAME = 'CUENEXT_CACHE'
const UPDATED_AT_INDEX = 'updatedAt'

// Convex queries are read all at once when the app opens. TMDB answers are bigger and there are
// many of them, so each one is read when it is needed.
export type CacheStore = 'convex' | 'tmdb'

const MAX_AGE_MS = 30 * 24 * 60 * 60 * 1000
const MAX_ENTRIES: Record<CacheStore, number> = { convex: 200, tmdb: 300 }

export interface CacheEntry {
  data: unknown
  updatedAt: number
}

function toPromise<T>(request: IDBRequest<T>) {
  return new Promise<T>((resolve, reject) => {
    request.onsuccess = () => resolve(request.result)
    request.onerror = () => reject(request.error)
  })
}

let databasePromise: Promise<IDBDatabase> | undefined

function openDatabase() {
  databasePromise ??= new Promise((resolve, reject) => {
    const request = window.indexedDB.open(DATABASE_NAME, CACHE_VERSION)

    request.onupgradeneeded = () => {
      const database = request.result
      for (const name of database.objectStoreNames) database.deleteObjectStore(name)
      for (const name of Object.keys(MAX_ENTRIES))
        database.createObjectStore(name).createIndex(UPDATED_AT_INDEX, UPDATED_AT_INDEX)
    }

    request.onsuccess = () => {
      const database = request.result
      // Another tab opened with a newer version. This one goes on without a cache.
      database.onversionchange = () => database.close()
      resolve(database)
    }

    request.onerror = () => reject(request.error)
  })

  return databasePromise
}

// The cache only makes things faster, so when the browser refuses it (private mode, no space
// left) the app goes on as if it were empty.
async function withStore<T>(name: CacheStore, mode: IDBTransactionMode, run: (store: IDBObjectStore) => Promise<T>) {
  try {
    const database = await openDatabase()

    return await run(database.transaction(name, mode).objectStore(name))
  } catch {
    return undefined
  }
}

export async function readCacheEntry(name: CacheStore, key: string) {
  const entry = await withStore(name, 'readonly', store => toPromise<CacheEntry | undefined>(store.get(key)))

  return entry && entry.updatedAt > Date.now() - MAX_AGE_MS ? entry : undefined
}

export async function readCacheEntries(name: CacheStore) {
  const entries = await withStore(name, 'readonly', async store => {
    const [keys, values] = await Promise.all([toPromise(store.getAllKeys()), toPromise<CacheEntry[]>(store.getAll())])

    return keys.map((key, index) => [String(key), values[index]] as const)
  })

  return (entries ?? []).filter(([, entry]) => entry.updatedAt > Date.now() - MAX_AGE_MS)
}

export async function writeCacheEntries(name: CacheStore, entries: Iterable<[string, CacheEntry]>) {
  await withStore(name, 'readwrite', async store => {
    await Promise.all(Array.from(entries, ([key, entry]) => toPromise(store.put(entry, key))))
  })
}

// Deletes what is too old, and the oldest entries when there are too many
export async function pruneCache(name: CacheStore) {
  await withStore(name, 'readwrite', async store => {
    const index = store.index(UPDATED_AT_INDEX)
    const newestFirst = await toPromise(index.getAllKeys())
    newestFirst.reverse()

    const expired = await toPromise(index.getAllKeys(IDBKeyRange.upperBound(Date.now() - MAX_AGE_MS)))

    for (const key of [...expired, ...newestFirst.slice(MAX_ENTRIES[name])]) store.delete(key)
  })
}

export async function clearCache() {
  await Promise.all(
    (Object.keys(MAX_ENTRIES) as CacheStore[]).map(name =>
      withStore(name, 'readwrite', store => toPromise(store.clear())),
    ),
  )
}
