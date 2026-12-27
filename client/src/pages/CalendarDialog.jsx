import { useEffect, useRef } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useAuth } from '@/auth/authContext';
import { api } from '@/lib/api';
import { itemRange } from '@/lib/calendarTime';
import './CalendarPage.css';

export default function CalendarDialog({ title, onClose, children }) {
  const dialog = useRef(null);
  useEffect(() => {
    const element = dialog.current;
    element.showModal();
    return () => element.close();
  }, []);
  return (
    <dialog ref={dialog} className="calendar-modal" aria-label={title}
      onCancel={e => { e.preventDefault(); onClose(); }}>
      <div className="calendar-item-form">
        <div className="calendar-title-row">
          <h2>{title}</h2>
          <button type="button" aria-label="Close" onClick={onClose}>×</button>
        </div>
        {children}
      </div>
    </dialog>
  );
}

export function Overlaps({ start, end, exclude }) {
  const { user } = useAuth();
  const params = new URLSearchParams({ start, end });
  const { data, isError, isPending } = useQuery({
    queryKey: ['calendar', 'overlaps', user.id, start, end],
    queryFn: () => api.get('/calendar/overlaps?' + params),
    retry: false,
    gcTime: 0,
  });
  const matches = data?.items.filter(i => i.itemId !== exclude) ?? [];
  return (
    <aside className="calendar-note" aria-live="polite">
      {isError ? 'Couldn’t check overlaps. You can still save.' :
        isPending ? 'Checking your schedule…' :
        !matches.length ? 'No overlapping activities.' : (
          <>
            <strong>Overlaps are allowed</strong>
            <ul>{matches.map(i => <li key={i.itemId}>{i.title} · {itemRange(i, user.timeZone)}</li>)}</ul>
          </>
        )}
    </aside>
  );
}
