import { useState } from 'react';
import { Navigate } from 'react-router';
import { GoogleLogin } from '@react-oauth/google';
import { useAuth } from '@/auth/authContext';
import { Card, CardContent } from '@/components/ui/card';
import './LoginPage.css';
import SignInCoastline from './SignInCoastline.jsx';

export default function LoginPage() {
  const { user, isLoading, loginWithGoogle } = useAuth();
  const [error, setError] = useState(null);

  if (isLoading) return <main className="app-message"><p role="status">Loading…</p></main>;
  if (user) return <Navigate to="/" replace />;

  async function handleSuccess(response) {
    setError(null);
    try {
      await loginWithGoogle(response.credential);
      // Once the user is set, this page redirects to "/".
    } catch {
      setError('Sign-in failed. Please try again.');
    }
  }

  return (
    <main className="sign-in-page">
      <SignInCoastline />
      <Card
        className="sign-in-card"
        role="region"
        aria-labelledby="sign-in-heading"
      >
        <CardContent className="px-0">
          <p className="sign-in-wordmark">The Argonauts</p>
          <div className="sign-in-rule" aria-hidden="true" />
          <h1 id="sign-in-heading">Welcome aboard!</h1>

          <div className="sign-in-action">
            <GoogleLogin
              onSuccess={handleSuccess}
              onError={() => setError('Google sign-in failed. Please try again.')}
              text="continue_with"
              theme="outline"
              size="large"
              width="240"
            />
          </div>

          {error && <p className="sign-in-error" role="alert">{error}</p>}
        </CardContent>
      </Card>
    </main>
  );
}
