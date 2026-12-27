import { api } from '#/../convex/_generated/api'
import { InfiniteMediaList } from '#/component/InfiniteMediaList'
import RowCard from '#/component/RowCard'
import { SignInPrompt } from '#/component/SignInPrompt'
import UpcomingEpisode from '#/component/UpcomingEpisode'
import UpcomingMovie from '#/component/UpcomingMovie'
import useSearchParams from '#/hooks/useSearchParams'
import { UrlParamsSchema } from '#/type/url'
import { useAuth } from '@clerk/tanstack-react-start'
import { createFileRoute } from '@tanstack/react-router'

export const Route = createFileRoute('/upcoming')({
  component: UpcomingPage,
  validateSearch: UrlParamsSchema,
})

function UpcomingPage() {
  const { media } = useSearchParams()
  const { isSignedIn } = useAuth()

  return (
    <div className="screen-py flex w-full flex-col gap-2">
      <header className="screen-px mb-8">
        <h1 className="text-3xl font-extrabold tracking-tight text-white md:text-4xl">Upcoming</h1>
      </header>

      <SignInPrompt />

      <div className="screen-px">
        {isSignedIn && (
          <div className="page-width">
            {media === 'movie' && (
              <InfiniteMediaList
                action={api.tmdb.getUpcomingMovies}
                actionKey="upcoming-movies"
                params={{}}
                Component={UpcomingMovie}
                LoadingComponent={<RowCard isLoading />}
                emptyMessage="No upcoming movies found in your watchlist"
                errorMessage="Failed to load upcoming movies."
                groupBy={movie => new Date(movie.airDate)}
                showTotalResults={false}
                // It depends on what the user tracks, so each visit shows the last list and refreshes it
                staleTime={0}
              />
            )}

            {media === 'tv' && (
              <InfiniteMediaList
                action={api.tmdb.getUpcomingTv}
                actionKey="upcoming-tv"
                params={{}}
                Component={UpcomingEpisode}
                LoadingComponent={<RowCard isLoading />}
                emptyMessage="No upcoming TV episodes found in your watchlist"
                errorMessage="Failed to load upcoming TV episodes."
                groupBy={episode => new Date(episode.airDate)}
                showTotalResults={false}
                // It depends on what the user tracks, so each visit shows the last list and refreshes it
                staleTime={0}
              />
            )}
          </div>
        )}
      </div>
    </div>
  )
}
