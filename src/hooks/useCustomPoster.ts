import { api } from '#/../convex/_generated/api'
import { useIsSignedIn } from '#/hooks/useIsSignedIn'
import type { MediaType } from '#/type/media'
import { convexQuery } from '@convex-dev/react-query'
import { useQuery } from '@tanstack/react-query'

// The cover the signed-in user picked for a title, or null when they kept the default.
// Every cover on screen reads it from one shared subscription, like useMyRatings. Put it
// first in the image paths, so the default stays as the fallback if TMDB drops the file.
export function useCustomPoster(type: MediaType | undefined, tmdbId: number | undefined) {
  const isSignedIn = useIsSignedIn()

  const { data } = useQuery({
    ...convexQuery(api.customPoster.getMyCustomPosters, {}),
    enabled: isSignedIn,
    select: posters => posters.find(custom => custom.type === type && custom.tmdbId === tmdbId)?.poster ?? null,
  })

  return data ?? null
}
