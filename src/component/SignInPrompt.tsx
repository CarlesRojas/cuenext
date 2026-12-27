import { Button } from '#/component/ui/button'
import { useIsSignedOut } from '#/hooks/useIsSignedIn'
import { SignInButton } from '@clerk/tanstack-react-start'
import { faSignIn } from '@fortawesome/free-solid-svg-icons'
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome'

export function SignInPrompt() {
  const isSignedOut = useIsSignedOut()
  if (!isSignedOut) return null

  return (
    <div className="screen-px mb-8 flex flex-col gap-4">
      <span className="font-semibold tracking-wide text-neutral-500">
        Sign in to view upcoming movies and TV episodes
      </span>

      <SignInButton mode="modal">
        <Button>
          <FontAwesomeIcon icon={faSignIn} size="lg" />
          <span>Sign in</span>
        </Button>
      </SignInButton>
    </div>
  )
}
