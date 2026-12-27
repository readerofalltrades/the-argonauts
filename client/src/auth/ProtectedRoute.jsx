import { Navigate, Outlet } from 'react-router';
import { useAuth } from './authContext';
import { useTimeZoneSync } from './useTimeZoneSync';

function Message({ children, error = false }) {
  return (
    <main className="app-message">
      <div>
        <p role={error ? 'alert' : 'status'}>{children}</p>
        {error && <button onClick={() => window.location.reload()}>Try again</button>}
      </div>
    </main>
  );
}

export default function ProtectedRoute() {
  const { user, isLoading, isError } = useAuth();
  useTimeZoneSync(user);

  if (isLoading) return <Message>Loading…</Message>;
  if (isError) return <Message error>Couldn’t reach the server.</Message>;
  if (!user) return <Navigate to="/login" replace />;
  return <Outlet />;
}
