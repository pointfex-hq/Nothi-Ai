const express = require('express');
const { randomBytes, randomUUID, scrypt, timingSafeEqual } = require('node:crypto');
const { promisify } = require('node:util');
const store = require('./auth-store');
const { recordAuditLog, getAuditLogs } = store;
const { beginGoogleSignIn, completeGoogleSignIn } = require('./google-auth');
const RequestError = require('./request-error');

const router = express.Router();
const readCredentials = express.json({ limit: '8kb' });
const sessionCookie = 'nothi_session';
const sessionLifetime = 12 * 60 * 60 * 1000;
const deriveKey = promisify(scrypt);
const hashOptions = { N: 32768, r: 8, p: 3, maxmem: 64 * 1024 * 1024 };
const fallbackSalt = randomBytes(16);
const fallbackHash = randomBytes(64);

// ── Environment-Driven Admin and Normal User Initialization ───
async function initializeEnvUsers() {
  const identifier = process.env.SUPER_ADMIN_USERNAME?.trim().toLowerCase();
  const password = process.env.SUPER_ADMIN_PASSWORD;
  if (!store.getSuperAdmin() && (identifier || password)) {
    if (!validIdentifier(identifier) || !validPassword(password) || password.length < 16) {
      throw new Error('Provide a valid SUPER_ADMIN_USERNAME and a bootstrap password of 16–128 characters.');
    }
    const salt = randomBytes(16);
    const hash = await deriveKey(password, salt, 64, hashOptions);
    store.transaction(() => {
      const seeded = store.getSuperAdmin();
      if (seeded) return;
      const existing = store.readAccount(identifier);
      if (existing && !(existing.isEnvAccount && existing.role === 'admin')) {
        throw new Error('Super Admin username belongs to an existing account.');
      }
      const account = {
        id: existing?.id || randomUUID(),
        username: identifier,
        name: existing?.name || 'Super Admin',
        salt: salt.toString('hex'),
        hash: hash.toString('hex'),
        role: 'admin',
        status: 'active',
        createdAt: existing?.createdAt || Date.now(),
        isEnvAccount: true,
      };
      store.saveAccount(account);
      store.revokeAccountSessions(account.id);
      store.markSuperAdmin(account.id);
      recordAuditLog({ action: 'SUPER_ADMIN_SEEDED', targetId: account.id, details: identifier });
    });
  }

  const userEmail = process.env.USER_EMAIL?.trim().toLowerCase();
  const userPassword = process.env.USER_PASSWORD?.trim();
  if (userEmail && userPassword) {
    if (store.readAccount(userEmail)) return;
    const salt = randomBytes(16);
    const hash = await deriveKey(userPassword, salt, 64, hashOptions);
    const userAccount = {
      id: 'env-user',
      username: userEmail,
      name: 'Advocate Rafiqul Islam',
      salt: salt.toString('hex'),
      hash: hash.toString('hex'),
      role: 'user',
      status: 'active',
      createdAt: Date.now(),
      isEnvAccount: true,
    };
    store.transaction(() => {
      if (!store.readAccount(userEmail) && !store.readAccountById(userAccount.id) &&
        !store.wasAccountDeleted(userAccount.id, userEmail)) {
        store.saveAccount(userAccount);
      }
    });
  }
}

function validEmail(value) {
  return typeof value === 'string' && value.length <= 64 &&
    /^[a-z0-9.!#$%&'*+/=?^_`{|}~-]+@[a-z0-9](?:[a-z0-9-]*[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]*[a-z0-9])?)+$/i.test(value) &&
    !value.startsWith('.') && !value.includes('..') && !value.includes('.@');
}

function validIdentifier(value) {
  return validEmail(value) || (typeof value === 'string' && /^[a-z0-9][a-z0-9._-]{2,63}$/i.test(value));
}

function validPassword(value) {
  return typeof value === 'string' && value.length >= 8 && value.length <= 128 && /\S/u.test(value);
}

function getCredentials(request, registration = false) {
  const { username, email, password, acknowledgeScope } = request.body ?? {};
  const raw = email ?? username;
  const identifier = typeof raw === 'string' ? raw.trim().toLowerCase() : '';
  if (!(registration ? validEmail(identifier) : validIdentifier(identifier))) {
    throw new RequestError(400, registration ? 'Enter a valid email address.' : 'Enter a valid username or email address.');
  }
  if (!validPassword(password)) {
    throw new RequestError(400, 'Use a password between 8 and 128 characters.');
  }
  if (acknowledgeScope !== true) {
    throw new RequestError(400, 'Confirm that you understand the scope of Nothi AI.');
  }
  return { username: identifier, password };
}

function requireEditableAccount(account) {
  if (account.isSuperAdmin) throw new RequestError(403, 'The Super Admin account cannot be modified.');
}

function publicUser(account) {
  const isAdmin = account.role === 'admin' || Boolean(account.isSuperAdmin);
  const plan = isAdmin ? 'pro' : (account.plan || 'free');
  const trialStatus = isAdmin ? 'approved' : (account.trialStatus || 'none');
  const defaultAllowance = plan === 'pro' ? 999999 : 0;
  const rawAllowance = Number(account.messageAllowance ?? defaultAllowance);
  const messageAllowance = isAdmin || plan === 'pro'
    ? Math.max(999999, Number.isFinite(rawAllowance) ? rawAllowance : 999999)
    : Math.max(0, Number.isFinite(rawAllowance) ? rawAllowance : 0);
  const messagesUsed = Math.max(0, Number(account.messagesUsed ?? 0));
  const remainingMessages = Math.max(0, messageAllowance - messagesUsed);
  return {
    id: account.id,
    name: account.name || (account.username.split('@')[0]),
    username: account.username,
    email: account.username,
    role: account.role,
    isSuperAdmin: Boolean(account.isSuperAdmin),
    status: account.status || 'active',
    createdAt: account.createdAt || Date.now(),
    isEnvAccount: Boolean(account.isEnvAccount),
    plan,
    trialStatus,
    messageAllowance,
    messagesUsed,
    remainingMessages,
    trialRequestedAt: account.trialRequestedAt ?? null,
    trialReason: account.trialReason ?? null,
  };
}

function hasChatAccess(user) {
  if (!user) return false;
  if (user.role === 'admin' || user.isSuperAdmin || user.plan === 'pro') return true;
  return user.trialStatus === 'approved' && user.remainingMessages > 0;
}

function trialRequiredMessage(user) {
  if (!user) return 'Sign in to continue.';
  if (user.trialStatus === 'pending') {
    return 'Your free trial request is pending admin approval.';
  }
  if (user.trialStatus === 'approved' && user.remainingMessages <= 0) {
    return 'Your message allowance is exhausted. Contact an admin or upgrade your plan.';
  }
  return 'Free trial approval or an active plan is required to send messages.';
}

function requireChatAccess(_request, response, next) {
  const user = response.locals.user;
  if (!hasChatAccess(user)) {
    return response.status(403).json({
      code: 'TRIAL_REQUIRED',
      error: trialRequiredMessage(user),
    });
  }
  next();
}

function consumeMessageQuota(user) {
  if (!user || user.role === 'admin' || user.isSuperAdmin || user.plan === 'pro') return true;
  return store.incrementMessagesUsed(user.id);
}

function getSessionToken(request) {
  return /(?:^|;\s*)nothi_session=([A-Za-z0-9_-]{43})(?=;|$)/.exec(request.get('Cookie') ?? '')?.[1];
}

function currentUser(request) {
  const token = getSessionToken(request);
  const session = store.getSession(token);
  if (!session) return null;
  const now = Date.now();
  if (session.expiresAt <= now) {
    store.expireSession(token, now);
    return null;
  }
  const account = store.readAccountById(session.accountId);
  if (!account || account.status !== 'active') {
    return null;
  }
  return publicUser(account);
}

function cookieOptions(request) {
  const isProduction = process.env.NODE_ENV === 'production';
  const isHttps = request.secure || request.get('x-forwarded-proto') === 'https';
  const isCrossSite = request.get('sec-fetch-site') === 'cross-site' || process.env.COOKIE_SAMESITE_NONE === 'true';

  return {
    httpOnly: true,
    secure: isProduction ? (isHttps || true) : isHttps,
    sameSite: isCrossSite && (isHttps || isProduction) ? 'none' : 'lax',
    path: '/',
  };
}

function startSession(request, response, account, status) {
  const now = Date.now();
  const token = randomBytes(32).toString('base64url');
  const user = store.transaction(() => {
    if (status === 201) {
      if (store.readAccount(account.username)) {
        throw new RequestError(409, 'An account with this email already exists. Please sign in instead.');
      }
      store.registerAccount(account, request.body.acknowledgeScope);
    }

    const current = store.readAccountById(account.id);
    if (!current || current.hash !== account.hash) {
      throw new RequestError(401, 'The email/username or password you entered is incorrect.');
    }
    if (current.status !== 'active') {
      throw new RequestError(403, 'Your account has been suspended or restricted. Please contact an administrator.');
    }

    recordSession(request, current, token, now, status === 201 ? 'USER_REGISTERED' : 'USER_LOGIN');
    return publicUser(current);
  });
  response.cookie(sessionCookie, token, { ...cookieOptions(request), maxAge: sessionLifetime });
  response.status(status).json({ user });
}

function recordSession(request, account, token, now, action) {
  store.deleteExpiredSessions(now);
  store.deleteSession(getSessionToken(request), 'SESSION_REPLACED', now);
  store.createSession(token, account.id, now, now + sessionLifetime);
  recordAuditLog({ action, targetId: account.id, details: account.username });
}

async function handleGoogleCallback(request, response) {
  const { profile, origin } = await completeGoogleSignIn(request, response);
  const email = profile.email.trim().toLowerCase();
  if (!validEmail(email)) throw new RequestError(400, 'Google returned an unsupported email address.');

  const token = randomBytes(32).toString('base64url');
  const now = Date.now();
  store.transaction(() => {
    let account = store.findGoogleAccount(profile.sub);
    if (account) {
      if (account.status !== 'active' || account.role !== 'user' || account.isSuperAdmin) {
        throw new RequestError(403, 'Google sign-in is unavailable for this account.');
      }
    } else {
      if (store.readAccount(email)) {
        throw new RequestError(409, 'An account already uses this email. Sign in with your existing method.');
      }
      const displayName = typeof profile.name === 'string'
        ? profile.name.replace(/[\p{Cc}]/gu, '').trim().slice(0, 80)
        : '';
      account = {
        id: randomUUID(), username: email, name: displayName || email.split('@')[0],
        salt: randomBytes(16).toString('hex'), hash: randomBytes(64).toString('hex'),
        role: 'user', status: 'active', createdAt: now, isEnvAccount: false,
      };
      store.registerGoogleAccount(account, profile.sub);
      recordAuditLog({ action: 'USER_REGISTERED', targetId: account.id, details: account.username });
    }
    recordSession(request, account, token, now, 'GOOGLE_LOGIN');
  });

  response.cookie(sessionCookie, token, { ...cookieOptions(request), maxAge: sessionLifetime });
  response.redirect(303, new URL('/dashboard', origin).href);
}

function requireUser(request, response, next) {
  const token = getSessionToken(request);
  if (!token) return response.status(401).json({ error: 'Sign in to continue.' });

  const session = store.getSession(token);
  const now = Date.now();
  if (!session || session.expiresAt <= now) {
    if (session) store.expireSession(token, now);
    return response.status(401).json({ error: 'Sign in to continue.' });
  }

  const account = store.readAccountById(session.accountId);
  if (!account) {
    response.clearCookie(sessionCookie, cookieOptions(request));
    return response.status(401).json({ error: 'Your account no longer exists.' });
  }

  if (account.status !== 'active') {
    response.clearCookie(sessionCookie, cookieOptions(request));
    return response.status(403).json({ error: 'Your account is restricted by an administrator.' });
  }

  response.locals.user = publicUser(account);
  next();
}

async function handleRegister(request, response) {
  const { username, password } = getCredentials(request, true);
  const name = typeof request.body.name === 'string' ? request.body.name.trim() : '';
  if (!name || name.length > 80 || /[\p{Cc}]/u.test(name)) {
    throw new RequestError(400, 'Enter a name between 1 and 80 characters.');
  }
  if (store.readAccount(username)) {
    throw new RequestError(409, 'An account with this email already exists. Please sign in instead.');
  }

  const salt = randomBytes(16);
  const hash = await deriveKey(password, salt, 64, hashOptions);
  const account = {
    id: randomUUID(),
    username,
    name,
    salt: salt.toString('hex'),
    hash: hash.toString('hex'),
    role: 'user',
    status: 'active',
    createdAt: Date.now(),
    isEnvAccount: false,
  };
  startSession(request, response, account, 201);
}

async function handleSignIn(request, response) {
  const { username, password } = getCredentials(request);
  const account = store.readAccount(username);
  const salt = account ? Buffer.from(account.salt, 'hex') : fallbackSalt;
  const expected = account ? Buffer.from(account.hash, 'hex') : fallbackHash;
  const hash = await deriveKey(password, salt, 64, hashOptions);
  if (!timingSafeEqual(hash, expected) || !account || store.isGoogleAccount(account.id)) {
    throw new RequestError(401, 'The email/username or password you entered is incorrect.');
  }
  startSession(request, response, account, 200);
}

function handleSignOut(request, response) {
  const token = getSessionToken(request);
  store.transaction(() => store.deleteSession(token, 'USER_LOGOUT'));
  response.clearCookie(sessionCookie, cookieOptions(request));
  response.json({ user: null });
}

// ── Profile and Security Update Endpoint ───
router.get('/settings', requireUser, (_request, response) => {
  response.json({ user: response.locals.user });
});

router.patch(['/profile', '/settings'], requireUser, readCredentials, async (request, response) => {
  const user = response.locals.user;
  const account = store.readAccount(user.username.toLowerCase());
  if (!account) throw new RequestError(404, 'Account not found.');

  requireEditableAccount(account);
  const originalHash = account.hash;
  const { name, currentPassword, newPassword } = request.body || {};

  // Display Name Update
  if (name !== undefined) {
    if (typeof name !== 'string' || !name.trim() || name.trim().length > 80 || /[\p{Cc}]/u.test(name)) {
      throw new RequestError(400, 'Enter a name between 1 and 80 characters.');
    }
    account.name = name.trim();
  }

  // Password Update
  if (newPassword !== undefined) {
    if (store.isGoogleAccount(account.id)) {
      throw new RequestError(400, 'Manage your Google password through your Google account.');
    }
    if (account.isEnvAccount) {
      throw new RequestError(400, 'Password for environment-seeded accounts is managed via .env configuration.');
    }
    if (!validPassword(newPassword)) {
      throw new RequestError(400, 'Use a new password between 8 and 128 characters.');
    }
    if (!validPassword(currentPassword)) {
      throw new RequestError(400, 'Enter your current password to confirm changes.');
    }

    const salt = Buffer.from(account.salt, 'hex');
    const expected = Buffer.from(account.hash, 'hex');
    const hash = await deriveKey(currentPassword, salt, 64, hashOptions);
    if (!timingSafeEqual(hash, expected)) {
      throw new RequestError(400, 'Current password verification failed.');
    }

    const newSalt = randomBytes(16);
    const newHash = await deriveKey(newPassword, newSalt, 64, hashOptions);
    account.salt = newSalt.toString('hex');
    account.hash = newHash.toString('hex');
  }

  const updated = store.updateProfile(account, originalHash);
  if (!updated) throw new RequestError(409, 'Your account changed. Sign in again to continue.');
  response.json({ user: publicUser(updated) });
});

router.get('/sessions', requireUser, (request, response) => {
  const currentId = store.getSession(getSessionToken(request))?.id;
  const sessions = store.listSessions(response.locals.user.id, Date.now());
  response.json({ sessions: sessions.map(session => ({ ...session, current: session.id === currentId })) });
});

router.delete('/sessions/:id', requireUser, (request, response) => {
  const user = response.locals.user;
  const { id } = request.params;
  const currentId = store.getSession(getSessionToken(request))?.id;
  store.transaction(() => {
    if (!store.revokeSession(user.id, id, Date.now())) throw new RequestError(404, 'Active session not found.');
  });
  if (currentId === id) response.clearCookie(sessionCookie, cookieOptions(request));
  response.json({ id });
});

router.get('/session', (request, response) => {
  response.json({ user: currentUser(request) });
});

router.post('/google/start', readCredentials, beginGoogleSignIn);
router.get('/google/callback', handleGoogleCallback);
router.post('/register', readCredentials, handleRegister);
router.post('/sign-in', readCredentials, handleSignIn);
router.post('/signin', readCredentials, handleSignIn);
router.post('/login', readCredentials, handleSignIn);
router.post('/sign-out', handleSignOut);
router.post('/logout', handleSignOut);

router.use((error, _request, response, next) => {
  if (response.headersSent) return next(error);
  const message =
    error instanceof RequestError
      ? error.message
      : error.status === 400
      ? 'Enter a valid username and password.'
      : error.status === 413
      ? 'The sign-in details are too large.'
      : 'The account request could not be completed. Try again.';
  response.status(error.status || 500).json({ error: message });
});

// ── Admin Lifecycle Operations ───
function listUsers() {
  return store.listAccounts().map(publicUser);
}

function getModerationTarget(id) {
  const account = store.readAccountById(id);
  if (!account) throw new RequestError(404, 'User account not found.');
  requireEditableAccount(account);
  if (account.role !== 'user') throw new RequestError(403, 'Only standard user accounts can be moderated.');
  return account;
}

const moderationEvents = {
  active: 'USER_REACTIVATED',
  suspended: 'USER_SUSPENDED',
  banned: 'USER_BANNED',
};

function updateUserStatus(userId, status, actorId) {
  return store.transaction(() => {
    const account = getModerationTarget(userId);
    if (typeof status !== 'string' || !Object.hasOwn(moderationEvents, status)) {
      throw new RequestError(400, 'Status must be active, suspended, or banned.');
    }
    if (account.status === status) return publicUser(account);
    store.setStatus(userId, status);
    recordAuditLog({
      action: moderationEvents[status], adminId: actorId, targetId: userId,
      details: `Account ${account.username} marked ${status}`,
    });
    return publicUser(store.readAccountById(userId));
  });
}

function deleteUser(userId, actorId) {
  return store.transaction(() => {
    const account = getModerationTarget(userId);
    store.deleteAccount(userId);
    store.resolveAdminNotificationsForUser(userId, ['ACCOUNT_DELETION_REQUESTED'], 'approved');
    recordAuditLog({
      action: 'USER_DELETED', adminId: actorId, targetId: userId,
      details: `Account ${account.username} permanently deleted`,
    });
    return { success: true, id: userId };
  });
}

function parseQuotaInteger(value, fallback = undefined) {
  if (value === undefined) return fallback;
  const parsed = typeof value === 'number' ? value : Number(value);
  if (!Number.isInteger(parsed) || parsed < 0 || parsed > 1000000) {
    throw new RequestError(400, 'Message allowance must be a whole number between 0 and 1,000,000.');
  }
  return parsed;
}

const PLAN_DEFAULT_QUOTAS = {
  free: 0,
  basic: 50,
  plus: 250,
  pro: 999999,
};

function decideUserTrial(userId, decision, messageAllowance, actorId) {
  if (decision !== 'approved' && decision !== 'rejected') {
    throw new RequestError(400, "Decision must be 'approved' or 'rejected'.");
  }
  const allowance = decision === 'approved' ? parseQuotaInteger(messageAllowance, 3) : 0;
  return store.transaction(() => {
    const account = getModerationTarget(userId);
    const updated = store.setTrialDecision(userId, decision, allowance);
    recordAuditLog({
      action: decision === 'approved' ? 'TRIAL_APPROVED' : 'TRIAL_REJECTED',
      adminId: actorId,
      targetId: userId,
      details: decision === 'approved'
        ? `Approved trial for ${account.username} with ${allowance} messages`
        : `Rejected trial for ${account.username}`,
    });
    store.resolveAdminNotificationsForUser(userId, ['TRIAL_REQUESTED'], decision);
    store.createNotification({
      recipientUserId: userId,
      type: decision === 'approved' ? 'TRIAL_APPROVED' : 'TRIAL_REJECTED',
      title: decision === 'approved' ? 'Free Trial Approved' : 'Free Trial Request Declined',
      message: decision === 'approved'
        ? `Your free trial has been approved with ${allowance} messages.`
        : 'Your free trial request was declined by an administrator.',
    });
    return publicUser(updated);
  });
}

function decideUserPlanRequest(userId, decision, plan, actorId) {
  if (decision !== 'approved' && decision !== 'rejected') {
    throw new RequestError(400, "Decision must be 'approved' or 'rejected'.");
  }
  const planId = typeof plan === 'string' ? plan.trim().toLowerCase() : '';
  const storedPlan = planId ? store.getPlan(planId) : null;
  if (decision === 'approved' && !storedPlan && !Object.hasOwn(PLAN_DEFAULT_QUOTAS, planId)) {
    throw new RequestError(400, 'Select a valid plan.');
  }
  const planName = storedPlan?.name ?? (planId ? planId.charAt(0).toUpperCase() + planId.slice(1) : 'Requested');
  return store.transaction(() => {
    const account = getModerationTarget(userId);
    let updated = account;
    if (decision === 'approved') {
      const allowance = storedPlan?.messageAllowance ?? PLAN_DEFAULT_QUOTAS[planId] ?? 50;
      updated = store.setUserPlan(userId, planId, allowance);
      recordAuditLog({
        action: 'PLAN_APPROVED',
        adminId: actorId,
        targetId: userId,
        details: `Approved ${planName} plan request (${allowance} messages) for ${account.username}`,
      });
      store.createNotification({
        recipientUserId: userId,
        type: 'PLAN_APPROVED',
        title: 'Plan Request Approved',
        message: `Your request for the ${planName} plan has been approved.`,
      });
    } else {
      recordAuditLog({
        action: 'PLAN_REJECTED',
        adminId: actorId,
        targetId: userId,
        details: `Declined ${planName} plan request for ${account.username}`,
      });
      store.createNotification({
        recipientUserId: userId,
        type: 'PLAN_REJECTED',
        title: 'Plan Request Declined',
        message: `Your request for the ${planName} plan was declined by an administrator.`,
      });
    }
    store.resolveAdminNotificationsForUser(userId, ['PLAN_REQUESTED'], decision);
    store.resolvePlanRequestsForUser(userId, decision);
    return publicUser(updated);
  });
}

function updateUserQuota(userId, messageAllowance, resetUsed, actorId) {
  const allowance = parseQuotaInteger(messageAllowance);
  if (allowance === undefined) {
    throw new RequestError(400, 'Enter a valid message allowance.');
  }
  return store.transaction(() => {
    const account = getModerationTarget(userId);
    const updated = store.setUserQuota(userId, allowance, Boolean(resetUsed));
    recordAuditLog({
      action: 'USER_QUOTA_UPDATED',
      adminId: actorId,
      targetId: userId,
      details: `Set message allowance for ${account.username} to ${allowance}${resetUsed ? ' (usage reset)' : ''}`,
    });
    store.createNotification({
      recipientUserId: userId,
      type: 'QUOTA_UPDATED',
      title: 'Message Allowance Updated',
      message: `An administrator updated your message allowance to ${allowance} messages.`,
    });
    return publicUser(updated);
  });
}

function updateUserPlan(userId, plan, messageAllowance, actorId) {
  const planId = typeof plan === 'string' ? plan.trim().toLowerCase() : '';
  const storedPlan = planId && planId !== 'free' ? store.getPlan(planId) : null;
  if (planId !== 'free' && !Object.hasOwn(PLAN_DEFAULT_QUOTAS, planId) && !storedPlan) {
    throw new RequestError(400, 'Select a valid plan.');
  }
  const defaultAllowance = storedPlan?.messageAllowance ?? PLAN_DEFAULT_QUOTAS[planId] ?? 0;
  const allowance = parseQuotaInteger(messageAllowance, defaultAllowance);
  const planName = storedPlan?.name ?? (planId.charAt(0).toUpperCase() + planId.slice(1));
  return store.transaction(() => {
    const account = getModerationTarget(userId);
    const updated = store.setUserPlan(userId, planId, allowance);
    recordAuditLog({
      action: 'USER_PLAN_UPDATED',
      adminId: actorId,
      targetId: userId,
      details: `Assigned plan ${planName} (${allowance} messages) to ${account.username}`,
    });
    store.createNotification({
      recipientUserId: userId,
      type: 'PLAN_UPDATED',
      title: 'Plan Updated',
      message: `Your account has been assigned to the ${planName} plan (${planId === 'pro' ? 'Unlimited' : `${allowance} messages`}).`,
    });
    return publicUser(updated);
  });
}

const userRouter = express.Router();

userRouter.post('/trial-request', express.json({ limit: '4kb' }), (request, response) => {
  const actor = response.locals.user;
  const rawReason = request.body?.reason;
  const reason = typeof rawReason === 'string' ? rawReason.trim() : '';
  if (reason.length < 10 || reason.length > 500 || /[\p{Cc}]/u.test(reason.replace(/[\r\n\t]/g, ''))) {
    throw new RequestError(400, 'Please provide a reason for your free trial request (10 to 500 characters).');
  }
  const result = store.transaction(() => {
    const account = store.readAccountById(actor.id);
    if (!account) throw new RequestError(404, 'Account not found.');
    if (account.role === 'admin' || account.plan === 'pro') {
      return { user: publicUser(account), message: 'Your account already has full access.' };
    }
    if (account.trialStatus === 'pending') {
      throw new RequestError(409, 'Your free trial request is already pending admin approval.');
    }
    if (account.trialStatus === 'approved') {
      throw new RequestError(409, 'Your free trial has already been approved.');
    }
    const updated = store.requestUserTrial(account.id, reason, Date.now());
    if (!updated) throw new RequestError(409, 'Could not submit free trial request.');
    recordAuditLog({
      action: 'TRIAL_REQUESTED',
      targetId: account.id,
      details: `User ${account.username} requested a free trial. Reason: ${reason}`,
    });
    store.createNotification({
      recipientRole: 'admin',
      type: 'TRIAL_REQUESTED',
      title: 'New Free Trial Request',
      message: `${account.name || account.username} requested a free trial: "${reason}"`,
      meta: { userId: account.id, username: account.username, reason, status: 'pending' },
    });
    return { user: publicUser(updated), message: 'Free trial request submitted for admin approval.' };
  });
  response.json(result);
});

userRouter.post('/plan-request', express.json({ limit: '4kb' }), (request, response) => {
  const actor = response.locals.user;
  const { targetPlanId, billingCycle, paymentMethod, transactionId } = request.body || {};
  const planId = typeof targetPlanId === 'string' ? targetPlanId.trim().toLowerCase() : '';
  const plan = store.getPlan(planId);
  if (!plan) {
    throw new RequestError(400, 'Selected plan could not be found.');
  }
  const methodRaw = typeof paymentMethod === 'string' ? paymentMethod.trim().toLowerCase() : '';
  const methodLabels = { bkash: 'bKash', rocket: 'Rocket', bank: 'Bank / Mobile Transfer' };
  if (!Object.hasOwn(methodLabels, methodRaw)) {
    throw new RequestError(400, 'Select a valid payment channel (bKash, Rocket, or Bank / Mobile Transfer).');
  }
  const txId = typeof transactionId === 'string' ? transactionId.trim() : '';
  if (txId.length < 6 || txId.length > 64 || /[\p{Cc}]/u.test(txId)) {
    throw new RequestError(400, 'Enter a valid Transaction ID (6 to 64 characters).');
  }
  const cycle = billingCycle === 'yearly' ? 'yearly' : 'monthly';
  const methodLabel = methodLabels[methodRaw];
  store.transaction(() => {
    store.createPlanRequest({
      userId: actor.id,
      username: actor.username,
      targetPlanId: plan.id,
      billingCycle: cycle,
      paymentMethod: methodRaw,
      transactionId: txId,
    });
    recordAuditLog({
      action: 'PLAN_REQUESTED',
      targetId: actor.id,
      details: `User ${actor.username} requested plan ${plan.name} (${cycle}) via ${methodLabel} (TxID: ${txId})`,
    });
    store.createNotification({
      recipientRole: 'admin',
      type: 'PLAN_REQUESTED',
      title: 'Plan Upgrade Request',
      message: `${actor.name || actor.username} requested the ${plan.name} plan (${cycle}) via ${methodLabel} — TxID: ${txId}.`,
      meta: {
        userId: actor.id,
        username: actor.username,
        targetPlanId: plan.id,
        planName: plan.name,
        billingCycle: cycle,
        paymentMethod: methodRaw,
        transactionId: txId,
        status: 'pending',
      },
    });
  });
  response.json({ message: `Your ${plan.name} plan request (TxID: ${txId}) has been sent to the administrator.` });
});

userRouter.post('/delete-request', express.json({ limit: '4kb' }), (request, response) => {
  const actor = response.locals.user;
  if (actor.isSuperAdmin || actor.role === 'admin') {
    throw new RequestError(403, 'Administrator accounts cannot submit self-deletion requests.');
  }
  const rawReason = request.body?.reason;
  const reason = typeof rawReason === 'string' ? rawReason.trim() : '';
  if (reason.length < 10 || reason.length > 500 || /[\p{Cc}]/u.test(reason.replace(/[\r\n\t]/g, ''))) {
    throw new RequestError(400, 'Please provide a reason for account deletion (10 to 500 characters).');
  }
  store.transaction(() => {
    recordAuditLog({
      action: 'ACCOUNT_DELETION_REQUESTED',
      targetId: actor.id,
      details: `User ${actor.username} requested account deletion. Reason: ${reason}`,
    });
    store.createNotification({
      recipientRole: 'admin',
      type: 'ACCOUNT_DELETION_REQUESTED',
      title: 'Account Deletion Request',
      message: `${actor.name || actor.username} requested account deletion: "${reason}"`,
      meta: { userId: actor.id, username: actor.username, reason, status: 'pending' },
    });
  });
  response.json({ message: 'Account deletion request submitted for administrator approval.' });
});

const notificationRouter = express.Router();

notificationRouter.get('/', (_request, response) => {
  const notifications = store.listNotificationsForUser(response.locals.user);
  const unreadCount = notifications.filter(n => !n.isRead).length;
  response.json({ notifications, unreadCount });
});

notificationRouter.post('/read', express.json({ limit: '4kb' }), (request, response) => {
  const id = typeof request.body?.id === 'string' ? request.body.id : undefined;
  const notifications = store.transaction(() => store.markNotificationsRead(response.locals.user, id));
  const unreadCount = notifications.filter(n => !n.isRead).length;
  response.json({ notifications, unreadCount });
});

userRouter.use((error, _request, response, next) => {
  if (response.headersSent) return next(error);
  const message = error instanceof RequestError ? error.message : 'Could not process the user request.';
  response.status(error.status || 500).json({ error: message });
});

module.exports = {
  authRouter: router,
  userRouter,
  notificationRouter,
  initializeEnvUsers,
  requireUser,
  requireChatAccess,
  consumeMessageQuota,
  listUsers,
  updateUserStatus,
  deleteUser,
  decideUserTrial,
  decideUserPlanRequest,
  updateUserQuota,
  updateUserPlan,
  recordAuditLog,
  getAuditLogs,
};
