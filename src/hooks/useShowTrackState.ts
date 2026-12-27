import { api } from '#/../convex/_generated/api'
import { useIsSignedIn } from '#/hooks/useIsSignedIn'
import { convexQuery } from '@convex-dev/react-query'
import { useQuery } from '@tanstack/react-query'
import { useMemo } from 'react'

// Which shows are stopped or finished. Like useFollowedIds, every card shares this single
// subscription instead of looking up its own show.
export function useShowTrackState() {
  const isSignedIn = useIsSignedIn()

  const { data, isLoading } = useQuery({
    ...convexQuery(api.stopped.listShowTrackState, {}),
    enabled: isSignedIn,
  })

  const stoppedIds = useMemo(() => new Set(data?.stoppedIds ?? []), [data])
  const finishedIds = useMemo(() => new Set(data?.finishedIds ?? []), [data])

  return { stoppedIds, finishedIds, isTrackStateLoading: isLoading }
}
