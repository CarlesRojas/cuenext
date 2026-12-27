import { v } from 'convex/values'
import { z } from 'zod'
import type { TmdbMovie, TmdbSeason, TmdbTv } from '../src/type/tmdb'
import {
  paginated,
  tmdbEpisodeMinimalSchema,
  tmdbMovieExtrasSchema,
  tmdbMovieMinimalSchema,
  tmdbMovieSchema,
  tmdbPostersSchema,
  tmdbReviewsResponseSchema,
  tmdbSeasonSchema,
  tmdbTvExtrasSchema,
  tmdbTvMinimalSchema,
  tmdbTvSchema,
} from '../src/type/tmdb'
import { api } from './_generated/api'
import type { ActionCtx } from './_generated/server'
import { action } from './_generated/server'
import { selectPosters } from './lib/selectPosters'
import { CACHE_DURATIONS, fetchTmdbCached, fetchTmdbCachedMany, fetchTmdbCachedWithMeta } from './tmdbCache'

// TMDB's lists rarely carry runtimes, so most of the time there is nothing to write.
async function saveRuntimes(context: ActionCtx, results: TmdbMovie[]) {
  const movies = results.flatMap(({ id, runtime }) => (runtime ? [{ tmdbId: id, runtime }] : []))
  if (movies.length > 0) await context.runMutation(api.movieInfo.saveMovieInfo, { movies })
}

export const getDiscoverMovies = action({
  args: {
    page: v.optional(v.number()),
    certification: v.optional(v.string()),
    certification_country: v.optional(v.string()),
    certification_gte: v.optional(v.string()),
    certification_lte: v.optional(v.string()),
    include_adult: v.optional(v.boolean()),
    include_video: v.optional(v.boolean()),
    language: v.optional(v.string()),
    primary_release_year: v.optional(v.number()),
    primary_release_date_gte: v.optional(v.string()),
    primary_release_date_lte: v.optional(v.string()),
    region: v.optional(v.string()),
    release_date_gte: v.optional(v.string()),
    release_date_lte: v.optional(v.string()),
    sort_by: v.optional(
      v.union(
        v.literal('popularity.asc'),
        v.literal('popularity.desc'),
        v.literal('revenue.asc'),
        v.literal('revenue.desc'),
        v.literal('primary_release_date.asc'),
        v.literal('primary_release_date.desc'),
        v.literal('vote_average.asc'),
        v.literal('vote_average.desc'),
        v.literal('vote_count.asc'),
        v.literal('vote_count.desc'),
        v.literal('original_title.asc'),
        v.literal('original_title.desc'),
        v.literal('title.asc'),
        v.literal('title.desc'),
      ),
    ),
    vote_average_gte: v.optional(v.number()),
    vote_average_lte: v.optional(v.number()),
    vote_count_gte: v.optional(v.number()),
    vote_count_lte: v.optional(v.number()),
    watch_region: v.optional(v.string()),
    with_cast: v.optional(v.string()),
    with_companies: v.optional(v.string()),
    with_crew: v.optional(v.string()),
    with_genres: v.optional(v.string()),
    with_keywords: v.optional(v.string()),
    with_origin_country: v.optional(v.string()),
    with_original_language: v.optional(v.string()),
    with_people: v.optional(v.string()),
    with_release_type: v.optional(
      v.union(
        v.literal('1'),
        v.literal('2'),
        v.literal('3'),
        v.literal('4'),
        v.literal('5'),
        v.literal('6'),
        v.string(), // To support comma/pipe separated values like '2|3'
      ),
    ),
    with_runtime_gte: v.optional(v.number()),
    with_runtime_lte: v.optional(v.number()),
    with_watch_monetization_types: v.optional(
      v.union(v.literal('flatrate'), v.literal('free'), v.literal('ads'), v.literal('rent'), v.literal('buy')),
    ),
    with_watch_providers: v.optional(v.string()),
    without_companies: v.optional(v.string()),
    without_genres: v.optional(v.string()),
    without_keywords: v.optional(v.string()),
    without_watch_providers: v.optional(v.string()),
    year: v.optional(v.number()),
  },
  handler: async (context, args) => {
    const params: Record<string, string> = {}

    if (args.certification) params.certification = args.certification
    if (args.certification_country) params.certification_country = args.certification_country
    if (args.certification_gte) params['certification.gte'] = args.certification_gte
    if (args.certification_lte) params['certification.lte'] = args.certification_lte
    if (args.include_adult !== undefined) params.include_adult = String(args.include_adult)
    if (args.include_video !== undefined) params.include_video = String(args.include_video)
    if (args.language) params.language = args.language
    if (args.primary_release_year !== undefined) params.primary_release_year = String(args.primary_release_year)
    if (args.primary_release_date_gte) params['primary_release_date.gte'] = args.primary_release_date_gte
    if (args.primary_release_date_lte) params['primary_release_date.lte'] = args.primary_release_date_lte
    if (args.region) params.region = args.region
    if (args.release_date_gte) params['release_date.gte'] = args.release_date_gte
    if (args.release_date_lte) params['release_date.lte'] = args.release_date_lte
    if (args.sort_by) params.sort_by = args.sort_by
    if (args.vote_average_gte !== undefined) params['vote_average.gte'] = String(args.vote_average_gte)
    if (args.vote_average_lte !== undefined) params['vote_average.lte'] = String(args.vote_average_lte)
    if (args.vote_count_gte !== undefined) params['vote_count.gte'] = String(args.vote_count_gte)
    if (args.vote_count_lte !== undefined) params['vote_count.lte'] = String(args.vote_count_lte)
    if (args.watch_region) params.watch_region = args.watch_region
    if (args.with_cast) params.with_cast = args.with_cast
    if (args.with_companies) params.with_companies = args.with_companies
    if (args.with_crew) params.with_crew = args.with_crew
    if (args.with_genres) params.with_genres = args.with_genres
    if (args.with_keywords) params.with_keywords = args.with_keywords
    if (args.with_origin_country) params.with_origin_country = args.with_origin_country
    if (args.with_original_language) params.with_original_language = args.with_original_language
    if (args.with_people) params.with_people = args.with_people
    if (args.with_release_type) params.with_release_type = args.with_release_type
    if (args.with_runtime_gte !== undefined) params['with_runtime.gte'] = String(args.with_runtime_gte)
    if (args.with_runtime_lte !== undefined) params['with_runtime.lte'] = String(args.with_runtime_lte)
    if (args.with_watch_monetization_types) params.with_watch_monetization_types = args.with_watch_monetization_types
    if (args.with_watch_providers) params.with_watch_providers = args.with_watch_providers
    if (args.without_companies) params.without_companies = args.without_companies
    if (args.without_genres) params.without_genres = args.without_genres
    if (args.without_keywords) params.without_keywords = args.without_keywords
    if (args.without_watch_providers) params.without_watch_providers = args.without_watch_providers
    if (args.year) params.year = String(args.year)

    const results = await fetchTmdbCached(context, paginated(tmdbMovieSchema), '/discover/movie', {
      page: String(args.page || 1),
      ...params,
    })

    await saveRuntimes(context, results.results)

    return results
  },
})

export const getDiscoverShows = action({
  args: {
    page: v.optional(v.number()),
    air_date_gte: v.optional(v.string()),
    air_date_lte: v.optional(v.string()),
    first_air_date_gte: v.optional(v.string()),
    first_air_date_lte: v.optional(v.string()),
    first_air_date_year: v.optional(v.number()),
    include_adult: v.optional(v.boolean()),
    include_null_first_air_dates: v.optional(v.boolean()),
    language: v.optional(v.string()),
    screened_theatrically: v.optional(v.boolean()),
    sort_by: v.optional(
      v.union(
        v.literal('popularity.asc'),
        v.literal('popularity.desc'),
        v.literal('first_air_date.asc'),
        v.literal('first_air_date.desc'),
        v.literal('vote_average.asc'),
        v.literal('vote_average.desc'),
        v.literal('vote_count.asc'),
        v.literal('vote_count.desc'),
        v.literal('name.asc'),
        v.literal('name.desc'),
        v.literal('original_name.asc'),
        v.literal('original_name.desc'),
      ),
    ),
    timezone: v.optional(v.string()),
    vote_average_gte: v.optional(v.number()),
    vote_average_lte: v.optional(v.number()),
    vote_count_gte: v.optional(v.number()),
    vote_count_lte: v.optional(v.number()),
    watch_region: v.optional(v.string()),
    with_companies: v.optional(v.string()),
    with_genres: v.optional(v.string()),
    with_keywords: v.optional(v.string()),
    with_networks: v.optional(v.string()),
    with_origin_country: v.optional(v.string()),
    with_original_language: v.optional(v.string()),
    with_runtime_gte: v.optional(v.number()),
    with_runtime_lte: v.optional(v.number()),
    with_status: v.optional(
      v.union(v.literal('0'), v.literal('1'), v.literal('2'), v.literal('3'), v.literal('4'), v.literal('5')),
    ),
    with_type: v.optional(
      v.union(
        v.literal('0'),
        v.literal('1'),
        v.literal('2'),
        v.literal('3'),
        v.literal('4'),
        v.literal('5'),
        v.literal('6'),
      ),
    ),
    with_watch_monetization_types: v.optional(
      v.union(v.literal('flatrate'), v.literal('free'), v.literal('ads'), v.literal('rent'), v.literal('buy')),
    ),
    with_watch_providers: v.optional(v.string()),
    without_companies: v.optional(v.string()),
    without_genres: v.optional(v.string()),
    without_keywords: v.optional(v.string()),
    without_watch_providers: v.optional(v.string()),
  },
  handler: async (context, args) => {
    const params: Record<string, string> = {}

    if (args.air_date_gte) params['air_date.gte'] = args.air_date_gte
    if (args.air_date_lte) params['air_date.lte'] = args.air_date_lte
    if (args.first_air_date_gte) params['first_air_date.gte'] = args.first_air_date_gte
    if (args.first_air_date_lte) params['first_air_date.lte'] = args.first_air_date_lte
    if (args.first_air_date_year) params.first_air_date_year = String(args.first_air_date_year)
    if (args.include_adult !== undefined) params.include_adult = String(args.include_adult)
    if (args.include_null_first_air_dates !== undefined)
      params.include_null_first_air_dates = String(args.include_null_first_air_dates)
    if (args.language) params.language = args.language
    if (args.screened_theatrically !== undefined) params.screened_theatrically = String(args.screened_theatrically)
    if (args.sort_by) params.sort_by = args.sort_by
    if (args.timezone) params.timezone = args.timezone
    if (args.vote_average_gte !== undefined) params['vote_average.gte'] = String(args.vote_average_gte)
    if (args.vote_average_lte !== undefined) params['vote_average.lte'] = String(args.vote_average_lte)
    if (args.vote_count_gte !== undefined) params['vote_count.gte'] = String(args.vote_count_gte)
    if (args.vote_count_lte !== undefined) params['vote_count.lte'] = String(args.vote_count_lte)
    if (args.watch_region) params.watch_region = args.watch_region
    if (args.with_companies) params.with_companies = args.with_companies
    if (args.with_genres) params.with_genres = args.with_genres
    if (args.with_keywords) params.with_keywords = args.with_keywords
    if (args.with_networks) params.with_networks = args.with_networks
    if (args.with_origin_country) params.with_origin_country = args.with_origin_country
    if (args.with_original_language) params.with_original_language = args.with_original_language
    if (args.with_runtime_gte !== undefined) params['with_runtime.gte'] = String(args.with_runtime_gte)
    if (args.with_runtime_lte !== undefined) params['with_runtime.lte'] = String(args.with_runtime_lte)
    if (args.with_status) params.with_status = args.with_status
    if (args.with_type) params.with_type = args.with_type
    if (args.with_watch_monetization_types) params.with_watch_monetization_types = args.with_watch_monetization_types
    if (args.with_watch_providers) params.with_watch_providers = args.with_watch_providers
    if (args.without_companies) params.without_companies = args.without_companies
    if (args.without_genres) params.without_genres = args.without_genres
    if (args.without_keywords) params.without_keywords = args.without_keywords
    if (args.without_watch_providers) params.without_watch_providers = args.without_watch_providers

    return fetchTmdbCached(context, paginated(tmdbTvSchema), '/discover/tv', {
      page: String(args.page || 1),
      ...params,
    })
  },
})

export const searchMovies = action({
  args: {
    query: v.string(),
    page: v.optional(v.number()),
    includeAdult: v.optional(v.boolean()),
    language: v.optional(v.string()),
    primaryReleaseYear: v.optional(v.number()),
    region: v.optional(v.string()),
    year: v.optional(v.number()),
  },
  handler: async (context, args) => {
    const params: Record<string, string> = {
      query: args.query,
      page: String(args.page || 1),
    }

    if (args.includeAdult !== undefined) params.include_adult = String(args.includeAdult)
    if (args.language) params.language = args.language
    if (args.primaryReleaseYear !== undefined) params.primary_release_year = String(args.primaryReleaseYear)
    if (args.region) params.region = args.region
    if (args.year !== undefined) params.year = String(args.year)

    return fetchTmdbCached(context, paginated(tmdbMovieMinimalSchema), '/search/movie', params)
  },
})

export const searchTv = action({
  args: {
    query: v.string(),
    page: v.optional(v.number()),
    includeAdult: v.optional(v.boolean()),
    language: v.optional(v.string()),
    firstAirDateYear: v.optional(v.number()),
  },
  handler: async (context, args) => {
    const params: Record<string, string> = {
      query: args.query,
      page: String(args.page || 1),
    }

    if (args.includeAdult !== undefined) params.include_adult = String(args.includeAdult)
    if (args.language) params.language = args.language
    if (args.firstAirDateYear !== undefined) params.first_air_date_year = String(args.firstAirDateYear)

    return fetchTmdbCached(context, paginated(tmdbTvMinimalSchema), '/search/tv', params)
  },
})

export const getShowDetails = action({
  args: { tmdbId: v.number() },
  handler: async (context, args) => {
    return fetchTmdbCached(context, tmdbTvSchema, `/tv/${args.tmdbId}`)
  },
})

// The detail page needs details, credits, videos, reviews, recommendations and watch
// providers at once. append_to_response returns them all in a single TMDB request cached
// under one key, instead of six separate actions each paying their own cache round-trip.
const DETAIL_APPEND = 'credits,videos,reviews,recommendations,watch/providers'

export const getShowExtras = action({
  args: { tmdbId: v.number() },
  handler: async (context, args) => {
    return fetchTmdbCached(context, tmdbTvExtrasSchema, `/tv/${args.tmdbId}`, {
      append_to_response: DETAIL_APPEND,
    })
  },
})

export const getMovieExtras = action({
  args: { tmdbId: v.number() },
  handler: async (context, args) => {
    const { data: result, fromCache } = await fetchTmdbCachedWithMeta(
      context,
      tmdbMovieExtrasSchema,
      `/movie/${args.tmdbId}`,
      { append_to_response: DETAIL_APPEND },
    )

    const runtime = result.runtime
    if (!fromCache && runtime)
      await context.runMutation(api.movieInfo.saveMovieInfo, {
        movies: [{ tmdbId: result.id, runtime }],
      })

    return result
  },
})

// The posters a user can choose from for a title. `language` is what filters images, so
// leaving it out returns the ones in all languages plus the ones without text.
export const getPosters = action({
  args: { type: v.union(v.literal('movie'), v.literal('tv')), tmdbId: v.number() },
  handler: async (context, args): Promise<string[]> => {
    const title = await fetchTmdbCached(
      context,
      tmdbPostersSchema,
      `/${args.type}/${args.tmdbId}`,
      { append_to_response: 'images' },
      CACHE_DURATIONS.ONE_DAY,
    )

    return selectPosters(title)
  },
})

export interface SeasonKey {
  tmdbId: number
  seasonNumber: number
}

// Several seasons at once, of one or many shows, saving the episode runtimes the stats need
// the first time each season is fetched. A season that fails comes back as null. Season 0
// holds the specials, which are not tracked.
export async function fetchSeasons(context: ActionCtx, seasons: SeasonKey[]): Promise<(TmdbSeason | null)[]> {
  const results = await fetchTmdbCachedMany(
    context,
    tmdbSeasonSchema,
    seasons.map(({ tmdbId, seasonNumber }) => `/tv/${tmdbId}/season/${seasonNumber}`),
  )

  const episodes = results.flatMap((result, index) => {
    const { tmdbId, seasonNumber } = seasons[index]
    if (!result || result.fromCache || seasonNumber <= 0) return []

    return (result.data.episodes ?? []).flatMap(({ episode_number, runtime }) =>
      runtime && runtime > 0
        ? [{ showTmdbId: tmdbId, seasonNumber: seasonNumber - 1, episodeNumber: episode_number - 1, runtime }]
        : [],
    )
  })

  if (episodes.length > 0) await context.runMutation(api.episodeInfo.saveEpisodeInfo, { episodes })

  return results.map(result => result?.data ?? null)
}

export const getShowSeasonDetails = action({
  args: { tmdbId: v.number(), seasonNumber: v.number() },
  handler: async (context, args): Promise<TmdbSeason> => {
    const [seasonDetails] = await fetchSeasons(context, [args])
    if (!seasonDetails) throw new Error(`Failed to fetch season ${args.seasonNumber} of show ${args.tmdbId}`)

    return seasonDetails
  },
})

export const getUpcomingTv = action({
  args: { page: v.optional(v.number()) },
  handler: async (context, args) => {
    const page = args.page || 1
    const pageSize = 20

    const tvWatchlist: Array<{
      tmdbId: number
      name: string
      poster: string | null
      backdrop: string | null
      type: 'tv'
    }> = await context.runQuery(api.upcoming.getUpcomingTvWatchlist, {})

    const tvUpcoming: Array<{
      tmdbId: number
      name: string
      poster: string | null
      backdrop: string | null
      type: 'tv'
      episode: TmdbTv
      airDate: string
    }> = []

    const yesterday = new Date()
    yesterday.setDate(yesterday.getDate() - 1)

    const details = await fetchTmdbCachedMany(
      context,
      tmdbTvSchema,
      tvWatchlist.map(show => `/tv/${show.tmdbId}`),
    )

    tvWatchlist.forEach((show, index) => {
      const showDetails = details[index]?.data
      const airDate = showDetails?.next_episode_to_air?.air_date
      if (!showDetails || !airDate || new Date(airDate) < yesterday) return

      tvUpcoming.push({ ...show, episode: showDetails, airDate })
    })

    const sortedTv = tvUpcoming.sort((a, b) => new Date(a.airDate).getTime() - new Date(b.airDate).getTime())

    const offset = (page - 1) * pageSize
    const paginatedResults = sortedTv.slice(offset, offset + pageSize)

    return {
      page,
      results: paginatedResults,
      total_pages: Math.ceil(sortedTv.length / pageSize),
      total_results: sortedTv.length,
    }
  },
})

export const getUpcomingMovies = action({
  args: { page: v.optional(v.number()) },
  handler: async (context, args) => {
    const page = args.page || 1
    const pageSize = 20

    const movieWatchlist: Array<{
      tmdbId: number
      name: string
      poster: string | null
      backdrop: string | null
      type: 'movie'
    }> = await context.runQuery(api.upcoming.getUpcomingMoviesWatchlist, {})

    const movieUpcoming: Array<{
      tmdbId: number
      name: string
      poster: string | null
      backdrop: string | null
      type: 'movie'
      movie: TmdbMovie
      airDate: string
    }> = []

    const yesterday = new Date()
    yesterday.setDate(yesterday.getDate() - 1)

    const details = await fetchTmdbCachedMany(
      context,
      tmdbMovieSchema,
      movieWatchlist.map(movie => `/movie/${movie.tmdbId}`),
    )

    // Runtimes were already saved when a cached response was first fetched.
    const newRuntimes = details.flatMap(result =>
      result && !result.fromCache && result.data.runtime
        ? [{ tmdbId: result.data.id, runtime: result.data.runtime }]
        : [],
    )
    if (newRuntimes.length > 0) await context.runMutation(api.movieInfo.saveMovieInfo, { movies: newRuntimes })

    movieWatchlist.forEach((movie, index) => {
      const movieDetails = details[index]?.data
      const airDate = movieDetails?.release_date
      if (!movieDetails || !airDate || new Date(airDate) < yesterday) return

      movieUpcoming.push({ ...movie, movie: movieDetails, airDate })
    })

    const sortedMovies = movieUpcoming.sort((a, b) => new Date(a.airDate).getTime() - new Date(b.airDate).getTime())

    const offset = (page - 1) * pageSize
    const paginatedResults = sortedMovies.slice(offset, offset + pageSize)

    return {
      page,
      results: paginatedResults,
      total_pages: Math.ceil(sortedMovies.length / pageSize),
      total_results: sortedMovies.length,
    }
  },
})

export const getTrendingMovies = action({
  args: {
    page: v.optional(v.number()),
    time_window: v.optional(v.union(v.literal('day'), v.literal('week'))),
  },
  handler: async (context, args) => {
    const timeWindow = args.time_window || 'week'
    const page = args.page || 1

    const results = await fetchTmdbCached(context, paginated(tmdbMovieSchema), `/trending/movie/${timeWindow}`, {
      page: String(page),
    })

    await saveRuntimes(context, results.results)

    return results
  },
})

export const getTrendingTv = action({
  args: {
    page: v.optional(v.number()),
    time_window: v.optional(v.union(v.literal('day'), v.literal('week'))),
  },
  handler: async (context, args) => {
    const timeWindow = args.time_window || 'week'
    const page = args.page || 1

    return fetchTmdbCached(context, paginated(tmdbTvSchema), `/trending/tv/${timeWindow}`, {
      page: String(page),
    })
  },
})

export const findMovieByExternalId = action({
  args: {
    externalId: v.string(),
  },
  handler: async (context, args) => {
    const params = { external_source: 'imdb_id' }

    const findResponseSchema = z.object({
      movie_results: z.array(tmdbMovieMinimalSchema),
    })

    const results = await fetchTmdbCached(
      context,
      findResponseSchema,
      `/find/${args.externalId}`,
      params,
      CACHE_DURATIONS.ONE_MONTH,
    )

    return results.movie_results.length > 0 ? results.movie_results[0] : null
  },
})

export const findShowByExternalId = action({
  args: {
    externalId: v.number(),
  },
  handler: async (context, args) => {
    const params = { external_source: 'tvdb_id' }

    const findResponseSchema = z.object({
      tv_results: z.array(tmdbTvMinimalSchema),
    })

    const results = await fetchTmdbCached(
      context,
      findResponseSchema,
      `/find/${args.externalId}`,
      params,
      CACHE_DURATIONS.ONE_MONTH,
    )

    return results.tv_results.length > 0 ? results.tv_results[0] : null
  },
})

export const findEpisodeByExternalId = action({
  args: {
    externalId: v.number(),
  },
  handler: async (context, args) => {
    const params = { external_source: 'tvdb_id' }

    const findResponseSchema = z.object({
      tv_episode_results: z.array(tmdbEpisodeMinimalSchema).optional(),
    })

    const results = await fetchTmdbCached(
      context,
      findResponseSchema,
      `/find/${args.externalId}`,
      params,
      CACHE_DURATIONS.ONE_MONTH,
    )

    return results.tv_episode_results && results.tv_episode_results.length > 0 ? results.tv_episode_results[0] : null
  },
})

export const getMovieReviews = action({
  args: {
    tmdbId: v.number(),
    page: v.optional(v.number()),
  },
  handler: async (context, args) => {
    const params: Record<string, string> = {}
    if (args.page) params.page = String(args.page)

    return fetchTmdbCached(
      context,
      tmdbReviewsResponseSchema,
      `/movie/${args.tmdbId}/reviews`,
      params,
      CACHE_DURATIONS.ONE_DAY,
    )
  },
})

export const getTvReviews = action({
  args: {
    tmdbId: v.number(),
    page: v.optional(v.number()),
  },
  handler: async (context, args) => {
    const params: Record<string, string> = {}
    if (args.page) params.page = String(args.page)

    return fetchTmdbCached(
      context,
      tmdbReviewsResponseSchema,
      `/tv/${args.tmdbId}/reviews`,
      params,
      CACHE_DURATIONS.ONE_DAY,
    )
  },
})
