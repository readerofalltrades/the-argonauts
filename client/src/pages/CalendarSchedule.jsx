import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useAuth } from '@/auth/authContext';
import { Card, CardContent } from '@/components/ui/card';
import { api } from '@/lib/api';
import { addCalendarDays, formatCalendarPeriod, getCalendarDates } from '@/lib/calendarDates';
import { calendarGroups, coversDay, dateKey, displayTime, itemRange, reminderText } from '@/lib/calendarTime';
import CalendarItemDetails from './CalendarItemDetails';
import CalendarItemForm from './CalendarItemForm';

const weekdays = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
const labels = { event: 'General event', deadline: 'Deadline', personal: 'Personal item' };

function Activities({ items, view, zone, select, openDay }) {
  const day = view === 'day';
  const remaining = view === 'month' ? Math.max(0, items.length - 3) : 0;
  const groups = calendarGroups(items, zone);
  let visible = items.length - remaining;
  return (
    <>
      {groups.map(([heading, group]) => {
        const shown = group.slice(0, visible);
        visible -= shown.length;
        if (!shown.length) return null;
        return (
          <div className="calendar-group" key={heading}>
            <h3>{heading}</h3>
            <ul className={day ? 'calendar-day-items' : 'calendar-date-items'}>
              {shown.map(item => {
                const range = itemRange(item, zone);
                const info = labels[item.kind] + ' · ' + range;
                return (
                  <li className="calendar-item" key={item.itemId} data-kind={item.kind}>
                    <button className="calendar-item-trigger" title={item.title + ' · ' + info}
                      onClick={() => select(item.itemId)}>
                      {view === 'week' && <small>{displayTime(item.startAt, zone, 'time')}</small>}
                      {item.title}
                      {day && (
                        <>
                          <small>{info}</small>
                          <small>Reminder · {reminderText(item.reminderOffsetMinutes, item.kind === 'deadline')}</small>
                        </>
                      )}
                    </button>
                  </li>
                );
              })}
            </ul>
          </div>
        );
      })}
      {remaining > 0 && <button className="calendar-more" onClick={openDay}>+{remaining} more</button>}
    </>
  );
}

export default function CalendarSchedule({ date, today, view, itemId, onOpenDay }) {
  const { user } = useAuth();
  const zone = user.timeZone;
  const [selected, select] = useState(itemId);
  const [editing, setEditing] = useState(false);
  const dates = getCalendarDates(date, view);
  const from = dateKey(dates[0]);
  const to = dateKey(addCalendarDays(dates.at(-1), 1));
  const { data, isPending, isError, refetch } = useQuery({
    queryKey: ['calendar', 'items', user.id, zone, from, to],
    queryFn: () => api.get(`/calendar/items?from=${from}&to=${to}`),
    retry: false,
    refetchInterval: 30000,
  });
  const items = data?.items ?? [];
  const item = items.find(i => i.itemId === selected);

  function close() {
    select(null);
    setEditing(false);
  }

  return (
    <>
      <Card className="calendar-schedule">
        <CardContent className="calendar-schedule-content">
          <div className="calendar-key">
            {Object.entries(labels).map(([kind, label]) => <span key={kind} data-kind={kind}>{label}</span>)}
          </div>
          {isPending ? <p role="status">Loading schedule…</p> : isError ? (
            <div className="calendar-schedule-message" role="alert">
              Couldn’t load schedule. <button onClick={() => refetch()}>Try again</button>
            </div>
          ) : view === 'day' ? (
            items.length ? <Activities items={items} view={view} zone={zone} select={select} /> :
              <p className="empty-state">No activities scheduled for this day.</p>
          ) : (
            <div className="calendar-scroll" tabIndex={0} role="region" aria-label={view + ' schedule'}>
              <div className="calendar-board" data-view={view}>
                <div className="calendar-weekdays" aria-hidden="true">
                  {weekdays.map(weekday => <span key={weekday}>{weekday}</span>)}
                </div>
                <ul className="calendar-date-grid">
                  {dates.map(day => {
                    const key = dateKey(day);
                    return (
                      <li className="calendar-date-tile" key={key}>
                        <button className="calendar-date-cell"
                          data-outside-month={view === 'month' && day.getUTCMonth() !== date.getUTCMonth()}
                          aria-current={+day === +today ? 'date' : undefined}
                          aria-label={'Open ' + formatCalendarPeriod(day, 'day')}
                          onClick={() => onOpenDay(day)}>
                          <span>{day.getUTCDate()}</span>
                        </button>
                        <Activities items={items.filter(i => coversDay(i, key, zone))}
                          view={view} zone={zone} select={select} openDay={() => onOpenDay(day)} />
                      </li>
                    );
                  })}
                </ul>
              </div>
            </div>
          )}
        </CardContent>
      </Card>
      {item && (editing ? (
        <CalendarItemForm item={item} date={date} onCancel={() => setEditing(false)}
          onSaved={day => { close(); onOpenDay(day); }} />
      ) : (
        <CalendarItemDetails item={item} onEdit={() => setEditing(true)} onClose={close} />
      ))}
    </>
  );
}
