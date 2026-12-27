import { api } from '#/../convex/_generated/api'
import type { ToastActionType } from '#/hooks/useUndoToast'
import { useUndoToast } from '#/hooks/useUndoToast'
import type { MediaType } from '#/type/media'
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
// it fails. The screen has nothing to wait for either: the mutation updates it optimistically.
export function useUndoableAction() {
  const { showUndoToast } = useUndoToast()
  const updateNextEpisode = useAction(api.nextEpisode.updateNextEpisode)

  return ({ type, tmdbId, title, actionType, action }: RunOptions) => {
    showUndoToast({ title, actionType, idKey: `${type}-${tmdbId}`, action })

    action
      .then(async ({ nextEpisodeRecomputed = true }) => {
        if (!nextEpisodeRecomputed) await updateNextEpisode({ tmdbId })
      })
      .catch(error => console.error('Failed to update title:', tmdbId, error))
  }
}
