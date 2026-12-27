export const TMDB_STALE_TIME = {
  SIX_HOURS: 6 * 60 * 60 * 1000,
  ONE_DAY: 24 * 60 * 60 * 1000,
} as const

// TMDB-backed actions are cached server-side with TTLs of a day or more, so running them on
// every mount is a waste. Spread this after convexAction(...). Pick a staleTime no longer than the
// endpoint's server-side cache duration to keep the data as fresh as the server would serve.
export function tmdbStale(staleTime: number = TMDB_STALE_TIME.ONE_DAY) {
  return { staleTime }
}
