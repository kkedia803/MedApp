/** For an "HH:MM" time. */
export const partOfDay = (time: string) => (time < '12:00' ? 'Morning' : time < '17:00' ? 'Afternoon' : 'Night');
