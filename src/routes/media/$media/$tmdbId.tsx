import BackButton from '#/component/BackButton'
import { Cast } from '#/component/Cast'
import { MediaHeader } from '#/component/MediaHeader'
import { Recommendations } from '#/component/Recommendations'
import { Reviews } from '#/component/Reviews'
import { ShowSeasons } from '#/component/ShowSeasons'
import { Videos } from '#/component/Videos'
import { WatchProviders } from '#/component/WatchProviders'
import { movieExtrasQuery, showExtrasQuery, useMediaExtras } from '#/hooks/useMediaExtras'
import { useWindowSize } from '#/hooks/useWindowSize'
import { cn } from '#/lib/cn'
import type { MediaType } from '#/type/media'
import { createFileRoute, useLocation } from '@tanstack/react-router'
import { useEffect, useState } from 'react'

export const Route = createFileRoute('/media/$media/$tmdbId')({
  component: RouteComponent,

  // Not awaited: the screen opens at once and the request is already on its way, since the
  // finger touched the link
  loader: ({ context: { queryClient }, params: { media, tmdbId } }) => {
    if (media === 'movie') queryClient.prefetchQuery(movieExtrasQuery(Number(tmdbId)))
    else queryClient.prefetchQuery(showExtrasQuery(Number(tmdbId)))
  },
})

function RouteComponent() {
  const { tmdbId, media } = Route.useParams()
  const tmdbIdNumber = Number(tmdbId)

  const [showHeader, setShowHeader] = useState(false)
  const { width } = useWindowSize()
  const isMobile = width < 768

  const { movie, show } = useMediaExtras(media as MediaType, tmdbIdNumber)

  const displayName = media === 'movie' ? movie.data?.title : show.data?.name

  const preview = useLocation({ select: location => location.state.mediaPreview })
  const isLoading = media === 'movie' ? movie.isLoading : show.isLoading

  useEffect(() => {
    const scrollContainer = document.getElementById('scroll-container')
    if (!scrollContainer) return

    const onScroll = () => {
      const scrollY = scrollContainer.scrollTop

      // Same as the padding-top on the MediaHeader component
      let multiplier = 0.28
      if (width >= 1280) multiplier = 0.35
      else if (width >= 1024) multiplier = 0.3
      else if (width >= 768) multiplier = 0.25

      const triggerHeight = scrollContainer.clientHeight * multiplier
      setShowHeader(scrollY > triggerHeight)
    }

    scrollContainer.addEventListener('scroll', onScroll, { passive: true })

    return () => {
      scrollContainer.removeEventListener('scroll', onScroll)
    }
  }, [width])

  return (
    <div className="relative flex w-full flex-col">
      <header
        className={cn(
          'screen-px screen-py pointer-events-none fixed top-0 right-0 left-0 z-40 w-full pb-8 opacity-0 backdrop-blur-md transition-[opacity,padding]',
          isMobile && '-top-14',
          showHeader && 'pointer-events-auto opacity-100',
        )}
        style={{
          maskImage: isMobile
            ? 'linear-gradient(to bottom, black 80%, transparent)'
            : 'linear-gradient(to bottom, black 70%, transparent)',
        }}
      >
        <div className="relative flex w-full items-baseline gap-4">
          <BackButton disabled />

          <h1 className="line-clamp-2 text-3xl leading-8 font-extrabold tracking-tight text-white md:text-4xl md:leading-10">
            {displayName}
          </h1>
        </div>
      </header>

      <header className="md:left-aside sidebar-collapsed:md:left-aside-collapsed duration-slow fixed top-4 left-4 z-50 w-fit rounded-full transition-[left] md:top-8">
        <BackButton />
      </header>

      <div key={`${media}-${tmdbId}`} className="mb-16 flex w-full flex-col gap-2">
        <MediaHeader
          media={media as MediaType}
          tmdbId={tmdbIdNumber}
          preview={preview}
          movie={movie.data}
          show={show.data}
          isLoading={isLoading}
        />

        {media === 'tv' && (isLoading || show.data) && <ShowSeasons showId={tmdbIdNumber} show={show.data} />}

        {/* Nothing is drawn below something that can still change its height, so no section moves once
            it is on screen. What waits here would be past the bottom of it anyway. */}
        {(media === 'movie' || !isLoading) && (
          <>
            <WatchProviders
              tmdbId={tmdbIdNumber}
              media={media as MediaType}
              releaseDate={media === 'movie' ? movie.data?.release_date : show.data?.first_air_date}
            />

            <Cast tmdbId={tmdbIdNumber} media={media as MediaType} />
          </>
        )}

        {!isLoading && (
          <>
            <Videos tmdbId={tmdbIdNumber} media={media as MediaType} />
            <Reviews
              tmdbId={tmdbIdNumber}
              media={media as MediaType}
              title={displayName ?? ''}
              poster={media === 'movie' ? movie.data?.poster_path : show.data?.poster_path}
              backdrop={media === 'movie' ? movie.data?.backdrop_path : show.data?.backdrop_path}
            />
            <Recommendations tmdbId={tmdbIdNumber} media={media as MediaType} />
          </>
        )}
      </div>
    </div>
  )
}
