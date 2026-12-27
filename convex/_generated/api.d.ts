/* eslint-disable */
/**
 * Generated `api` utility.
 *
 * THIS CODE IS AUTOMATICALLY GENERATED.
 *
 * To regenerate, run `npx convex dev`.
 * @module
 */

import type * as crons from "../crons.js";
import type * as customPoster from "../customPoster.js";
import type * as episodeInfo from "../episodeInfo.js";
import type * as http from "../http.js";
import type * as lib_nextEpisodeCompute from "../lib/nextEpisodeCompute.js";
import type * as lib_reviewWrite from "../lib/reviewWrite.js";
import type * as lib_selectPosters from "../lib/selectPosters.js";
import type * as lib_sections from "../lib/sections.js";
import type * as lib_statsDelta from "../lib/statsDelta.js";
import type * as lib_tmdbClient from "../lib/tmdbClient.js";
import type * as lib_undo from "../lib/undo.js";
import type * as lib_userShows from "../lib/userShows.js";
import type * as lib_watchWrite from "../lib/watchWrite.js";
import type * as library from "../library.js";
import type * as media from "../media.js";
import type * as movieInfo from "../movieInfo.js";
import type * as nextEpisode from "../nextEpisode.js";
import type * as requireUser from "../requireUser.js";
import type * as reviews from "../reviews.js";
import type * as showInfo from "../showInfo.js";
import type * as stats from "../stats.js";
import type * as stopped from "../stopped.js";
import type * as tmdb from "../tmdb.js";
import type * as tmdbCache from "../tmdbCache.js";
import type * as undo from "../undo.js";
import type * as upcoming from "../upcoming.js";
import type * as userData from "../userData.js";
import type * as watch from "../watch.js";
import type * as watchlist from "../watchlist.js";
import type * as widget from "../widget.js";

import type {
  ApiFromModules,
  FilterApi,
  FunctionReference,
} from "convex/server";

declare const fullApi: ApiFromModules<{
  crons: typeof crons;
  customPoster: typeof customPoster;
  episodeInfo: typeof episodeInfo;
  http: typeof http;
  "lib/nextEpisodeCompute": typeof lib_nextEpisodeCompute;
  "lib/reviewWrite": typeof lib_reviewWrite;
  "lib/selectPosters": typeof lib_selectPosters;
  "lib/sections": typeof lib_sections;
  "lib/statsDelta": typeof lib_statsDelta;
  "lib/tmdbClient": typeof lib_tmdbClient;
  "lib/undo": typeof lib_undo;
  "lib/userShows": typeof lib_userShows;
  "lib/watchWrite": typeof lib_watchWrite;
  library: typeof library;
  media: typeof media;
  movieInfo: typeof movieInfo;
  nextEpisode: typeof nextEpisode;
  requireUser: typeof requireUser;
  reviews: typeof reviews;
  showInfo: typeof showInfo;
  stats: typeof stats;
  stopped: typeof stopped;
  tmdb: typeof tmdb;
  tmdbCache: typeof tmdbCache;
  undo: typeof undo;
  upcoming: typeof upcoming;
  userData: typeof userData;
  watch: typeof watch;
  watchlist: typeof watchlist;
  widget: typeof widget;
}>;

/**
 * A utility for referencing Convex functions in your app's public API.
 *
 * Usage:
 * ```js
 * const myFunctionReference = api.myModule.myFunction;
 * ```
 */
export declare const api: FilterApi<
  typeof fullApi,
  FunctionReference<any, "public">
>;

/**
 * A utility for referencing Convex functions in your app's internal API.
 *
 * Usage:
 * ```js
 * const myFunctionReference = internal.myModule.myFunction;
 * ```
 */
export declare const internal: FilterApi<
  typeof fullApi,
  FunctionReference<any, "internal">
>;

export declare const components: {};
