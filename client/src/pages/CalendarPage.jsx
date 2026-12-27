import { useSearchParams, useLocation } from 'react-router';
import { useAuth } from '@/auth/authContext';
import { calendarDate } from '@/lib/calendarTime';
import { useState } from 'react';
import SignedInNav from '@/components/SignedInNav';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import {
  formatCalendarPeriod,
  moveCalendarDate,
} from '@/lib/calendarDates';
import CalendarSchedule from './CalendarSchedule.jsx';
import './CalendarPage.css';
import CalendarItemForm from './CalendarItemForm.jsx';
import CalendarLinkEventForm from './CalendarLinkEventForm.jsx';

const calendarViews = [
  ['month', 'Month'],
  ['week', 'Week'],
  ['day', 'Day'],
];


function getInitialView() {
  return window.matchMedia('(max-width: 767px)').matches ? 'day' : 'month';
}

export default function CalendarPage() {
  const { user } = useAuth();
  const location = useLocation();
  const [params] = useSearchParams();
  const day = params.get('day');
  const target = day && /^[1-9]\d{3}-\d{2}-\d{2}$/.test(day) && Number.isFinite(Date.parse(day))
    ? day : null;
  return <Calendar key={user.timeZone + location.key} zone={user.timeZone}
    target={target} itemId={target && params.get('item')}
    />;
}

function Calendar({ zone, target, itemId }) {
  const [view, setView] = useState(target ? 'day' : getInitialView);
  const today = calendarDate(Date.now(), zone);
  const [date, setDate] = useState(() => target ? new Date(target + 'T00:00Z') : today);
  const [addItemMode, setAddItemMode] = useState(null);

  function closeAddItem() {
    setAddItemMode(null);
  }

  function handleItemSaved(day) {
    closeAddItem();
    openDay(day);
  }

  function moveDate(direction) {
    setDate((current) => moveCalendarDate(current, view, direction));
  }

  function goToToday() {
    setDate(today);
  }

  function openDay(day) {
    setDate(day);
    setView('day');
  }

  return (
    <div className="calendar-page">
      <SignedInNav />

      <main className="calendar-layout">
        <Card className="calendar-header">
          <CardContent className="calendar-header-content">
            <div className="calendar-title-row">
              <div><h1>Calendar</h1><small>Time zone · {zone}</small></div>
              <div className="calendar-controls">
                <Button variant="outline" onClick={() => setAddItemMode('event')}>Link joined event</Button>
                <Button className="calendar-primary" onClick={() => setAddItemMode('personal')}>Add item</Button>
              </div>
            </div>

            <div className="calendar-toolbar">
              <div
                className="calendar-controls"
                role="group"
                aria-label="Date navigation"
              >
                <Button type="button" variant="outline" onClick={() => moveDate(-1)}>
                  Previous
                </Button>
                <Button type="button" variant="outline" onClick={goToToday}>
                  Today
                </Button>
                <Button type="button" variant="outline" onClick={() => moveDate(1)}>
                  Next
                </Button>
              </div>

              <div
                className="calendar-controls"
                role="group"
                aria-label="Calendar view"
              >
                {calendarViews.map(([value, label]) => (
                  <Button
                    key={value}
                    type="button"
                    variant="outline"
                    aria-pressed={view === value}
                    onClick={() => setView(value)}
                  >
                    {label}
                  </Button>
                ))}
              </div>
            </div>

            <h2 className="calendar-period" aria-live="polite">
              {formatCalendarPeriod(date, view)}
            </h2>
          </CardContent>
        </Card>

        {addItemMode === 'personal' && (
          <CalendarItemForm date={date} onCancel={closeAddItem} onSaved={handleItemSaved} />
        )}
        {addItemMode === 'event' && (
          <CalendarLinkEventForm onCancel={closeAddItem} onSaved={handleItemSaved} />
        )}

        <CalendarSchedule
          itemId={itemId}
          date={date}
          today={today}
          view={view}
          onOpenDay={openDay}
        />
      </main>
    </div>
  );
}
