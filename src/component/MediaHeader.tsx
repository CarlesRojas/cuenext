import { CombinedRating } from '#/component/CombinedRating'
import { MovieActions } from '#/component/MovieActions'
import { ProgressiveImage } from '#/component/ProgressiveImage'
import { ShowActions } from '#/component/ShowActions'
import { ShowMore } from '#/component/ui/show-more'
import { useCustomPoster } from '#/hooks/useCustomPoster'
import { useTitleReviews } from '#/hooks/useTitleReviews'
import { cn } from '#/lib/cn'
import type { MediaType } from '#/type/media'
import type { TmdbMovieExtras, TmdbTvExtras } from '#/type/tmdb'
import { faClapperboard, faTv } from '@fortawesome/free-solid-svg-icons'
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome'

interface MediaPreviewData {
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

interface MediaHeaderProps {
  media: MediaType
  tmdbId: number
  preview?: MediaPreviewData
  movie?: TmdbMovieExtras
  show?: TmdbTvExtras
  isLoading: boolean
}

function formatDate(date?: string) {
  if (!date) return undefined
  return new Date(date).toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' })
}

function formatRuntime(runtime?: number | null) {
  if (!runtime) return undefined

  const hours = Math.floor(runtime / 60)
  const minutes = runtime % 60

  return [hours > 0 && `${hours}h`, minutes > 0 && `${minutes}min`].filter(Boolean).join(' ')
}

function getMovieFacts({ release_date, runtime, credits }: TmdbMovieExtras) {
  const directors = credits?.crew.filter(member => member.job === 'Director').map(member => member.name)

  return [formatDate(release_date), directors?.join(', '), formatRuntime(runtime)]
}

function getShowFacts({ first_air_date, number_of_seasons, seasons }: TmdbTvExtras) {
  const numberOfSeasons = seasons?.filter(season => season.season_number !== 0).length || number_of_seasons

  return [
    formatDate(first_air_date),
    numberOfSeasons ? `${numberOfSeasons} Season${numberOfSeasons > 1 ? 's' : ''}` : undefined,
  ]
}

function getStatus(movie?: TmdbMovieExtras, show?: TmdbTvExtras) {
  if (movie) {
    const isReleased = !movie.release_date || new Date(movie.release_date) <= new Date()

    return isReleased
      ? { text: 'released', className: 'bg-green-500/10 text-green-400/80' }
      : { text: 'coming soon', className: 'bg-blue-500/10 text-blue-400/80' }
  }

  if (!show?.status) return undefined

  return ['ended', 'canceled'].includes(show.status.toLowerCase())
    ? { text: show.status, className: 'bg-red-500/10 text-red-400/80' }
    : { text: show.status, className: 'bg-green-500/10 text-green-400/80' }
}

// The top of a title. It measures the same with any title, before and after its data arrives, so
// nothing in it or below it moves while it loads:
// - The name sits on its last line and grows up, over the image.
// - The facts and the genres never wrap, on narrow screens they scroll sideways.
// - The overview and the genres share a space with room for a collapsed overview.
export function MediaHeader({ media, tmdbId, preview, movie, show, isLoading }: MediaHeaderProps) {
  const customPoster = useCustomPoster(media, tmdbId)

  // The rating and the buttons read it too. Asking here has it on its way before they are drawn.
  useTitleReviews(media, tmdbId)

  const details = movie ?? show
  const title = movie?.title ?? show?.name ?? preview?.title
  const poster = details ? details.poster_path : preview?.poster
  const backdrop = details ? details.backdrop_path : preview?.backdrop
  const hasImage = !!(backdrop || customPoster || poster)

  const facts = movie ? getMovieFacts(movie) : show ? getShowFacts(show) : []
  const status = getStatus(movie, show)
  const genres = details?.genres ?? []

  return (
    <div className="flex h-fit w-full flex-col">
      <section
        className={cn(
          'absolute inset-0 max-h-[40dvh] min-h-[40dvh] max-w-dvw min-w-dvw overflow-hidden',
          'md:aspect-video md:max-h-[50dvh] md:min-h-[30dvh]',
        )}
        style={{ maskImage: 'linear-gradient(to bottom, black 30%, transparent)' }}
      >
        {hasImage && (
          <>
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
          </>
        )}

        {!hasImage && !isLoading && (
          <div className="md:pl-aside sidebar-collapsed:md:pl-aside-collapsed flex size-full items-center justify-center bg-neutral-800">
            <FontAwesomeIcon icon={media === 'movie' ? faClapperboard : faTv} size="6x" className="opacity-20" />
          </div>
        )}

        <div className="absolute inset-0 size-full bg-radial from-transparent from-40% to-neutral-950 to-90%" />
      </section>

      {/* If these paddings change, change them in the onScroll function in src/routes/media/$media/$tmdbId.tsx */}
      <section
        className={cn(
          'screen-px screen-py z-10 flex flex-col gap-1 pt-[28dvh]',
          'md:pt-[25dvh] lg:pt-[30dvh] xl:pt-[35dvh]',
        )}
      >
        <div className="flex h-9 flex-col justify-end md:h-10 lg:h-12">
          {title ? (
            <h1 className="text-3xl font-extrabold tracking-tight text-white md:text-4xl lg:text-5xl">{title}</h1>
          ) : (
            isLoading && <div className="h-4/5 w-3/5 max-w-md animate-pulse rounded-xl bg-neutral-800" />
          )}
        </div>

        <div className="flex h-5.5 items-center">
          {isLoading ? (
            <div className="h-4 w-1/2 max-w-xs animate-pulse rounded-lg bg-neutral-800" />
          ) : (
            <p className="no-scrollbar touch-manipulation overflow-x-auto leading-snug font-medium tracking-wide whitespace-nowrap text-white/60">
              {facts.filter(Boolean).join(' • ')}
            </p>
          )}
        </div>

        <div className="mb-2 flex min-h-11 w-full max-w-3xl items-start justify-between gap-2 max-[24rem]:gap-1">
          {isLoading && (
            <>
              <div className="mt-1.5 h-5 w-24 animate-pulse rounded-lg bg-neutral-800" />
              <div className="h-11 w-44 animate-pulse rounded-full bg-neutral-800" />
            </>
          )}

          {details && (
            <>
              <CombinedRating
                type={media}
                tmdbId={tmdbId}
                tmdbAverage={details.vote_average}
                tmdbCount={details.vote_count}
              />

              <div className="ml-auto flex w-fit flex-row-reverse flex-wrap gap-2 max-[24rem]:gap-1">
                {movie && <MovieActions movie={movie} />}
                {show && <ShowActions show={show} />}
              </div>
            </>
          )}
        </div>

        <div className="flex min-h-27 w-full flex-col gap-3">
          {isLoading && (
            <div className="flex max-w-3xl flex-col gap-2 pt-1">
              <div className="h-4 w-full animate-pulse rounded-lg bg-neutral-800" />
              <div className="h-4 w-4/5 animate-pulse rounded-lg bg-neutral-800" />
            </div>
          )}

          {details?.overview && <ShowMore lines={2} text={details.overview} containerClassName="max-w-3xl" />}

          {details && !details.overview && (
            <p className="font-medium tracking-wide text-white/40">No overview available.</p>
          )}

          {(status || genres.length > 0) && (
            <div className="no-scrollbar flex touch-manipulation gap-1 overflow-x-auto **:touch-manipulation lg:flex-wrap">
              {status && (
                <p
                  className={cn(
                    'w-fit rounded-full px-2 text-xs leading-6 font-medium tracking-wide text-nowrap capitalize backdrop-blur-md',
                    status.className,
                  )}
                >
                  {status.text}
                </p>
              )}

              {genres.map(genre => (
                <p
                  key={genre.id}
                  className="w-fit rounded-full bg-white/10 px-2 text-xs leading-6 font-medium tracking-wide text-nowrap text-white/80 backdrop-blur-md"
                >
                  {genre.name}
                </p>
              ))}
            </div>
          )}
        </div>
      </section>
    </div>
  )
}
