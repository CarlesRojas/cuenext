import { api } from '#/../convex/_generated/api'
import type { ToastActionType } from '#/hooks/useUndoToast'
import { useUndoToast } from '#/hooks/useUndoToast'
import type { MediaType } from '#/type/media'
import { useMutation } from '@tanstack/react-query'
import { useAction } from 'convex/react'
import type { UndoSnapshot } from '../../convex/lib/undo'

interface RunOptions {
  type: MediaType
  tmdbId: number
  title: string
  actionType: ToastActionType
  action: Promise<{ undo: UndoSnapshot | null; actionType?: ToastActionType; nextEpisodeRecomputed?: boolean }>
}

// Every action with an Undo toast goes through here. The toast follows the action alone: the
// next episode refresh depends on TMDB, so it neither delays the Undo nor takes it away when
// it fails. `isPending` covers both, so a card stays busy until its next episode is right.
export function useUndoableAction() {
  const { showUndoToast } = useUndoToast()
  const updateNextEpisode = useAction(api.nextEpisode.updateNextEpisode)

  const { mutate, isPending } = useMutation({
    // The action is already on its way, and Convex holds it while offline by itself.
    networkMode: 'always',
    mutationFn: async ({ tmdbId, action }: RunOptions) => {
      const { nextEpisodeRecomputed = true } = await action
      if (!nextEpisodeRecomputed) await updateNextEpisode({ tmdbId })
    },
    onError: (error, { tmdbId }) => console.error('Failed to update title:', tmdbId, error),
  })

  const run = (options: RunOptions) => {
    const { type, tmdbId, title, actionType, action } = options

    showUndoToast({ title, actionType, idKey: `${type}-${tmdbId}`, action })
    mutate(options)
  }

  return { run, isPending }
}
