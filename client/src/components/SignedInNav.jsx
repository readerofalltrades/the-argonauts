import { NavLink } from 'react-router';
import { useAuth } from '@/auth/authContext';
import { Button } from '@/components/ui/button';
import './SignedInNav.css';
import CalendarReminders from './CalendarReminders.jsx';

const destinations = [
  { label: 'Profile', to: '/' },
  { label: 'Events', to: '/events' },
  { label: 'Sessions', to: '/timer' },
  { label: 'Calendar', to: '/calendar' },
  { label: 'Leaderboard', to: '/leaderboard' },
  { label: 'Friends', to: '/friends' },
];

export default function SignedInNav() {
  const { logout } = useAuth();

  return (
    <header className="signed-in-topbar">
      <span className="signed-in-wordmark">The Argonauts</span>

      <nav className="signed-in-nav" aria-label="Main navigation">
        {destinations.map(({ label, to }) =>
          to ? (
            <NavLink key={label} to={to} end className="signed-in-nav-link">
              {label}
            </NavLink>
          ) : (
            <Button key={label} type="button" variant="ghost" disabled>
              {label}
            </Button>
          ),
        )}

        <Button
          type="button"
          variant="outline"
          className="signed-in-sign-out"
          onClick={logout}
        >
          Sign out
        </Button>
      </nav>
      <CalendarReminders />
    </header>
  );
}
