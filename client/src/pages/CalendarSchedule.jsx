import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useAuth } from '@/auth/authContext';
import { Card, CardContent } from '@/components/ui/card';
import { api } from '@/lib/api';
import {
  addCalendarDays,
  formatCalendarPeriod,
  getCalendarDates,
} from '@/lib/calendarDates';
import CalendarItemDetails from './CalendarItemDetails.jsx';
import CalendarItemForm from './CalendarItemForm.jsx';

const weekdays = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
const noItems = [];

const timeLabel = new Intl.DateTimeFormat(undefined, {
  timeZone: 'Asia/Dhaka',
  hour: 'numeric',
  minute: '2-digit',
});

const dateTimeLabel = new Intl.DateTimeFormat(undefined, {
  timeZone: 'Asia/Dhaka',
  month: 'short',
  day: 'numeric',
  hour: 'numeric',
  minute: '2-digit',
});

function dateKey(date) {
  return date.toISOString().slice(0, 10);
}

function dhakaMidnight(date) {
  return Date.parse(`${dateKey(date)}T00:00:00+06:00`);
}

function itemsOnDate(items, date) {
  const start = dhakaMidnight(date);
  const end = dhakaMidnight(addCalendarDays(date, 1));

  return items.filter(
    (item) => Date.parse(item.startAt) < end && Date.parse(item.endAt) > start,
  );
}

function formatItemTime(value, date) {
  const timestamp = new Date(value);
  const start = dhakaMidnight(date);
  const end = dhakaMidnight(addCalendarDays(date, 1));
  const formatter = timestamp < start || timestamp >= end
    ? dateTimeLabel
    : timeLabel;

  return formatter.format(timestamp);
}

function CalendarItemButton({ item, isSelected, onSelect }) {
  return (
    <button
      type="button"
      className="calendar-item-trigger"
      aria-expanded={isSelected}
      onClick={() => onSelect(item.itemId)}
    >
      {item.title}
    </button>
  );
}

export default function CalendarSchedule({ date, today, view, onOpenDay }) {
  const { user } = useAuth();
  const [selectedItemId, setSelectedItemId] = useState(null);
  const [isEditing, setIsEditing] = useState(false);

  const dates = getCalendarDates(date, view);
  const from = dateKey(dates[0]);
  const to = dateKey(addCalendarDays(dates.at(-1), 1));

  const { data, isPending, isError, refetch } = useQuery({
    queryKey: ['calendar', 'items', user.id, from, to],
    queryFn: () => api.get(`/calendar/items?from=${from}&to=${to}`),
    retry: false,
  });

  const items = data?.items ?? noItems;
  const selectedItem = items.find((item) => item.itemId === selectedItemId);
  const dayItems = view === 'day' ? itemsOnDate(items, date) : noItems;

  function selectItem(itemId) {
    setIsEditing(false);
    setSelectedItemId((current) => (current === itemId ? null : itemId));
  }

  function closeDetails() {
    setIsEditing(false);
    setSelectedItemId(null);
  }

  function handleSaved(day) {
    setIsEditing(false);
    onOpenDay(day);
  }

  return (
    <>
      <Card className="calendar-schedule">
        <CardContent className="calendar-schedule-content">
          {isPending && <p role="status">Loading schedule…</p>}

          {isError && (
            <div className="calendar-schedule-message">
              <p role="alert">Couldn’t load schedule items.</p>
              <button type="button" onClick={() => refetch()}>
                Try again
              </button>
            </div>
          )}

          {view === 'day' ? (
            !isPending && !isError && (
              dayItems.length === 0 ? (
                <p>No items scheduled for this day.</p>
              ) : (
                <ul className="calendar-day-items">
                  {dayItems.map((item) => (
                    <li
                      className="calendar-item"
                      data-kind={item.kind}
                      key={item.itemId}
                    >
                      <CalendarItemButton
                        item={item}
                        isSelected={selectedItemId === item.itemId}
                        onSelect={selectItem}
                      />

                      <span>
                        <time dateTime={item.startAt}>
                          {formatItemTime(item.startAt, date)}
                        </time>
                        {' – '}
                        <time dateTime={item.endAt}>
                          {formatItemTime(item.endAt, date)}
                        </time>
                        {' · '}
                        {item.kind === 'event' ? 'Linked event' : 'Personal item'}
                      </span>
                    </li>
                  ))}
                </ul>
              )
            )
          ) : (
            <>
              <div className="calendar-weekdays" aria-hidden="true">
                {weekdays.map((weekday) => <span key={weekday}>{weekday}</span>)}
              </div>

              <ul className="calendar-date-grid" aria-label={`${view} dates`}>
                {dates.map((day) => {
                  const isToday = day.getTime() === today.getTime();
                  const outsideMonth =
                    view === 'month' && day.getUTCMonth() !== date.getUTCMonth();

                  return (
                    <li className="calendar-date-tile" key={dateKey(day)}>
                      <button
                        type="button"
                        className="calendar-date-cell"
                        data-outside-month={outsideMonth}
                        aria-current={isToday ? 'date' : undefined}
                        aria-label={`Open ${formatCalendarPeriod(day, 'day')}`}
                        onClick={() => onOpenDay(day)}
                      >
                        <span>{day.getUTCDate()}</span>
                      </button>

                      <ul className="calendar-date-items">
                        {itemsOnDate(items, day).map((item) => (
                          <li
                            className="calendar-item"
                            data-kind={item.kind}
                            key={item.itemId}
                          >
                            <CalendarItemButton
                              item={item}
                              isSelected={selectedItemId === item.itemId}
                              onSelect={selectItem}
                            />
                          </li>
                        ))}
                      </ul>
                    </li>
                  );
                })}
              </ul>
            </>
          )}
        </CardContent>
      </Card>

      {selectedItem && (
        isEditing ? (
          <CalendarItemForm
            key={selectedItem.itemId}
            date={date}
            item={selectedItem}
            onCancel={() => setIsEditing(false)}
            onSaved={handleSaved}
          />
        ) : (
          <CalendarItemDetails
            key={selectedItem.itemId}
            item={selectedItem}
            onEdit={() => setIsEditing(true)}
            onClose={closeDetails}
          />
        )
      )}
    </>
  );
}
