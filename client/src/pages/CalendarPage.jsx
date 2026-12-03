import { useState } from 'react';
import SignedInNav from '@/components/SignedInNav';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import {
  formatCalendarPeriod,
  getCalendarToday,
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
  const [view, setView] = useState(getInitialView);
  const [today, setToday] = useState(getCalendarToday);
  const [date, setDate] = useState(today);
  const [addItemMode, setAddItemMode] = useState(null);
  const showAddItem = addItemMode !== null;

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
    const currentDay = getCalendarToday();
    setToday(currentDay);
    setDate(currentDay);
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
              <h1>Calendar</h1>

              <Button
                type="button"
                className="calendar-primary"
                aria-expanded={showAddItem}
                aria-controls={showAddItem ? 'calendar-add-item' : undefined}
                onClick={() => setAddItemMode('choose')}
              >
                Add item
              </Button>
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

        {showAddItem && (
          <div id="calendar-add-item">
            {addItemMode === 'choose' && (
              <section className="calendar-item-form" aria-labelledby="calendar-add-heading">
                <h2 id="calendar-add-heading">Add item</h2>

                <div className="calendar-form-actions">
                  <Button
                    type="button"
                    className="calendar-primary"
                    onClick={() => setAddItemMode('personal')}
                  >
                    Personal item
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    className="calendar-secondary"
                    onClick={() => setAddItemMode('event')}
                  >
                    Link a joined event
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    className="calendar-secondary"
                    onClick={closeAddItem}
                  >
                    Cancel
                  </Button>
                </div>
              </section>
            )}

            {addItemMode === 'personal' && (
              <CalendarItemForm
                date={date}
                onCancel={closeAddItem}
                onSaved={handleItemSaved}
              />
            )}

            {addItemMode === 'event' && (
              <CalendarLinkEventForm
                onCancel={closeAddItem}
                onSaved={handleItemSaved}
              />
            )}
          </div>
        )}

        <CalendarSchedule
          date={date}
          today={today}
          view={view}
          onOpenDay={openDay}
        />
      </main>
    </div>
  );
}
