import { env } from '#/env'
import { connectQueryCache, persistTmdbQuery } from '#/lib/queryCache'
import { routeTree } from '#/routeTree.gen'
import { ConvexQueryClient } from '@convex-dev/react-query'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { createRouter as createTanStackRouter } from '@tanstack/react-router'
import { setupRouterSsrQueryIntegration } from '@tanstack/react-router-ssr-query'
import { ConvexProvider, ConvexReactClient } from 'convex/react'

export function getRouter() {
  const convexClient = new ConvexReactClient(env.VITE_CONVEX_URL, { unsavedChangesWarning: false })
  const convexQueryClient = new ConvexQueryClient(convexClient)

  const queryClient: QueryClient = new QueryClient({
    defaultOptions: {
      queries: {
        queryKeyHashFn: convexQueryClient.hashFn(),
        queryFn: convexQueryClient.queryFn(),
        staleTime: 1000 * 60 * 60 * 24, // 24 hours
        persister: persistTmdbQuery,
      },
    },
  })
  convexQueryClient.connect(queryClient)
  connectQueryCache(queryClient)

  const router = createTanStackRouter({
    routeTree,

    context: { queryClient, convexClient, convexQueryClient },

    defaultPreload: 'intent',
    scrollRestoration: true,
    // The screens scroll inside this element instead of the window
    scrollToTopSelectors: ['#scroll-container'],
    defaultStructuralSharing: true,
    defaultPreloadStaleTime: 0,

    Wrap: ({ children }) => (
      <QueryClientProvider client={queryClient}>
        <ConvexProvider client={convexQueryClient.convexClient}>{children}</ConvexProvider>
      </QueryClientProvider>
    ),
  })

  setupRouterSsrQueryIntegration({ router, queryClient })

  return router
}

declare module '@tanstack/react-router' {
  interface Register {
    router: ReturnType<typeof getRouter>
  }
}
