import { useEffect } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';

// Tells the server which time zone the member is in, so streaks, the heatmap and statistics use
// their day. If it fails, the zone saved before stays in use until the next page load.
export function useTimeZoneSync(user) {
  const queryClient = useQueryClient();
  const userId = user?.id;
  const savedZone = user?.timeZone;

  useEffect(() => {
    const timeZone = Intl.DateTimeFormat().resolvedOptions().timeZone;
    if (!userId || !timeZone || timeZone === savedZone) return;

    api.put('/profile/time-zone', { timeZone }).then(
      () => {
        queryClient.setQueryData(['me'], (me) => (me?.id === userId ? { ...me, timeZone } : me));
        queryClient.invalidateQueries({ queryKey: ['profile'] });
      },
      () => {},
    );
  }, [userId, savedZone, queryClient]);
}
