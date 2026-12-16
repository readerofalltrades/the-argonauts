import { useAuth } from '@/auth/authContext';
import TotalScore from '@/components/TotalScore';

export default function HomePage() {
  const { user, logout } = useAuth();

  return (
    <main className="min-h-screen grid place-items-center bg-slate-950 text-slate-100">
      <div className="text-center space-y-4">
        <h1 className="text-3xl font-bold">Welcome, {user.displayName}</h1>
        <p className="text-slate-400">
          {user.email} · {user.role} · <TotalScore userId={user.id} />
        </p>
        <button
          onClick={logout}
          className="rounded bg-slate-800 px-4 py-2 hover:bg-slate-700"
        >
          Sign out
        </button>
      </div>
    </main>
  );
}
