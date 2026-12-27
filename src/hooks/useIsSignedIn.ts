import { useAuth } from '@clerk/tanstack-react-start'

// Unlike `useClerk().isSignedIn`, this is already true for the last signed in user while Clerk loads
export function useIsSignedIn() {
  const { isSignedIn } = useAuth()

  return !!isSignedIn
}
