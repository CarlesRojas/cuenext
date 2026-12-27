import { clerkMiddleware } from '@clerk/tanstack-react-start/server'
import { createMiddleware, createStart } from '@tanstack/react-start'

const clerk = clerkMiddleware()

// The only requests that read the signed in user on the server
const CLERK_PATHS = ['/native-sign-in', '/api/', '/_serverFn/']

// The HTML only changes with a deployment, which empties the CDN cache
const DOCUMENT_CACHE_CONTROL = 'public, max-age=0, s-maxage=86400, stale-while-revalidate=604800'

// Every page is rendered in the browser, so its HTML is the same for everyone. Leaving Clerk out of
// it lets the CDN serve it, and avoids the two redirects Clerk makes to refresh an expired session
// before answering: the browser refreshes it by itself while the app is already on screen.
const requestMiddleware = createMiddleware().server(async options => {
  const { pathname, next } = options

  if (CLERK_PATHS.some(path => pathname.startsWith(path))) return clerk.options.server!(options as never)

  const result = await next()
  const { response } = result

  const isDocument = response.ok && response.headers.get('content-type')?.startsWith('text/html')
  if (import.meta.env.PROD && isDocument) response.headers.set('cache-control', DOCUMENT_CACHE_CONTROL)

  return result
})

export const startInstance = createStart(() => {
  return { requestMiddleware: [requestMiddleware] }
})
