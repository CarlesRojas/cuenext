import { PosterPickerDialog } from '#/component/PosterPickerDialog'
import { RateButton } from '#/component/RateButton'
import { Button } from '#/component/ui/button'
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '#/component/ui/dropdown-menu'
import { useFollowEpisode } from '#/hooks/useFollowEpisode'
import { cn } from '#/lib/cn'
import type { TmdbTv } from '#/type/tmdb'
import { useClerk } from '@clerk/tanstack-react-start'
import { faBookmark, faEllipsis, faImage, faPlay, faStop } from '@fortawesome/free-solid-svg-icons'
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome'
import { useState } from 'react'

interface ShowActionsProps {
  show: TmdbTv
}

// The buttons of a show, from right to left. The ones that change size or go away when the user's data
// arrives come last, so they never push the others.
export function ShowActions({ show }: ShowActionsProps) {
  const { id, name, poster_path, backdrop_path } = show

  const { isFollowed, isStopped, isFinished, isFollowedLoading, toggleFollow } = useFollowEpisode(show)

  const clerk = useClerk()
  const [isPosterPickerOpen, setIsPosterPickerOpen] = useState(false)

  const onChangePoster = () => {
    if (clerk.isSignedIn) setIsPosterPickerOpen(true)
    else clerk.openSignIn({ forceRedirectUrl: window.location.href })
  }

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

          {isFollowed && !isFinished && (
            <DropdownMenuItem
              variant={isStopped ? 'default' : 'destructive'}
              onClick={() => toggleFollow(id, name)}
              disabled={isFollowedLoading}
            >
              <FontAwesomeIcon icon={isStopped ? faPlay : faStop} className="size-5" />
              <span>{isStopped ? 'Resume Watching' : 'Stop Watching'}</span>
            </DropdownMenuItem>
          )}
        </DropdownMenuContent>
      </DropdownMenu>

      <PosterPickerDialog
        type="tv"
        tmdbId={id}
        title={name}
        defaultPoster={poster_path}
        open={isPosterPickerOpen}
        onOpenChange={setIsPosterPickerOpen}
      />

      <RateButton type="tv" tmdbId={id} title={name} poster={poster_path} backdrop={backdrop_path} />

      {!isFollowed && (
        <Button
          variant="default"
          onClick={() => toggleFollow(id, name)}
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
