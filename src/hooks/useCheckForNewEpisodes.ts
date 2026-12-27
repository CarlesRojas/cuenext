import type { TvSectionItem } from '#/type/section'
import { useClerk } from '@clerk/tanstack-react-start'
import { useAction } from 'convex/react'
import { useEffect, useRef } from 'react'
import { useLocalStorage } from 'usehooks-ts'
import { api } from '../../convex/_generated/api'

interface Props {
  waitingForEpisodes?: TvSectionItem[]
}
const useCheckForNewEpisodes = ({ waitingForEpisodes }: Props) => {
  const { isSignedIn } = useClerk()

  const isCheckingRef = useRef(false)

  const refreshNextEpisodes = useAction(api.nextEpisode.refreshNextEpisodes)
  const [lastCheckedAt, setLastCheckedAt] = useLocalStorage<string | null>(
    'CUENEXT_LAST_CHECK_FOR_NEW_EPISODES_AT',
    null,
  )

  useEffect(() => {
    if (isCheckingRef.current || !isSignedIn || !waitingForEpisodes || waitingForEpisodes.length === 0) return

    const anHourAgo = new Date()
    anHourAgo.setHours(anHourAgo.getHours() - 1)
    const lastCheckedDate = lastCheckedAt ? new Date(lastCheckedAt) : null
    if (lastCheckedDate && lastCheckedDate > anHourAgo) return
    isCheckingRef.current = true

    setLastCheckedAt(new Date().toISOString())

    refreshNextEpisodes({ tmdbIds: waitingForEpisodes.map(item => item.showTmdbId) })
      .catch(error => console.error('Failed to check for new episodes:', error))
      .finally(() => {
        isCheckingRef.current = false
      })
  }, [waitingForEpisodes, lastCheckedAt, isSignedIn])
}

export default useCheckForNewEpisodes
