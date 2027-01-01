import { useNavigate } from 'react-router'
import NewPasswordForm from '@/components/NewPasswordForm'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { useAuth } from '@/lib/auth-context'

// Opened from the invite email: the link already logged the person in.
// They choose a password so they can log in normally next time.
export default function SetPasswordPage() {
  const navigate = useNavigate()
  const { session } = useAuth()

  return (
    <div className="flex min-h-screen items-center justify-center bg-primary p-4">
      <Card className="w-full max-w-sm [--card-spacing:--spacing(6)]">
        <CardHeader>
          <CardTitle className="text-5xl">Welcome to MuyChat</CardTitle>
          <CardDescription>
            Choose a password for <span className="font-medium">{session?.user.email}</span>.
          </CardDescription>
        </CardHeader>
        <CardContent>
          {/* No shop yet → /inbox sends them to /plans, where the invite is waiting. */}
          <NewPasswordForm onSaved={() => navigate('/inbox', { replace: true })} />
        </CardContent>
      </Card>
    </div>
  )
}
