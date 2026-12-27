import * as z from 'zod'

export const USER_DATA_EXPORT_VERSION = 1

// Shape of the cuenext_{username}_data.json file. Importing a file exported from another
// account recreates the same follows, stopped titles, watch history and ratings;
// derived data (next episodes, stats) is rebuilt on the importing account.
export const UserDataExportSchema = z.object({
  app: z.literal('cuenext'),
  version: z.literal(USER_DATA_EXPORT_VERSION),
  exportedAt: z.number(),
  follows: z.array(
    z.object({
      type: z.enum(['movie', 'tv']),
      tmdbId: z.number(),
      name: z.string(),
      poster: z.string().nullable(),
      backdrop: z.string().nullable(),
      releaseDate: z.number(),
      followedAt: z.number(),
    }),
  ),
  stopped: z.array(
    z.object({
      tmdbId: z.number(),
      stoppedAt: z.number(),
    }),
  ),
  watchedMovies: z.array(
    z.object({
      tmdbId: z.number(),
      watchedAt: z.number(),
    }),
  ),
  watchedEpisodes: z.array(
    z.object({
      showTmdbId: z.number(),
      seasonNumber: z.number(),
      episodeNumber: z.number(),
      watchedAt: z.number(),
    }),
  ),
  // Added after the first exports shipped, so files written before it still import.
  reviews: z
    .array(
      z.object({
        type: z.enum(['movie', 'tv']),
        tmdbId: z.number(),
        rating: z.number().nullable(),
        content: z.string(),
        createdAt: z.number(),
        updatedAt: z.number(),
      }),
    )
    .default([]),
  // Posters picked over the default one. Also newer than the first exports.
  customPosters: z
    .array(
      z.object({
        type: z.enum(['movie', 'tv']),
        tmdbId: z.number(),
        poster: z.string(),
      }),
    )
    .default([]),
})

export type UserDataExport = z.infer<typeof UserDataExportSchema>
