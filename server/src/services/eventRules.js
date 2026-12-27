// Called with the locked row. Stored timestamps use whole seconds in UTC.
export function generalEditError(event, input, hasHistory) {
  if (!input.endAt) return 'deadline_required';
  if (event.status !== 'draft' && input.status === 'draft') return 'already_published';
  if (hasHistory) {
    if (+new Date(input.startAt) !== +event.startAt) return 'start_locked';
    if (event.endAt && +new Date(input.endAt) < +event.endAt) return 'deadline_locked';
  }
  return null;
}
