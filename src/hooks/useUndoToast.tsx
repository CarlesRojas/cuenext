import { api } from '#/../convex/_generated/api'
import { Button } from '#/component/ui/button'
import type { IconDefinition } from '@fortawesome/free-solid-svg-icons'
import {
  faBookmark,
  faCircleXmark,
  faEye,
  faEyeSlash,
  faMinus,
  faPlay,
  faSpinner,
  faStop,
  faUndo,
} from '@fortawesome/free-solid-svg-icons'
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome'
import { useAction, useMutation } from 'convex/react'
import type { ReactNode } from 'react'
import { createContext, useContext, useRef } from 'react'
import { toast } from 'sonner'
import type { UndoSnapshot } from '../../convex/lib/undo'

export type ToastActionType =
  | 'follow'
  | 'unfollow'
  | 'watch'
  | 'unwatch'
  | 'watchMultiple'
  | 'unwatchMultiple'
  | 'stop'
  | 'unstop'

interface UndoableAction {
  title: string
  actionType: ToastActionType
  // Actions sharing a key are undone newest first.
  idKey: string
  // Settles with the action itself, so a toast can be shown, and its Undo pressed, before the
  // server has answered. `undo` is null when the action changed nothing. `actionType`
  // replaces the initial one when only the server knows what the action ended up doing.
  action: Promise<{ undo: UndoSnapshot | null; actionType?: ToastActionType }>
}

interface UndoEntry extends UndoableAction {
  toastId: string
  isVisible: boolean
  isSettled: boolean
  isUndoing: boolean
}

interface ToastContextType {
  showUndoToast: (undoableAction: UndoableAction) => void
}

const ToastContext = createContext<ToastContextType | undefined>(undefined)

const ACTION_TOASTS: Record<
  ToastActionType,
  { icon: IconDefinition; iconClass: string; message: (title: string) => string }
> = {
  follow: { icon: faBookmark, iconClass: 'text-sky-500', message: title => `Tracked ${title}` },
  unfollow: { icon: faMinus, iconClass: 'text-red-400', message: title => `Untracked ${title}` },
  watch: { icon: faEye, iconClass: 'text-sky-500', message: title => `Watched ${title}` },
  unwatch: { icon: faEyeSlash, iconClass: 'text-red-400', message: title => `Unwatched ${title}` },
  watchMultiple: {
    icon: faEye,
    iconClass: 'text-sky-500',
    message: title => `Watched multiple episodes of ${title}`,
  },
  unwatchMultiple: {
    icon: faEyeSlash,
    iconClass: 'text-red-400',
    message: title => `Unwatched multiple episodes of ${title}`,
  },
  stop: { icon: faStop, iconClass: 'text-red-400', message: title => `Stopped watching ${title}` },
  unstop: { icon: faPlay, iconClass: 'text-sky-500', message: title => `Resumed watching ${title}` },
}

const ERROR_TOAST_DURATION = 10 * 1000

let toastCount = 0
const createToastId = () => `undo-${++toastCount}`

interface ToastOptions {
  id: string
  icon: IconDefinition
  iconClass: string
  message: string
  spin?: boolean
  button?: { text: string; onClick: () => void }
  duration?: number
  onClose?: () => void
}

function showToast({ id, icon, iconClass, message, spin, button, duration, onClose }: ToastOptions) {
  toast(
    <div className="flex w-full items-center gap-2">
      <FontAwesomeIcon icon={icon} spin={spin} className={`size-4 min-h-4 min-w-4 ${iconClass}`} />
      <span className="line-clamp-2 leading-5">{message}</span>
    </div>,
    // Sonner merges these into the toast that already has this id, so every option is always
    // passed: one left out would keep its previous value.
    {
      id,
      duration,
      onAutoClose: onClose,
      onDismiss: onClose,
      action: button && (
        <Button className="place-self-end" onClick={button.onClick}>
          <FontAwesomeIcon icon={faUndo} className="size-4" />
          {button.text}
        </Button>
      ),
    },
  )
}

const showErrorToast = (message: string, button?: ToastOptions['button']) => {
  const id = createToastId()

  showToast({
    id,
    icon: faCircleXmark,
    iconClass: 'text-red-400',
    message,
    duration: ERROR_TOAST_DURATION,
    button: button && {
      ...button,
      onClick: () => {
        toast.dismiss(id)
        button.onClick()
      },
    },
  })
}

interface ToastProviderProps {
  children: ReactNode
}

// Owns the whole undo, so it works no matter what happened to the card or the screen that
// started the action.
export function ToastProvider({ children }: ToastProviderProps) {
  const undoAction = useMutation(api.undo.undoAction)
  const updateNextEpisode = useAction(api.nextEpisode.updateNextEpisode)

  // The actions on each title that can still be undone, oldest first. Only the newest one is
  // on screen; undoing it brings back the one before.
  const entriesByKey = useRef(new Map<string, UndoEntry[]>())

  const removeEntry = (entry: UndoEntry) => {
    const entries = entriesByKey.current.get(entry.idKey) ?? []
    entriesByKey.current.set(
      entry.idKey,
      entries.filter(other => other !== entry),
    )
  }

  // Once an undo doesn't go through, the hidden actions before it are out of reach. Left
  // behind, they would pop up after some unrelated undo later on.
  const removeHiddenEntries = (idKey: string) => {
    const entries = entriesByKey.current.get(idKey) ?? []
    entriesByKey.current.set(
      idKey,
      entries.filter(entry => entry.isVisible),
    )
  }

  const showEntry = (entry: UndoEntry) => {
    entry.isVisible = true

    const { icon, iconClass, message } = ACTION_TOASTS[entry.actionType]

    showToast({
      id: entry.toastId,
      icon,
      iconClass,
      message: message(entry.title),
      // On a slow network the toast waits for the action, then stays its usual time.
      duration: entry.isSettled ? undefined : Infinity,
      button: { text: 'Undo', onClick: () => undo(entry) },
      // Expired or swiped away. A toast replaced by a newer one is no longer visible here and
      // keeps its entry.
      onClose: () => {
        if (!entry.isVisible) return
        entry.isVisible = false
        entriesByKey.current.delete(entry.idKey)
      },
    })
  }

  const hideEntry = (entry: UndoEntry) => {
    entry.isVisible = false
    toast.dismiss(entry.toastId)
  }

  const showNewestEntry = (idKey: string) => {
    const newest = entriesByKey.current.get(idKey)?.at(-1)
    if (!newest || newest.isVisible) return

    // The previous toast may still be animating out, and would take a reused id with it.
    newest.toastId = createToastId()
    showEntry(newest)
  }

  const undo = async (entry: UndoEntry) => {
    if (entry.isUndoing) return

    entry.isUndoing = true
    entry.isVisible = false
    removeEntry(entry)

    showToast({
      id: entry.toastId,
      icon: faSpinner,
      iconClass: 'text-sky-500',
      spin: true,
      message: `Undoing ${entry.title}...`,
      duration: Infinity,
    })

    try {
      const { undo: snapshot } = await entry.action.catch(() => ({ undo: null }))
      const result = snapshot && (await undoAction({ snapshot }))

      toast.dismiss(entry.toastId)

      if (result?.status === 'conflict') {
        removeHiddenEntries(entry.idKey)
        showErrorToast(`Couldn't undo, ${entry.title} has changed since`)
        return
      }

      showNewestEntry(entry.idKey)

      if (snapshot && result?.needsNextEpisode)
        await updateNextEpisode({ tmdbId: snapshot.tmdbId }).catch(error =>
          console.error('Failed to update the next episode:', snapshot.tmdbId, error),
        )
    } catch (error) {
      console.error('Failed to undo:', error)

      toast.dismiss(entry.toastId)
      removeHiddenEntries(entry.idKey)
      entry.isUndoing = false
      entry.toastId = createToastId()
      showErrorToast(`Couldn't undo ${entry.title}`, { text: 'Retry', onClick: () => undo(entry) })
    }
  }

  const discardEntry = (entry: UndoEntry) => {
    removeEntry(entry)
    if (entry.isUndoing) return

    if (entry.isVisible) hideEntry(entry)
    showNewestEntry(entry.idKey)
  }

  const showUndoToast = (undoableAction: UndoableAction) => {
    const entry: UndoEntry = {
      ...undoableAction,
      toastId: createToastId(),
      isVisible: false,
      isSettled: false,
      isUndoing: false,
    }

    const entries = entriesByKey.current.get(entry.idKey) ?? []
    const previous = entries.at(-1)
    if (previous?.isVisible) hideEntry(previous)

    entriesByKey.current.set(entry.idKey, [...entries, entry])
    showEntry(entry)

    entry.action.then(
      ({ undo: snapshot, actionType }) => {
        if (!snapshot) return discardEntry(entry)

        entry.isSettled = true
        if (actionType) entry.actionType = actionType
        if (entry.isVisible) showEntry(entry)
      },
      error => {
        console.error('Failed to save the action:', error)

        discardEntry(entry)
        showErrorToast(`Couldn't update ${entry.title}`)
      },
    )
  }

  return <ToastContext.Provider value={{ showUndoToast }}>{children}</ToastContext.Provider>
}

export function useUndoToast() {
  const context = useContext(ToastContext)

  if (context === undefined) throw new Error('useUndoToast must be used within a ToastProvider')

  return context
}
