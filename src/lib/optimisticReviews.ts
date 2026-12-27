import { api } from '#/../convex/_generated/api'
import type { OptimisticLocalStore } from 'convex/browser'
import type { FunctionArgs } from 'convex/server'

// What the server is about to answer, painted right away. Convex replaces it with the real
// result, or takes it back when the mutation fails.

export function optimisticSaveReview(store: OptimisticLocalStore, args: FunctionArgs<typeof api.reviews.saveReview>) {
  const { type, tmdbId, rating } = args
  const content = (args.content ?? '').trim()

  const title = store.getQuery(api.reviews.getTitleReviews, { type, tmdbId })
  if (title)
    store.setQuery(
      api.reviews.getTitleReviews,
      { type, tmdbId },
      {
        ...title,
        ratingCount: title.ratingCount + (title.myRating === null ? 1 : 0),
        ratingSum: title.ratingSum + rating - (title.myRating ?? 0),
        myRating: rating,
        myReview: title.myReview && { ...title.myReview, rating, content },
        reviews: title.reviews
          .map(review => (review.isOwn ? { ...review, rating, content } : review))
          .filter(review => review.content !== ''),
      },
    )

  const ratings = store.getQuery(api.reviews.getMyRatings, {})
  if (ratings)
    store.setQuery(api.reviews.getMyRatings, {}, [
      ...ratings.filter(other => other.type !== type || other.tmdbId !== tmdbId),
      { type, tmdbId, rating },
    ])

  const myReviews = store.getQuery(api.reviews.getMyReviews, { type })
  if (myReviews)
    store.setQuery(
      api.reviews.getMyReviews,
      { type },
      myReviews.map(review => (review.tmdbId === tmdbId ? { ...review, rating, content } : review)),
    )
}

export function optimisticDeleteReview(
  store: OptimisticLocalStore,
  { reviewId }: FunctionArgs<typeof api.reviews.deleteReview>,
) {
  for (const { args, value: title } of store.getAllQueries(api.reviews.getTitleReviews)) {
    if (title?.myReview?.id !== reviewId) continue

    store.setQuery(api.reviews.getTitleReviews, args, {
      ...title,
      ratingCount: title.ratingCount - (title.myRating === null ? 0 : 1),
      ratingSum: title.ratingSum - (title.myRating ?? 0),
      myRating: null,
      myReview: null,
      reviews: title.reviews.filter(review => review.id !== reviewId),
    })

    const ratings = store.getQuery(api.reviews.getMyRatings, {})
    if (ratings)
      store.setQuery(
        api.reviews.getMyRatings,
        {},
        ratings.filter(rating => rating.type !== args.type || rating.tmdbId !== args.tmdbId),
      )
  }

  for (const { args, value: myReviews } of store.getAllQueries(api.reviews.getMyReviews))
    if (myReviews)
      store.setQuery(
        api.reviews.getMyReviews,
        args,
        myReviews.filter(review => review.id !== reviewId),
      )
}

export function optimisticToggleUpvote(
  store: OptimisticLocalStore,
  { reviewId }: FunctionArgs<typeof api.reviews.toggleUpvote>,
) {
  for (const { args, value: title } of store.getAllQueries(api.reviews.getTitleReviews)) {
    if (!title?.reviews.some(review => review.id === reviewId)) continue

    // The order stays as it is until the server answers, so the button doesn't move under the finger
    store.setQuery(api.reviews.getTitleReviews, args, {
      ...title,
      reviews: title.reviews.map(review =>
        review.id === reviewId
          ? {
              ...review,
              hasUpvoted: !review.hasUpvoted,
              upvoteCount: Math.max(0, review.upvoteCount + (review.hasUpvoted ? -1 : 1)),
            }
          : review,
      ),
    })
  }
}
