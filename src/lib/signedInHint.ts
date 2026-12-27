export const LAST_USER_ID_STORAGE_KEY = 'CUENEXT_LAST_USER_ID'

// Clerk keeps the time of the last session change in this cookie, readable by the page. It is 0
// after signing out, even when that happened in another tab. Its name can carry a suffix.
const CLIENT_UPDATED_AT_COOKIE = /(?:^|;\s*)__client_uat(?:_[^=;]+)?=[1-9]/

// Known before Clerk loads, unlike its own state
export const hasSessionCookie = () => CLIENT_UPDATED_AT_COOKIE.test(document.cookie)

// Clerk takes a while to load. Until then it reports the user it is told, so the last user who
// was signed in on this device sees their lists at once. This only decides what to paint: the
// data comes from the cache and Convex still waits for a real token from Clerk, which corrects
// the state if the session is over.
export function getSignedInHint() {
  if (typeof window === 'undefined') return undefined

  const userId = window.localStorage.getItem(LAST_USER_ID_STORAGE_KEY)
  if (!userId || !hasSessionCookie()) return undefined

  return {
    userId,
    sessionId: 'pending',
    sessionStatus: 'active',
    sessionClaims: {},
    // Null, as Clerk reports it once loaded. Convex rebuilds its connection when they change.
    orgId: null,
    orgRole: null,
  }
}
