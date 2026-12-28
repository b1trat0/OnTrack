import { expect, it } from 'vitest'
import { allowedInApp, isWebLink } from '../../apps/app/src/main/navigation'

it('keeps only the app, Google sign-in and Stripe inside the window', () => {
  expect(allowedInApp('http://localhost:3456/#/notes')).toBe(true)
  expect(allowedInApp('https://accounts.google.com/o/oauth2/v2/auth')).toBe(true)
  expect(allowedInApp('https://evil.test/login')).toBe(false)
  expect(allowedInApp('https://accounts.google.com.evil.test/')).toBe(false)
  expect(isWebLink('javascript:alert(1)')).toBe(false)
})
