import { compare, hash } from 'bcryptjs'
import type { PrismaClient } from '../generated/prisma/client'
import { AppError } from '../lib/http'
import { log } from '../lib/logger'
import { signAccessToken } from '../lib/jwt'
import { digestToken, randomToken } from '../lib/tokens'
import { createEmailSender, createEmailLinkBuilder, passwordResetEmailHtml, verificationEmailHtml } from './email.service'
import { seedDefaultAgents } from './seed.service'
import { deleteBillingCustomer } from './billing.service'
import { disconnectGmail } from './integrations.service'
import type { Env } from '../types'

export const ACCESS_TOKEN_TTL_MS = 15 * 60 * 1000
export const REFRESH_TOKEN_TTL_MS = 30 * 24 * 60 * 60 * 1000
const VERIFY_TOKEN_TTL_MS = 24 * 60 * 60 * 1000
const RESET_TOKEN_TTL_MS = 60 * 60 * 1000
const PASSWORD_ROUNDS = 12

export type SafeUser = {
  id: string
  email: string
  name: string
  emailVerified: boolean
  avatarUrl: string | null
  createdAt: string
}

export type AuthSession = {
  user: SafeUser
  accessToken: string
  /** access token lifetime in seconds */
  expiresIn: number
  refreshToken: string
}

type UserWithTokens = {
  id: string
  email: string
  name: string
  emailVerified: boolean
  avatarUrl: string | null
  createdAt: Date
}

const toSafeUser = (user: UserWithTokens): SafeUser => ({
  id: user.id,
  email: user.email,
  name: user.name,
  emailVerified: user.emailVerified,
  avatarUrl: user.avatarUrl,
  createdAt: user.createdAt.toISOString(),
})

const normalizeEmail = (email: string) => email.trim().toLowerCase()

type EmailContext = { resendApiKey: string; webUrl: string }

const mail = (ctx: EmailContext) => ({
  sender: createEmailSender(ctx.resendApiKey),
  links: createEmailLinkBuilder(ctx.webUrl),
})

interface VerificationMailInput {
  to: string
  name: string
  token: string
}
interface ResetMailInput {
  to: string
  name: string
  token: string
}

const sendVerificationMail = async (ctx: EmailContext, input: VerificationMailInput): Promise<void> => {
  const { sender, links } = mail(ctx)
  await sender.send({
    to: input.to,
    subject: 'Verify your OnTrack email',
    html: verificationEmailHtml(input.name, links.verifyAccount(input.token)),
  })
}

const sendResetMail = async (ctx: EmailContext, input: ResetMailInput): Promise<void> => {
  const { sender, links } = mail(ctx)
  await sender.send({
    to: input.to,
    subject: 'Reset your OnTrack password',
    html: passwordResetEmailHtml(input.name, links.resetPassword(input.token)),
  })
}

async function issueSession(db: PrismaClient, user: UserWithTokens, jwtSecret: string): Promise<AuthSession> {
  const accessToken = await signAccessToken(user.id, jwtSecret)
  const refreshToken = randomToken()
  const refreshTokenDigest = await digestToken(refreshToken)
  await db.session.deleteMany({ where: { userId: user.id, expiresAt: { lt: new Date() } } })
  await db.session.create({
    data: {
      userId: user.id,
      tokenDigest: refreshTokenDigest,
      expiresAt: new Date(Date.now() + REFRESH_TOKEN_TTL_MS),
    },
  })
  return {
    user: toSafeUser(user),
    accessToken,
    expiresIn: ACCESS_TOKEN_TTL_MS / 1000,
    refreshToken,
  }
}

export async function signup(
  db: PrismaClient,
  input: {
    email: string
    name: string
    password: string
    jwtSecret: string
    /** Cloudflare `executionCtx.waitUntil`; without it the worker may exit before the mail is sent. */
    waitUntil?: (promise: Promise<unknown>) => void
  } & EmailContext
): Promise<{ user: SafeUser }> {
  const email = normalizeEmail(input.email)
  const existing = await db.user.findUnique({ where: { email } })
  if (existing) {
    throw new AppError('EMAIL_TAKEN', 'An account with this email already exists.', 409)
  }

  const passwordHash = await hash(input.password, PASSWORD_ROUNDS)
  const user = await db.user.create({
    data: { email, name: input.name.trim(), passwordHash },
  })

  try {
    await seedDefaultAgents(db, user.id)
  } catch (err) {
    log('error', 'default_agent_seed_failed', {
      userId: user.id,
      message: err instanceof Error ? err.message : String(err),
    })
  }

  const rawToken = randomToken()
  const token = await digestToken(rawToken)
  const expiresAt = new Date(Date.now() + VERIFY_TOKEN_TTL_MS)
  await db.emailVerificationToken.upsert({
    where: { userId: user.id },
    create: { userId: user.id, token, expiresAt },
    update: { token, expiresAt },
  })

  const mailPromise = sendVerificationMail(input, { to: email, name: user.name, token: rawToken }).catch(
    (err) => {
      log('error', 'verification_email_failed', {
        message: err instanceof Error ? err.message : String(err),
      })
    }
  )
  // On Workers, awaiting the mail delays the response and a fire-and-forget
  // promise can be cancelled when the isolate is torn down. waitUntil is the
  // only correct middle ground.
  if (input.waitUntil) input.waitUntil(mailPromise)
  else await mailPromise

  return { user: toSafeUser(user) }
}

export async function signin(
  db: PrismaClient,
  input: { email: string; password: string; jwtSecret: string }
): Promise<AuthSession> {
const user = await db.user.findUnique({ where: { email: normalizeEmail(input.email) } })
  if (!user) {
    throw new AppError('INVALID_CREDENTIALS', 'Invalid email or password.', 401)
  }
  const valid = await compare(input.password, user.passwordHash)
  if (!valid) {
    throw new AppError('INVALID_CREDENTIALS', 'Invalid email or password.', 401)
  }
  if (!user.emailVerified) {
    throw new AppError('EMAIL_UNVERIFIED', 'Please verify your email before signing in.', 403)
  }
  return issueSession(db, user, input.jwtSecret)
}

export async function refresh(
  db: PrismaClient,
  input: { refreshToken: string; jwtSecret: string }
): Promise<AuthSession> {
  if (!input.refreshToken) {
    throw new AppError('UNAUTHORIZED', 'Missing refresh token.', 401)
  }
  const digest = await digestToken(input.refreshToken)
  const session = await db.session.findUnique({
    where: { tokenDigest: digest },
    include: { user: true },
  })
  // Deleting the row spends the token, so only one of two parallel calls wins.
  const spent = await db.session.deleteMany({
    where: { tokenDigest: digest, expiresAt: { gte: new Date() } },
  })
  if (!session || spent.count === 0) {
    throw new AppError('UNAUTHORIZED', 'Invalid or expired refresh token.', 401)
  }
  return issueSession(db, session.user, input.jwtSecret)
}

/** Signs out this device. Without a refresh token, signs out every device. */
export async function signout(
  db: PrismaClient,
  userId: string,
  refreshToken?: string
): Promise<void> {
  const tokenDigest = refreshToken ? await digestToken(refreshToken) : undefined
  await db.session.deleteMany({ where: { userId, tokenDigest } })
}

export async function me(db: PrismaClient, userId: string): Promise<SafeUser> {
  const user = await db.user.findUnique({ where: { id: userId } })
  if (!user) throw new AppError('NOT_FOUND', 'User not found.', 404)
  return toSafeUser(user)
}

export async function updateProfile(
  db: PrismaClient,
  userId: string,
  patch: { name?: string; avatarUrl?: string | null }
): Promise<SafeUser> {
  const data: { name?: string; avatarUrl?: string | null } = {}
  if (patch.name !== undefined) data.name = patch.name.trim()
  if (patch.avatarUrl !== undefined) data.avatarUrl = patch.avatarUrl
  const user = await db.user.update({ where: { id: userId }, data })
  return toSafeUser(user)
}

export async function changePassword(
  db: PrismaClient,
  userId: string,
  input: { currentPassword: string; newPassword: string }
): Promise<void> {
  const user = await db.user.findUnique({ where: { id: userId } })
  if (!user) throw new AppError('UNAUTHORIZED', 'Not authenticated.', 401)
  const valid = await compare(input.currentPassword, user.passwordHash)
  if (!valid) throw new AppError('INVALID_PASSWORD', 'Current password is incorrect.', 400)
  const passwordHash = await hash(input.newPassword, PASSWORD_ROUNDS)
  await db.$transaction([
    db.user.update({ where: { id: userId }, data: { passwordHash } }),
    db.session.deleteMany({ where: { userId } }),
  ])
}

/** Full user-owned dataset for a JSON export. Secrets and key ciphertext are excluded. */
export async function exportAccount(db: PrismaClient, userId: string) {
  const user = await db.user.findUnique({ where: { id: userId } })
  if (!user) throw new AppError('NOT_FOUND', 'User not found.', 404)

  const [tasks, appointments, diaryEntries, agents, agentMessages, modelKeys] = await Promise.all([
    db.task.findMany({ where: { userId }, orderBy: [{ status: 'asc' }, { position: 'asc' }] }),
    db.appointment.findMany({ where: { userId }, orderBy: [{ date: 'asc' }, { startTime: 'asc' }] }),
    db.diaryEntry.findMany({ where: { userId }, orderBy: [{ date: 'desc' }, { createdAt: 'desc' }] }),
    db.agent.findMany({ where: { userId }, include: { tools: true } }),
    db.agentMessage.findMany({ where: { userId }, orderBy: { createdAt: 'desc' } }),
    db.modelKey.findMany({
      where: { userId },
      select: { id: true, provider: true, label: true, defaultModel: true, createdAt: true },
    }),
  ])

  return {
    exportedAt: new Date().toISOString(),
    user: toSafeUser(user),
    tasks,
    appointments,
    // The export needs no password, so hidden entries leave without their text.
    diaryEntries: diaryEntries.map((entry) => (entry.hidden ? { ...entry, content: '' } : entry)),
    agents,
    agentMessages,
    modelKeys,
  }
}

/**
 * Deletes the account and every related row. Requires the current password.
 * Billing stops first: if Stripe fails, the account stays so nobody pays for a
 * login that no longer exists.
 */
export async function deleteAccount(
  db: PrismaClient,
  userId: string,
  password: string,
  env: Env
): Promise<void> {
  const user = await db.user.findUnique({ where: { id: userId } })
  if (!user) throw new AppError('UNAUTHORIZED', 'Not authenticated.', 401)
  const valid = await compare(password, user.passwordHash)
  if (!valid) throw new AppError('INVALID_PASSWORD', 'Password is incorrect.', 403)
  await deleteBillingCustomer(db, userId, env)
  await disconnectGmail(db, userId, env)
  await db.user.delete({ where: { id: userId } })
}

export async function verifyEmail(db: PrismaClient, token: string): Promise<void> {
  const digest = await digestToken(token)
  const record = await db.emailVerificationToken.findUnique({ where: { token: digest } })
  if (!record || record.expiresAt.getTime() < Date.now()) {
    throw new AppError('INVALID_VERIFICATION', 'Invalid or expired verification link.', 400)
  }
  await db.$transaction([
    db.user.update({ where: { id: record.userId }, data: { emailVerified: true } }),
    db.emailVerificationToken.delete({ where: { id: record.id } }),
  ])
}

export async function resendVerificationEmail(
  db: PrismaClient,
  input: { email: string } & EmailContext
): Promise<void> {
  const user = await db.user.findUnique({ where: { email: normalizeEmail(input.email) } })
  if (!user) return
  const rawToken = randomToken()
  const token = await digestToken(rawToken)
  const expiresAt = new Date(Date.now() + VERIFY_TOKEN_TTL_MS)
  await db.emailVerificationToken.upsert({
    where: { userId: user.id },
    create: { userId: user.id, token, expiresAt },
    update: { token, expiresAt },
  })
  await sendVerificationMail(input, { to: user.email, name: user.name, token: rawToken })
}

export async function forgotPassword(
  db: PrismaClient,
  input: { email: string } & EmailContext
): Promise<void> {
  const user = await db.user.findUnique({ where: { email: normalizeEmail(input.email) } })
  if (!user) return
  const rawToken = randomToken()
  const token = await digestToken(rawToken)
  const expiresAt = new Date(Date.now() + RESET_TOKEN_TTL_MS)
  await db.passwordResetToken.upsert({
    where: { userId: user.id },
    create: { userId: user.id, token, expiresAt },
    update: { token, expiresAt },
  })
  await sendResetMail(input, { to: user.email, name: user.name, token: rawToken })
}

export async function resetPassword(
  db: PrismaClient,
  input: { token: string; newPassword: string }
): Promise<void> {
  const digest = await digestToken(input.token)
  const record = await db.passwordResetToken.findUnique({ where: { token: digest } })
  if (!record || record.expiresAt.getTime() < Date.now()) {
    throw new AppError('INVALID_RESET_TOKEN', 'Invalid or expired reset link.', 400)
  }
  const passwordHash = await hash(input.newPassword, PASSWORD_ROUNDS)
  await db.$transaction([
    db.user.update({ where: { id: record.userId }, data: { passwordHash } }),
    db.session.deleteMany({ where: { userId: record.userId } }),
    db.passwordResetToken.delete({ where: { id: record.id } }),
  ])
}