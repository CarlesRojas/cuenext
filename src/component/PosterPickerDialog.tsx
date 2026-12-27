import { api } from '#/../convex/_generated/api'
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '#/component/ui/dialog'
import { useCustomPoster } from '#/hooks/useCustomPoster'
import { cn } from '#/lib/cn'
import { getTmdbImageUrl } from '#/lib/tmdbImage'
import type { MediaType } from '#/type/media'
import { convexAction } from '@convex-dev/react-query'
import { useQuery } from '@tanstack/react-query'
import type { OptimisticLocalStore } from 'convex/browser'
import { useMutation as useDbMutation } from 'convex/react'
import type { FunctionArgs } from 'convex/server'
import { toast } from 'sonner'

// Every cover on screen changes at once, before the server answers
function optimisticSetCustomPoster(
  store: OptimisticLocalStore,
  poster: FunctionArgs<typeof api.customPoster.setCustomPoster>,
) {
  const posters = store.getQuery(api.customPoster.getMyCustomPosters, {})
  if (!posters) return

  store.setQuery(api.customPoster.getMyCustomPosters, {}, [
    ...posters.filter(other => other.type !== poster.type || other.tmdbId !== poster.tmdbId),
    poster,
  ])
}

interface PosterPickerDialogProps {
  type: MediaType
  tmdbId: number
  title: string
  defaultPoster?: string | null
  open: boolean
  onOpenChange: (open: boolean) => void
}

// The posters TMDB has for the title, without the translated ones. Picking one saves it for
// this user only and closes the dialog.
export function PosterPickerDialog({
  type,
  tmdbId,
  title,
  defaultPoster,
  open,
  onOpenChange,
}: PosterPickerDialogProps) {
  const currentPoster = useCustomPoster(type, tmdbId) ?? defaultPoster
  const setCustomPoster = useDbMutation(api.customPoster.setCustomPoster).withOptimisticUpdate(
    optimisticSetCustomPoster,
  )

  const { data, isPending, isError } = useQuery({
    ...convexAction(api.tmdb.getPosters, { type, tmdbId }),
    // Refreshed on every open (the server caches it), so a list saved in this browser never
    // outlives a change in which posters are offered.
    staleTime: 0,
    enabled: open,
  })

  // The poster in use and the default one are always offered, whatever their language.
  const pinned = [...new Set([currentPoster, defaultPoster])].filter(
    (poster): poster is string => !!poster && !data?.includes(poster),
  )
  const posters = data && [...pinned, ...data]

  const onPick = (poster: string) => {
    onOpenChange(false)
    setCustomPoster({ type, tmdbId, poster }).catch(() =>
      toast.error('The poster could not be saved. Please try again.'),
    )
  }

  const message = isError ? 'The posters could not be loaded.' : posters?.length === 0 ? 'No posters available.' : null

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        className="h-[min(85dvh,48rem)] grid-rows-[auto_minmax(0,1fr)] sm:max-w-3xl"
        aria-describedby={undefined}
        onOpenAutoFocus={event => event.preventDefault()}
      >
        <DialogHeader>
          <DialogTitle className="leading-6">{`Choose a poster for ${title}`}</DialogTitle>
        </DialogHeader>

        {message ? (
          <p className="py-8 text-center text-sm text-neutral-400">{message}</p>
        ) : (
          <div className="scroll-container -m-2 p-2">
            <div className="grid grid-cols-3 gap-3 sm:grid-cols-4 md:grid-cols-5">
              {isPending &&
                Array.from({ length: 10 }).map((_, index) => (
                  <div key={index} className="aspect-2/3 animate-pulse rounded-xl bg-neutral-700" />
                ))}

              {posters?.map((poster, index) => (
                <button
                  key={poster}
                  type="button"
                  aria-label={`Poster ${index + 1}`}
                  aria-pressed={poster === currentPoster}
                  onClick={() => onPick(poster)}
                  className={cn(
                    'relative aspect-2/3 cursor-pointer overflow-hidden rounded-xl border border-neutral-500/40 bg-neutral-900 outline-none',
                    'hover:ring-2 hover:ring-white/50 focus-visible:ring-2 focus-visible:ring-white',
                    poster === currentPoster && 'ring-2 ring-sky-500 hover:ring-sky-500',
                  )}
                >
                  <img
                    src={getTmdbImageUrl(poster, 'w185')}
                    alt=""
                    loading="lazy"
                    className="size-full object-cover select-none"
                  />
                </button>
              ))}
            </div>
          </div>
        )}
      </DialogContent>
    </Dialog>
  )
}
