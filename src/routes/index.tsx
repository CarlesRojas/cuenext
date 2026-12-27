import { api } from '#/../convex/_generated/api'
import { PosterCard } from '#/component/PosterCard'
import { Section } from '#/component/Section'
import { SignInPrompt } from '#/component/SignInPrompt'
import { Button } from '#/component/ui/button'
import WatchEpisode from '#/component/WatchEpisode'
import WatchMovie from '#/component/WatchMovie'
import useCheckForNewEpisodes from '#/hooks/useCheckForNewEpisodes'
import { useIsSignedOut } from '#/hooks/useIsSignedIn'
import useSearchParams from '#/hooks/useSearchParams'
import { getSectionCounts, saveSectionCounts } from '#/lib/sectionCounts'
import { UrlParamsSchema } from '#/type/url'
import { SignInButton, useAuth } from '@clerk/tanstack-react-start'
import { convexQuery } from '@convex-dev/react-query'
import { faArrowRight, faCalendarDays, faCompass } from '@fortawesome/free-solid-svg-icons'
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome'
import { useQuery } from '@tanstack/react-query'
import { createFileRoute, Link } from '@tanstack/react-router'
import { useEffect } from 'react'

export const Route = createFileRoute('/')({
  component: App,
  validateSearch: UrlParamsSchema,
})

const MAX_SECTION_ITEMS = 12

interface SectionPlaceholder {
  name: string
  sectionKey: string
  title: string
  defaultCollapsed?: boolean
  hasReleaseDatesLink?: boolean
}

// In the order they are drawn, with the names the server gives them
const TV_SECTIONS: Array<SectionPlaceholder> = [
  { name: 'watchNext', sectionKey: 'tv-watch-next', title: 'Watch next' },
  { name: 'haventStarted', sectionKey: 'tv-havent-started', title: "Haven't started" },
  {
    name: 'waitingForEpisodes',
    sectionKey: 'tv-waiting-for-episodes',
    title: 'Waiting for episodes',
    hasReleaseDatesLink: true,
  },
  { name: 'stoppedWatching', sectionKey: 'tv-stopped-watching', title: 'Stopped watching', defaultCollapsed: true },
  { name: 'finished', sectionKey: 'tv-finished', title: 'Finished', defaultCollapsed: true },
]

const MOVIE_SECTIONS: Array<SectionPlaceholder> = [
  { name: 'watchNext', sectionKey: 'movie-watch-next', title: 'Watch next' },
  { name: 'unreleased', sectionKey: 'movie-not-released', title: 'Not released yet', hasReleaseDatesLink: true },
  { name: 'finished', sectionKey: 'movie-finished', title: 'Finished' },
]

// The sections the user had the last time. The first time only one, which already fills most of the
// screen, because any other would move if the ones above it turn out to be empty.
function SectionPlaceholders({ screen, sections }: { screen: string; sections: Array<SectionPlaceholder> }) {
  const counts = getSectionCounts(screen)
  const visibleSections = counts ? sections.filter(({ name }) => counts[name] > 0) : sections.slice(0, 1)

  return visibleSections.map(({ name, sectionKey, title, defaultCollapsed, hasReleaseDatesLink }) => (
    <Section
      key={sectionKey}
      sectionKey={sectionKey}
      title={title}
      defaultCollapsed={defaultCollapsed}
      below={hasReleaseDatesLink && <div className="h-11" />}
      twoRows
    >
      {Array.from({ length: Math.min(counts?.[name] ?? 10, 10) }, (_, index) => (
        <PosterCard key={index} isLoading />
      ))}
    </Section>
  ))
}

const countTitles = (sections: object) =>
  Object.fromEntries(Object.entries(sections).map(([name, titles]) => [name, titles.length]))

function App() {
  const { isSignedIn } = useAuth()
  const isSignedOut = useIsSignedOut()
  const { media } = useSearchParams()

  const { data: tvSections, isPending: tvSectionsLoading } = useQuery({
    ...convexQuery(api.watchlist.getTvSections, {}),
    enabled: media === 'tv' && !!isSignedIn,
  })

  const { data: movieSections, isPending: movieSectionsLoading } = useQuery({
    ...convexQuery(api.watchlist.getMovieSections, {}),
    enabled: media === 'movie' && !!isSignedIn,
  })

  useEffect(() => {
    if (tvSections) saveSectionCounts('tv', countTitles(tvSections))
  }, [tvSections])

  useEffect(() => {
    if (movieSections) saveSectionCounts('movie', countTitles(movieSections))
  }, [movieSections])

  useCheckForNewEpisodes({ waitingForEpisodes: tvSections?.waitingForEpisodes })

  return (
    <div className="screen-py flex w-full flex-col gap-2">
      <header className="screen-px mb-8">
        <h1 className="text-3xl font-extrabold tracking-tight text-white md:text-4xl">Watchlist</h1>
      </header>

      <SignInPrompt />

      {media === 'tv' ? (
        <div className="flex flex-col gap-6">
          {tvSectionsLoading && !isSignedOut && <SectionPlaceholders screen="tv" sections={TV_SECTIONS} />}

          {tvSections && Object.values(tvSections).every(section => section.length === 0) && (
            <div className="screen-px mb-8 flex flex-col gap-4">
              <span className="font-semibold tracking-wide text-neutral-500">
                Your tracked TV shows will appear here. Start by finding them here:
              </span>

              <SignInButton mode="modal">
                <Button asChild>
                  <Link to="/discover" search={{ media: 'tv' }}>
                    <FontAwesomeIcon icon={faCompass} size="lg" />
                    <span>Find TV Shows</span>
                  </Link>
                </Button>
              </SignInButton>
            </div>
          )}

          {tvSections && tvSections.watchNext.length > 0 && (
            <Section
              sectionKey="tv-watch-next"
              title="Watch next"
              twoRows
              end={
                tvSections.watchNext.length > MAX_SECTION_ITEMS && (
                  <div className="flex h-full w-fit items-center justify-center">
                    <Button asChild>
                      <Link to="/list/$list" params={{ list: 'next' }} search={{ media: 'tv' }}>
                        <FontAwesomeIcon icon={faArrowRight} className="size-4" />
                        <span>View all</span>
                      </Link>
                    </Button>
                  </div>
                )
              }
            >
              {/* Keyed by show so the card stays put and just updates when the next episode takes over. */}
              {tvSections.watchNext.slice(0, MAX_SECTION_ITEMS).map(item => (
                <WatchEpisode key={item.showTmdbId} episode={item} />
              ))}
            </Section>
          )}

          {tvSections && tvSections.haventStarted.length > 0 && (
            <Section
              sectionKey="tv-havent-started"
              title="Haven't started"
              twoRows
              end={
                tvSections.haventStarted.length > MAX_SECTION_ITEMS && (
                  <div className="flex h-full w-fit items-center justify-center">
                    <Button asChild>
                      <Link to="/list/$list" params={{ list: 'unstarted' }} search={{ media: 'tv' }}>
                        <FontAwesomeIcon icon={faArrowRight} className="size-4" />
                        <span>View all</span>
                      </Link>
                    </Button>
                  </div>
                )
              }
            >
              {tvSections.haventStarted.slice(0, MAX_SECTION_ITEMS).map(item => (
                <WatchEpisode key={item.showTmdbId} episode={item} />
              ))}
            </Section>
          )}

          {tvSections && tvSections.waitingForEpisodes.length > 0 && (
            <Section
              sectionKey="tv-waiting-for-episodes"
              title="Waiting for episodes"
              below={
                <Button variant="secondary" asChild>
                  <Link to="/upcoming" search={{ media: 'tv' }}>
                    <FontAwesomeIcon icon={faCalendarDays} className="size-4" />
                    <span>View release dates</span>
                  </Link>
                </Button>
              }
              twoRows
              end={
                tvSections.waitingForEpisodes.length > MAX_SECTION_ITEMS && (
                  <div className="flex h-full w-fit items-center justify-center">
                    <Button asChild>
                      <Link to="/list/$list" params={{ list: 'waiting' }} search={{ media: 'tv' }}>
                        <FontAwesomeIcon icon={faArrowRight} className="size-4" />
                        <span>View all</span>
                      </Link>
                    </Button>
                  </div>
                )
              }
            >
              {tvSections.waitingForEpisodes.slice(0, MAX_SECTION_ITEMS).map(item => (
                <PosterCard
                  key={item.id}
                  id={item.showTmdbId}
                  title={item.name}
                  media="tv"
                  imagePaths={[item.poster, item.backdrop]}
                />
              ))}
            </Section>
          )}

          {tvSections && tvSections.stoppedWatching.length > 0 && (
            <Section
              sectionKey="tv-stopped-watching"
              title="Stopped watching"
              defaultCollapsed
              twoRows
              end={
                tvSections.stoppedWatching.length > MAX_SECTION_ITEMS && (
                  <div className="flex h-full w-fit items-center justify-center">
                    <Button asChild>
                      <Link to="/list/$list" params={{ list: 'stopped' }} search={{ media: 'tv' }}>
                        <FontAwesomeIcon icon={faArrowRight} className="size-4" />
                        <span>View all</span>
                      </Link>
                    </Button>
                  </div>
                )
              }
            >
              {tvSections.stoppedWatching.slice(0, MAX_SECTION_ITEMS).map(item => {
                const hasEpisodesToWatch = item.episodeNumber >= 0 && item.seasonNumber >= 0
                if (hasEpisodesToWatch) return <WatchEpisode key={item.showTmdbId} episode={item} />

                return (
                  <PosterCard
                    key={item.showTmdbId}
                    id={item.showTmdbId}
                    title={item.name}
                    media="tv"
                    imagePaths={[item.poster, item.backdrop]}
                    progressPercentage={item.watchedPercentage}
                  />
                )
              })}
            </Section>
          )}

          {tvSections && tvSections.finished.length > 0 && (
            <Section
              sectionKey="tv-finished"
              title="Finished"
              defaultCollapsed
              twoRows
              end={
                tvSections.finished.length > MAX_SECTION_ITEMS && (
                  <div className="flex h-full w-fit items-center justify-center">
                    <Button asChild>
                      <Link to="/list/$list" params={{ list: 'finished' }} search={{ media: 'tv' }}>
                        <FontAwesomeIcon icon={faArrowRight} className="size-4" />
                        <span>View all</span>
                      </Link>
                    </Button>
                  </div>
                )
              }
            >
              {tvSections.finished.slice(0, MAX_SECTION_ITEMS).map(item => (
                <PosterCard
                  key={item.id}
                  id={item.showTmdbId}
                  title={item.name}
                  media="tv"
                  imagePaths={[item.poster, item.backdrop]}
                  showRate
                />
              ))}
            </Section>
          )}
        </div>
      ) : (
        <div className="flex flex-col gap-6">
          {movieSectionsLoading && !isSignedOut && <SectionPlaceholders screen="movie" sections={MOVIE_SECTIONS} />}

          {movieSections && Object.values(movieSections).every(section => section.length === 0) && (
            <div className="screen-px mb-8 flex flex-col gap-4">
              <span className="font-semibold tracking-wide text-neutral-500">
                Your tracked movies will appear here. Start by finding them here:
              </span>

              <SignInButton mode="modal">
                <Button asChild>
                  <Link to="/discover" search={{ media: 'movie' }}>
                    <FontAwesomeIcon icon={faCompass} size="lg" />
                    <span>Find Movies</span>
                  </Link>
                </Button>
              </SignInButton>
            </div>
          )}

          {movieSections && movieSections.watchNext.length > 0 && (
            <Section
              sectionKey="movie-watch-next"
              title="Watch next"
              twoRows
              end={
                movieSections.watchNext.length > MAX_SECTION_ITEMS && (
                  <div className="flex h-full w-fit items-center justify-center">
                    <Button asChild>
                      <Link to="/list/$list" params={{ list: 'next' }} search={{ media: 'movie' }}>
                        <FontAwesomeIcon icon={faArrowRight} className="size-4" />
                        <span>View all</span>
                      </Link>
                    </Button>
                  </div>
                )
              }
            >
              {movieSections.watchNext.slice(0, MAX_SECTION_ITEMS).map(item => (
                <WatchMovie key={item.tmdbId} movie={item} />
              ))}
            </Section>
          )}

          {movieSections && movieSections.unreleased.length > 0 && (
            <Section
              sectionKey="movie-not-released"
              title="Not released yet"
              below={
                <Button variant="secondary" asChild>
                  <Link to="/upcoming" search={{ media: 'movie' }}>
                    <FontAwesomeIcon icon={faCalendarDays} className="size-4" />
                    <span>View release dates</span>
                  </Link>
                </Button>
              }
              twoRows
              end={
                movieSections.unreleased.length > MAX_SECTION_ITEMS && (
                  <div className="flex h-full w-fit items-center justify-center">
                    <Button asChild>
                      <Link to="/list/$list" params={{ list: 'waiting' }} search={{ media: 'movie' }}>
                        <FontAwesomeIcon icon={faArrowRight} className="size-4" />
                        <span>View all</span>
                      </Link>
                    </Button>
                  </div>
                )
              }
            >
              {movieSections.unreleased.slice(0, MAX_SECTION_ITEMS).map(item => (
                <PosterCard
                  key={item.tmdbId}
                  id={item.tmdbId}
                  title={item.name}
                  media="movie"
                  imagePaths={[item.poster, item.backdrop]}
                />
              ))}
            </Section>
          )}

          {movieSections && movieSections.finished.length > 0 && (
            <Section
              sectionKey="movie-finished"
              title="Finished"
              twoRows
              end={
                movieSections.finished.length > MAX_SECTION_ITEMS && (
                  <div className="flex h-full w-fit items-center justify-center">
                    <Button asChild>
                      <Link to="/list/$list" params={{ list: 'finished' }} search={{ media: 'movie' }}>
                        <FontAwesomeIcon icon={faArrowRight} className="size-4" />
                        <span>View all</span>
                      </Link>
                    </Button>
                  </div>
                )
              }
            >
              {movieSections.finished.slice(0, MAX_SECTION_ITEMS).map(item => (
                <PosterCard
                  key={item.tmdbId}
                  id={item.tmdbId}
                  title={item.name}
                  media="movie"
                  imagePaths={[item.poster, item.backdrop]}
                  showRate
                />
              ))}
            </Section>
          )}
        </div>
      )}
    </div>
  )
}
