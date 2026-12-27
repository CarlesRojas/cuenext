import { api } from '#/../convex/_generated/api'
import { useIsSignedIn } from '#/hooks/useIsSignedIn'
import type { MediaType } from '#/type/media'
import { convexQuery } from '@convex-dev/react-query'
import { useQuery } from '@tanstack/react-query'

// Every rating the signed-in user has given, keyed by title. Poster grids can hold dozens
// of covers, so they all read their rating from this one shared subscription rather than
// each opening its own.
export function useMyRating(type: MediaType, tmdbId: number) {
  const isSignedIn = useIsSignedIn()

  const { data } = useQuery({
    ...convexQuery(api.reviews.getMyRatings, {}),
    enabled: isSignedIn,
    // Selecting it means a cover is only drawn again when its own rating changes
    select: ratings => ratings.find(rating => rating.type === type && rating.tmdbId === tmdbId)?.rating ?? null,
  })

  return data ?? null
}
