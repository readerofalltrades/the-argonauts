import { Route, Routes } from 'react-router';
import ProtectedRoute from '@/auth/ProtectedRoute';
import ProfilePage from '@/pages/ProfilePage';
import LoginPage from '@/pages/LoginPage';
import CalendarPage from '@/pages/CalendarPage';
import TimerPage from '@/pages/TimerPage';
import EventsPage from '@/pages/EventsPage';
import EventCreatePage from '@/pages/EventCreatePage';
import EventDetailsPage from '@/pages/EventDetailsPage';
import FriendsPage from '@/pages/FriendsPage';
import LeaderboardPage from '@/pages/LeaderboardPage';

export default function App() {
  return (
    <Routes>
      <Route path="/login" element={<LoginPage />} />
      <Route element={<ProtectedRoute />}>
        <Route path="/" element={<ProfilePage />} />
        <Route path="/calendar" element={<CalendarPage />} />
        <Route path="/timer" element={<TimerPage />} />
        <Route path="/events" element={<EventsPage />} />
        <Route path="/events/new" element={<EventCreatePage />} />
        <Route path="/events/:eventId" element={<EventDetailsPage />} />
        <Route path="/events/:eventId/edit" element={<EventCreatePage mode="edit" />} />
        <Route path="/friends" element={<FriendsPage />} />
        <Route path="/leaderboard" element={<LeaderboardPage />} />
      </Route>
    </Routes>
  );
}
