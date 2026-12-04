import { describe, expect, it } from 'vitest'
import { toErrorMessage } from './toErrorMessage'

describe('toErrorMessage', () => {
  it('Uses the message from an Error instance.', () => {
    expect(toErrorMessage(new Error('boom'))).toBe('boom')
  })

  it('Falls back to a generic message for non-Error values.', () => {
    expect(toErrorMessage('boom')).toBe('Unknown error.')
  })
})
