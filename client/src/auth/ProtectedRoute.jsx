import { Navigate, Outlet } from 'react-router';
import { useAuth } from './authContext';
import { useTimeZoneSync } from './useTimeZoneSync';

function Message({ children }) {
  return (
    <main className="min-h-screen grid place-items-center bg-slate-950 text-slate-300">
      <p>{children}</p>
    </main>
  );
}

export default function ProtectedRoute() {
  const { user, isLoading, isError } = useAuth();
  useTimeZoneSync(user);

  if (isLoading) return <Message>Loading…</Message>;
  if (isError) return <Message>Can't reach the server. Is the API running?</Message>;
  if (!user) return <Navigate to="/login" replace />;
  return <Outlet />;
}
