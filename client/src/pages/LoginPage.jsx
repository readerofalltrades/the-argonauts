import { useState } from 'react';
import { Navigate } from 'react-router';
import { GoogleLogin } from '@react-oauth/google';
import { useAuth } from '@/auth/authContext';

export default function LoginPage() {
  const { user, isLoading, loginWithGoogle } = useAuth();
  const [error, setError] = useState(null);

  if (isLoading) return null;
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
    <main className="min-h-screen grid place-items-center bg-slate-950 text-slate-100">
      <div className="text-center space-y-6">
        <h1 className="text-3xl font-bold">The Argonauts</h1>
        <p className="text-slate-400">Turn logged activity into consistent progress.</p>
        <div className="flex justify-center">
          <GoogleLogin
            onSuccess={handleSuccess}
            onError={() => setError('Google sign-in was cancelled or failed.')}
            theme="filled_black"
          />
        </div>
        {error && <p className="text-red-400">{error}</p>}
      </div>
    </main>
  );
}
