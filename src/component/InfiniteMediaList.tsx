import { cn } from '#/lib/cn'
import { categorizeDate, getGroupDisplayName, getGroupOrder } from '#/utils/dateCategory'
import { tmdbStale } from '#/lib/tmdbQuery'
import { useInfiniteQuery } from '@tanstack/react-query'
import { useAction } from 'convex/react'
import type { FunctionReference } from 'convex/server'
import type { ComponentType, ReactNode } from 'react'
import { useIntersectionObserver } from 'usehooks-ts'

type PaginatedResult<T> = {
  page: number
  results: T[]
  total_pages: number
  total_results: number
}

type ActionParams = Record<string, string | number | boolean> & { page?: number }

type PaginatedAction<T> = FunctionReference<'action', 'public', ActionParams, PaginatedResult<T>>

interface InfiniteMediaListProps<TItem> {
  action: PaginatedAction<TItem>
  actionKey: string
  params: Omit<ActionParams, 'page'>
  Component: ComponentType<TItem>
  LoadingComponent: ReactNode
  className?: string
  emptyMessage?: string
  errorMessage?: string
  groupBy?: (item: TItem) => Date
  showTotalResults?: boolean
  staleTime?: number
}

export function InfiniteMediaList<TItem>({
  action,
  actionKey,
  params,
  Component,
  LoadingComponent,
  className,
  emptyMessage = 'No results',
  errorMessage = 'Something went wrong. Try again later',
  groupBy,
  showTotalResults = true,
  staleTime,
}: InfiniteMediaListProps<TItem>) {
  const convexAction = useAction(action)

  const { data, fetchNextPage, hasNextPage, isFetchingNextPage, isLoading, error } = useInfiniteQuery({
    queryKey: [actionKey, ...Object.entries(params).map(param => `${param[0]}=${param[1]}`)],
    queryFn: async ({ pageParam = 1 }) => await convexAction({ ...params, page: pageParam }),
    initialPageParam: 1,
    getNextPageParam: lastPage => {
      if (lastPage.page < lastPage.total_pages) return lastPage.page + 1
      return undefined
    },
    ...tmdbStale(staleTime),
  })

  const { ref } = useIntersectionObserver({
    threshold: 0,
    rootMargin: '200px',
    onChange: isIntersecting => {
      if (isIntersecting && hasNextPage && !isFetchingNextPage) fetchNextPage()
    },
  })

  const allItems = data?.pages.flatMap(page => page.results) || []
  const totalResults = data?.pages[0]?.total_results || 0

  const groupedItems = groupBy
    ? allItems.reduce(
        (groups, item) => {
          const itemDate = groupBy(item)
          const today = new Date()
          const todayStart = new Date(today.getFullYear(), today.getMonth(), today.getDate())
          const itemDateStart = new Date(itemDate.getFullYear(), itemDate.getMonth(), itemDate.getDate())

          if (itemDateStart < todayStart) return groups

          const category = categorizeDate(itemDate)
          if (!(category in groups)) groups[category] = []
          groups[category].push(item)
          return groups
        },
        {} as Record<string, TItem[]>,
      )
    : null

  const sortedGroups = groupedItems
    ? Object.entries(groupedItems).sort(([a], [b]) => getGroupOrder(a) - getGroupOrder(b))
    : null

  // With the line that goes above the items, so they don't start higher than they end up
  if (isLoading)
    return (
      <>
        {showTotalResults && (
          <p className="mb-4 w-44 animate-pulse rounded-lg bg-neutral-800 font-semibold tracking-wide">{'\u00A0'}</p>
        )}

        <div className={cn('flex flex-col gap-4', className)}>
          {groupBy && <div className="h-5 w-24 animate-pulse rounded-lg bg-neutral-800" />}
          {LoadingComponent}
        </div>
      </>
    )

  if (error) {
    return <p className="pointer-events-none mb-4 font-medium tracking-wider text-red-400">{errorMessage}</p>
  }

  if (allItems.length === 0) {
    return <p className="pointer-events-none mb-4 font-semibold tracking-wide text-neutral-500">{emptyMessage}</p>
  }

  return (
    <>
      {showTotalResults && (
        <p className="pointer-events-none mb-4 font-semibold tracking-wide text-neutral-500">{`Showing ${totalResults.toLocaleString()} results`}</p>
      )}

      <div className={cn('flex flex-col gap-4', className)}>
        {groupBy && sortedGroups
          ? sortedGroups.map(([groupKey, groupItems]) => (
              <div key={groupKey} className="mb-6 flex flex-col gap-4">
                <h3 className="text-sm font-semibold tracking-wider text-neutral-400 uppercase">
                  {getGroupDisplayName(groupKey)}
                </h3>

                {groupItems.map((item, index) => (
                  <Component key={`${groupKey}-${index}`} {...item} />
                ))}
              </div>
            ))
          : allItems.map((item, index) => <Component key={index} {...item} />)}

        <div ref={ref} className="col-span-full flex justify-center">
          {hasNextPage && LoadingComponent}
        </div>
      </div>
    </>
  )
}
