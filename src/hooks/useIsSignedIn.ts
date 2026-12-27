import { hasSessionCookie } from '#/lib/signedInHint'
import { useAuth } from '@clerk/tanstack-react-start'

// Unlike `useClerk().isSignedIn`, this is already true for the last signed in user while Clerk loads
export function useIsSignedIn() {
  const { isSignedIn } = useAuth()

  return !!isSignedIn
}

// Already true while Clerk loads when there is no session to wait for, so what only signed out
// visitors see is there from the start instead of pushing the screen down later
export function useIsSignedOut() {
  const { isLoaded, isSignedIn } = useAuth()

  return isLoaded ? !isSignedIn : !hasSessionCookie()
}
