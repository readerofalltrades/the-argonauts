import { useState } from 'react';
import { useAuth } from '@/auth/authContext';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import './ProfilePage.css';
import ProfileJournal from './ProfileJournal.jsx';
import ProfileHeatmap from './ProfileHeatmap.jsx';
import ProfileStreak from './ProfileStreak.jsx';

export default function ProfilePage() {
  const { user, logout } = useAuth();
  const [failedAvatarUrl, setFailedAvatarUrl] = useState(null);

  const initials = user.displayName
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part[0])
    .join('')
    .toUpperCase();

  const showAvatar = user.avatarUrl && user.avatarUrl !== failedAvatarUrl;

  return (
    <main className="profile-page">
      <header className="profile-topbar">
        <span className="profile-wordmark">The Argonauts</span>

        <nav className="profile-nav" aria-label="Main navigation">
          {['Events', 'Calendar', 'Leaderboard', 'Friends'].map((label) => (
            <Button key={label} type="button" variant="ghost" disabled>
              {label}
            </Button>
          ))}

          <Button
            type="button"
            variant="outline"
            className="profile-sign-out"
            onClick={logout}
          >
            Sign out
          </Button>
        </nav>
      </header>

      <div className="profile-layout">
        <Card className="profile-header">
          <CardContent className="profile-header-content">
            <div className="profile-identity">
              <div className="profile-avatar" aria-hidden="true">
                {showAvatar ? (
                  <img
                    src={user.avatarUrl}
                    alt=""
                    onError={() => setFailedAvatarUrl(user.avatarUrl)}
                  />
                ) : (
                  initials
                )}
              </div>

              <div className="profile-identity-text">
                <h1>{user.displayName}</h1>
                <p>{user.exp} EXP</p>
              </div>
            </div>

            <Button type="button" className="profile-browse" disabled>
              Browse events
            </Button>
          </CardContent>
        </Card>
        <section className="profile-overview" aria-label="Activity overview">
          <Card className="profile-panel">
            <CardContent className="profile-panel-content">
              <h2>Streak</h2>
              <ProfileStreak userId={user.id} />
            </CardContent>
          </Card>

          <Card className="profile-panel">
            <CardContent className="profile-panel-content">
              <h2>Activity heatmap</h2>
              <ProfileHeatmap userId={user.id} />
            </CardContent>
          </Card>
        </section>
        <Card
          className="profile-panel profile-journal"
          role="region"
          aria-labelledby="profile-journal-heading"
        >
          <CardContent className="profile-panel-content">
            <div className="profile-journal-heading">
              <h2 id="profile-journal-heading">Activity Journal</h2>

              <Button type="button" variant="ghost" disabled>
                Statistics
              </Button>
            </div>

            <ProfileJournal userId={user.id} />
          </CardContent>
        </Card>
      </div>
    </main>
  );
}
