export type TvSectionItemMinimal = {
  showTmdbId: number
  seasonNumber: number
  episodeNumber: number
  name: string
  poster?: string | null
  backdrop?: string | null
}

export type TvSectionItem = {
  id: string
  showTmdbId: number
  lastWatchedAt: number | null
  manuallyStopped: boolean
  seasonNumber: number
  episodeNumber: number
  numberOfSeasons: number
  followedAt?: number
  watchedPercentage: number
  status: string
  name: string
  poster?: string | null
  backdrop?: string | null

  // To know the next episode before the server answers
  seasonEpisodeCounts?: number[]
  seasonFirstEpisodeIndex?: number[]
}

export type MovieSectionItem = {
  tmdbId: number
  watchedAt?: number | null
  followedAt?: number
  name: string
  poster?: string | null
  backdrop?: string | null
  releaseDate: number
}
