import { useState } from 'react';
import { useAuth } from '@/auth/authContext';
import { Card, CardContent } from '@/components/ui/card';
import './ProfilePage.css';
import ProfileJournal from './ProfileJournal.jsx';
import ProfileHeatmap from './ProfileHeatmap.jsx';
import ProfileStreak from './ProfileStreak.jsx';
import { Tabs } from 'radix-ui';
import ProfileStatistics from './ProfileStatistics.jsx';
import SignedInNav from '@/components/SignedInNav';
import TotalScore from '@/components/TotalScore';

export default function ProfilePage() {
  const { user } = useAuth();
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
    <div className="profile-page">
      <SignedInNav />

      <main className="profile-layout">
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
                <p>Time zone · {user.timeZone}</p>
              </div>
            </div>

            <TotalScore userId={user.id} zone={user.timeZone} />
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
        <Card className="profile-panel profile-journal">
          <CardContent className="profile-panel-content">
            <Tabs.Root className="profile-tabs" defaultValue="journal">
              <Tabs.List className="profile-tab-list" aria-label="Profile activity">
                <Tabs.Trigger className="profile-tab" value="journal">
                  Activity Journal
                </Tabs.Trigger>
                <Tabs.Trigger className="profile-tab" value="statistics">
                  Statistics
                </Tabs.Trigger>
              </Tabs.List>

              <Tabs.Content value="journal">
                <ProfileJournal userId={user.id} zone={user.timeZone} />
              </Tabs.Content>

              <Tabs.Content value="statistics">
                <ProfileStatistics userId={user.id} />
              </Tabs.Content>
            </Tabs.Root>
          </CardContent>
        </Card>
      </main>
    </div>
  );
}
