import { expect, it } from 'vitest'
import { passwordResetEmailHtml, verificationEmailHtml } from '../../apps/backend/src/services/email.service'

it.each([verificationEmailHtml, passwordResetEmailHtml])('escapes the user name', (template) => {
  const html = template('<a href="https://evil.test">Click</a>', 'https://ontrack.test/x')
  expect(html).not.toContain('<a href="https://evil.test">')
  expect(html).toContain('&#60;a href=')
})
