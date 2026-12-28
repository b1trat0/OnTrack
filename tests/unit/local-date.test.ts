import { expect, it } from 'vitest'
import { localDate } from '../../apps/backend/src/lib/local-date'

it('uses the day in the user time zone, not UTC', () => {
  const lateUtc = new Date('2026-03-01T20:00:00Z')
  expect(localDate('UTC', lateUtc)).toBe('2026-03-01')
  expect(localDate('Asia/Kolkata', lateUtc)).toBe('2026-03-02')
  expect(localDate('Not/AZone', lateUtc)).toBe('2026-03-01')
})
