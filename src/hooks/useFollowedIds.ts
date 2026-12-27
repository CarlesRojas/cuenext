import { api } from '#/../convex/_generated/api'
import { useIsSignedIn } from '#/hooks/useIsSignedIn'
import { convexQuery } from '@convex-dev/react-query'
import { useQuery } from '@tanstack/react-query'
import { useMemo } from 'react'

// Loads the user's followed tmdbIds for a type with a single query. All cards of the
// same type call this with identical args, so react-query dedupes them into one shared
// subscription instead of one checkIsFollowed lookup per card.
export function useFollowedIds(type: 'movie' | 'tv') {
  const isSignedIn = useIsSignedIn()

  const { data, isLoading } = useQuery({
    ...convexQuery(api.library.listFollowedIds, { type }),
    enabled: isSignedIn,
  })

  const followedIds = useMemo(() => new Set(data ?? []), [data])

  return { followedIds, isFollowedLoading: isLoading }
}
