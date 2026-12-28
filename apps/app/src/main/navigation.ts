/** Sign-in and payment pages that must stay in the app window to keep its cookies. */
const IN_APP_HOSTS = ['accounts.google.com', 'checkout.stripe.com', 'billing.stripe.com']

export function isAppUrl(url: string): boolean {
  return url.startsWith('file://') || url.startsWith('http://localhost:3456/')
}

export function allowedInApp(url: string): boolean {
  if (isAppUrl(url)) return true
  try {
    const { protocol, hostname } = new URL(url)
    return protocol === 'https:' && IN_APP_HOSTS.includes(hostname)
  } catch {
    return false
  }
}

export const isWebLink = (url: string): boolean => /^(https?:|mailto:)/i.test(url)
