import { ProgressiveImage } from '#/component/ProgressiveImage'
import { RatingInput } from '#/component/RatingInput'
import { Button } from '#/component/ui/button'
import { Dialog, DialogClose, DialogContent, DialogFooter, DialogHeader, DialogTitle } from '#/component/ui/dialog'
import { Textarea } from '#/component/ui/textarea'
import { useCustomPoster } from '#/hooks/useCustomPoster'
import { MAX_REVIEW_LENGTH, useReviewActions, useTitleReviews } from '#/hooks/useTitleReviews'
import { cn } from '#/lib/cn'
import type { MediaType } from '#/type/media'
import { faTimes, faTrash } from '@fortawesome/free-solid-svg-icons'
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome'
import { useLayoutEffect, useRef, useState } from 'react'

interface ReviewDialogProps {
  type: MediaType
  tmdbId: number
  title: string
  // Stored with the rating so the profile can list and illustrate what you rated without
  // going back to TMDB for every row.
  poster?: string | null
  backdrop?: string | null
  open: boolean
  onOpenChange: (open: boolean) => void
}

// Rating and review are the same row, so this dialog covers both: rate without writing,
// write without rating, or do both. None of it is sent to TMDB.
export function ReviewDialog({ type, tmdbId, title, poster, backdrop, open, onOpenChange }: ReviewDialogProps) {
  const { myReview } = useTitleReviews(type, tmdbId, open)
  const customPoster = useCustomPoster(type, tmdbId)
  const { saveReview, deleteReview } = useReviewActions()

  const [rating, setRating] = useState<number | null>(null)
  const [content, setContent] = useState('')
  const [isDeleteDialogOpen, setIsDeleteDialogOpen] = useState(false)

  // What was written when saving failed, so nobody has to write it again.
  const unsavedDraft = useRef<{ rating: number; content: string } | null>(null)

  // Reopening starts from whatever is stored, so an edit never begins from a stale draft. Set before
  // painting, because the dialog grows with the text.
  useLayoutEffect(() => {
    if (!open) {
      unsavedDraft.current = null
      return
    }

    const review = unsavedDraft.current ?? myReview

    setRating(review?.rating ?? null)
    setContent(review?.content ?? '')
  }, [open, myReview?.rating, myReview?.content])

  // The score is what a review is built on, so writing without one is not a review to post.
  const isMissingRating = rating === null
  const isTooLong = content.length > MAX_REVIEW_LENGTH

  const onSave = async () => {
    if (rating === null || isTooLong) return

    // The new rating is already on screen, so the dialog has nothing to wait for
    onOpenChange(false)

    const saved = await saveReview({
      type,
      tmdbId,
      rating,
      content,
      name: title,
      poster: poster ?? null,
      backdrop: backdrop ?? null,
    })

    if (saved !== undefined) return

    unsavedDraft.current = { rating, content }
    onOpenChange(true)
  }

  const onDelete = () => {
    if (!myReview) return

    onOpenChange(false)
    deleteReview({ reviewId: myReview.id })
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      {/* Opening with no star focused: the dialog should show the rating you already gave,
          not land focus on the first star. */}
      <DialogContent className="gap-5" onOpenAutoFocus={event => event.preventDefault()}>
        <DialogHeader className="flex-row items-start gap-4">
          <div className="aspect-2/3 w-20 min-w-20 overflow-hidden rounded-xl border border-neutral-500/40 bg-neutral-900 sm:w-24 sm:min-w-24">
            <ProgressiveImage
              paths={[customPoster, poster, backdrop]}
              alt={title}
              className="size-full object-cover object-center"
              minSize="w185"
              maxSize="w185"
            />
          </div>

          <div className="flex min-w-0 grow flex-col gap-3">
            <DialogTitle>{myReview ? 'Edit your review' : 'Rate & review'}</DialogTitle>

            <RatingInput value={rating} onChange={setRating} />
          </div>
        </DialogHeader>

        <div className="flex flex-col gap-1">
          <Textarea
            value={content}
            onChange={event => setContent(event.target.value)}
            rows={5}
            maxLength={MAX_REVIEW_LENGTH}
            placeholder={
              isMissingRating ? 'Rate it first, then write a review (optional)' : 'Write a review (optional)'
            }
            className="max-h-[35dvh] min-h-28 rounded-[18px] border-neutral-500/40 focus-visible:border-sky-500/50 focus-visible:ring-0"
          />

          <div className="flex justify-end gap-2 text-xs tracking-wide text-white/40">
            <span className={cn('tabular-nums', isTooLong && 'text-red-400')}>
              {`${content.length} / ${MAX_REVIEW_LENGTH}`}
            </span>
          </div>
        </div>

        <DialogFooter>
          <Button onClick={onSave} disabled={isMissingRating || isTooLong}>
            <span>{myReview ? 'Save' : 'Post'}</span>
          </Button>

          <Button variant="secondary" onClick={() => onOpenChange(false)}>
            {'Cancel'}
          </Button>

          {myReview && (
            <Button variant="negative" onClick={() => setIsDeleteDialogOpen(true)} className="mr-auto">
              <FontAwesomeIcon icon={faTrash} className="size-4" />
              <span>{'Delete'}</span>
            </Button>
          )}
        </DialogFooter>

        {/* Deleting drops the rating and the review together and cannot be undone, so it
            asks first. */}
        <Dialog open={isDeleteDialogOpen} onOpenChange={setIsDeleteDialogOpen}>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>{`Do you want to delete your rating and review of ${title}?`}</DialogTitle>
            </DialogHeader>

            <DialogFooter>
              <DialogClose asChild>
                <Button variant="negative" onClick={onDelete}>
                  <FontAwesomeIcon icon={faTrash} className="size-4" />
                  <span>{'Delete'}</span>
                </Button>
              </DialogClose>

              <DialogClose asChild>
                <Button variant="secondary">
                  <FontAwesomeIcon icon={faTimes} />
                  <span>{'Cancel'}</span>
                </Button>
              </DialogClose>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      </DialogContent>
    </Dialog>
  )
}
