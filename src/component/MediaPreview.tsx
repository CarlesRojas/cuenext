import { ProgressiveImage } from '#/component/ProgressiveImage'
import { useCustomPoster } from '#/hooks/useCustomPoster'
import { cn } from '#/lib/cn'
import type { MediaType } from '#/type/media'

export interface MediaPreviewData {
  title: string
  poster?: string | null
  backdrop?: string | null
}

declare module '@tanstack/react-router' {
  interface HistoryState {
    // What the cover that was pressed already knows about its title
    mediaPreview?: MediaPreviewData
  }
}

interface MediaPreviewProps extends MediaPreviewData {
  media: MediaType
  tmdbId: number
}

// The top of ShowDetails and MovieDetails with what is known before their data arrives, in the
// same place, so opening a title changes the screen at once.
export function MediaPreview({ media, tmdbId, title, poster, backdrop }: MediaPreviewProps) {
  const customPoster = useCustomPoster(media, tmdbId)
  const hasImage = !!(backdrop || customPoster || poster)

  return (
    <div className="flex h-fit w-full flex-col gap-8">
      {hasImage && (
        <section
          className={cn(
            'absolute inset-0 max-h-[40dvh] min-h-[40dvh] max-w-dvw min-w-dvw overflow-hidden',
            'md:aspect-video md:max-h-[50dvh] md:min-h-[30dvh]',
          )}
          style={{ maskImage: 'linear-gradient(to bottom, black 30%, transparent)' }}
        >
          <ProgressiveImage
            paths={[backdrop, customPoster, poster]}
            className="h-full max-h-full w-full max-w-full object-cover object-center"
            alt={title}
            minSize="w342"
          />

          <div
            className="absolute inset-0 size-full backdrop-blur"
            style={{ maskImage: 'linear-gradient(to bottom, transparent 30%, black)' }}
          />

          <div className="absolute inset-0 size-full bg-radial from-transparent from-40% to-neutral-950 to-90%" />
        </section>
      )}

      <section
        className={cn(
          'screen-px screen-py z-10 flex flex-col gap-1 pt-[28dvh]',
          'md:pt-[25dvh] lg:pt-[30dvh] xl:pt-[35dvh]',
          !hasImage && 'pt-23!',
        )}
      >
        <h1 className="text-3xl font-extrabold tracking-tight text-white md:text-4xl lg:text-5xl">{title}</h1>

        {/* The date, the rating and the buttons, with the height they will have */}
        <div className="h-18 w-full max-w-3xl animate-pulse rounded-[22px] bg-neutral-800/60" />
      </section>
    </div>
  )
}
