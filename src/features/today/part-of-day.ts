/** For an "HH:MM" time. */
export const partOfDay = (time: string) =>
  time < '12:00' ? ('Morning' as const) : time < '17:00' ? ('Afternoon' as const) : ('Night' as const);
