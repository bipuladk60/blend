import type { WeekDay } from './api';

/** The days one step back and forward from `day`, or null at either end. The week row always ends on today. */
export function dayNav(day: number, week: WeekDay[]): { prev: number | null; next: number | null } {
  const today = week[week.length - 1]?.day ?? day;
  return { prev: day > 1 ? day - 1 : null, next: day < today ? day + 1 : null };
}
