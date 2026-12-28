/** Today as YYYY-MM-DD in the user's time zone; Workers themselves run in UTC. */
export function localDate(timeZone = 'UTC', now = new Date()): string {
  try {
    return new Intl.DateTimeFormat('en-CA', { timeZone }).format(now)
  } catch {
    return now.toISOString().slice(0, 10)
  }
}
