import { convexQuery } from '@convex-dev/react-query'
import type { QueryClient } from '@tanstack/react-query'
import { useQueryClient } from '@tanstack/react-query'
import { useMutation as useDbMutation } from 'convex/react'
import type { OptimisticLocalStore } from 'convex/browser'
import type { FunctionArgs, FunctionReference } from 'convex/server'

// Right after opening the app the screen shows the data saved on the device, which Convex
// doesn't have yet. An action done then changes that data. As soon as Convex connects it
// applies the same change again on top of its own data and takes over.
function withSavedQueries(store: OptimisticLocalStore, queryClient: QueryClient): OptimisticLocalStore {
  return {
    getAllQueries: query => store.getAllQueries(query),

    getQuery: (query, args) =>
      store.getQuery(query, args as FunctionArgs<typeof query>) ??
      queryClient.getQueryData(convexQuery(query, args as FunctionArgs<typeof query>).queryKey),

    setQuery: (query, args, value) => {
      const isInConvex = store.getQuery(query, args) !== undefined

      if (isInConvex) store.setQuery(query, args, value)
      else queryClient.setQueryData(convexQuery(query, args).queryKey, value)
    },
  }
}

// `update` can run several times for the same action, so it has to give the same result when the
// change is already there.
export function useOptimisticMutation<TMutation extends FunctionReference<'mutation'>>(
  mutation: TMutation,
  update: (store: OptimisticLocalStore, args: FunctionArgs<TMutation>) => void,
) {
  const queryClient = useQueryClient()

  return useDbMutation(mutation).withOptimisticUpdate((store, args) => {
    update(withSavedQueries(store, queryClient), args)
  })
}
