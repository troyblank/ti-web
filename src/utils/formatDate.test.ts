import { describe, expect, it } from 'vitest'
import { formatDate } from './formatDate'

describe('formatDate', () => {
  it('Writes the date of an ISO timestamp with its year.', () => {
    expect(formatDate('2026-12-04T12:00:00.000Z')).toMatch(/2026/)
  })

  it('Writes different days differently.', () => {
    expect(formatDate('2026-12-04T12:00:00.000Z')).not.toBe(formatDate('2026-12-20T12:00:00.000Z'))
  })
})
