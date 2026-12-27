import { PosterPickerDialog } from '#/component/PosterPickerDialog'
import { RateButton } from '#/component/RateButton'
import { Button } from '#/component/ui/button'
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '#/component/ui/dropdown-menu'
import { useFollowMovie } from '#/hooks/useFollowMovie'
import { useWatchMovie } from '#/hooks/useWatchMovie'
import { cn } from '#/lib/cn'
import type { TmdbMovieExtras } from '#/type/tmdb'
import { useClerk } from '@clerk/tanstack-react-start'
import { faBookmark, faEllipsis, faEye, faImage, faSpinner } from '@fortawesome/free-solid-svg-icons'
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome'
import { useState } from 'react'

interface MovieActionsProps {
  movie: TmdbMovieExtras
}

// The buttons of a movie, from right to left. The ones that change size or go away when the user's data
// arrives come last, so they never push the others.
export function MovieActions({ movie }: MovieActionsProps) {
  const { id, title, poster_path, backdrop_path, release_date } = movie

  const { isFollowed, isFollowedLoading, toggleFollow } = useFollowMovie(movie)
  const { isWatched, isWatchedLoading, onToggleWatch } = useWatchMovie({
    ...movie,
    name: title,
    poster: poster_path,
    backdrop: backdrop_path,
    tmdbId: id,
    releaseDate: new Date(release_date).getTime(),
  })

  const clerk = useClerk()
  const [isPosterPickerOpen, setIsPosterPickerOpen] = useState(false)

  const onChangePoster = () => {
    if (clerk.isSignedIn) setIsPosterPickerOpen(true)
    else clerk.openSignIn({ forceRedirectUrl: window.location.href })
  }

  const isReleased = release_date ? new Date(release_date) <= new Date() : true

  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button size="icon" variant="secondary">
            <FontAwesomeIcon icon={faEllipsis} className="size-5" />
          </Button>
        </DropdownMenuTrigger>

        <DropdownMenuContent align="end">
          <DropdownMenuItem onClick={onChangePoster}>
            <FontAwesomeIcon icon={faImage} className="size-4" />
            <span>{'Change Poster'}</span>
          </DropdownMenuItem>

          {isFollowed && (
            <DropdownMenuItem
              variant="destructive"
              onClick={() => toggleFollow(id, title)}
              disabled={isFollowedLoading}
            >
              <FontAwesomeIcon icon={faBookmark} className="size-4" />
              <span>{'Untrack'}</span>
            </DropdownMenuItem>
          )}
        </DropdownMenuContent>
      </DropdownMenu>

      <PosterPickerDialog
        type="movie"
        tmdbId={id}
        title={title}
        defaultPoster={poster_path}
        open={isPosterPickerOpen}
        onOpenChange={setIsPosterPickerOpen}
      />

      {isReleased && (
        <Button
          variant="watch"
          size="icon"
          data-state={isWatched ? 'on' : 'off'}
          title={isWatched ? 'Mark Unwatched' : 'Mark Watched'}
          onClick={() => onToggleWatch()}
          disabled={isWatchedLoading}
        >
          <FontAwesomeIcon icon={isWatchedLoading ? faSpinner : faEye} className="size-4" />
        </Button>
      )}

      <RateButton type="movie" tmdbId={id} title={title} poster={poster_path} backdrop={backdrop_path} />

      {!isFollowed && (
        <Button
          variant="default"
          onClick={() => toggleFollow(id, title)}
          disabled={isFollowedLoading}
          className={cn(isFollowedLoading && 'invisible')}
        >
          <FontAwesomeIcon icon={faBookmark} className="size-4" />
          <span>{'Track'}</span>
        </Button>
      )}
    </>
  )
}
