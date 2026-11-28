const express = require('express');
const {
  requireUser,
  listUsers,
  updateUserStatus,
  deleteUser,
  decideUserTrial,
  decideUserPlanRequest,
  updateUserQuota,
  updateUserPlan,
  getAuditLogs,
} = require('./auth');
const { getUserChatCount } = require('./chats');
const { getUserUsage, getRecordedTokenUsage } = require('./ask-quota');
const { readAccountById, listPlans, getPlan, savePlan, listPlanRequests, recordAuditLog } = require('./auth-store');
const { getUsageLimits, saveUsageLimits } = require('./usage-limit-settings');
const RequestError = require('./request-error');

const router = express.Router();

router.use(requireUser, (_request, response, next) => {
  if (response.locals.user.role !== 'admin') {
    return response.status(403).json({ error: 'Administrator access is required.' });
  }
  next();
});

router.get('/users', (request, response) => {
  const { status } = request.query;
  if (status !== undefined && !['active', 'suspended', 'banned'].includes(status)) {
    throw new RequestError(400, 'Status must be active, suspended, or banned.');
  }
  const recordedUsage = getRecordedTokenUsage();
  const users = listUsers()
    .filter(user => status === undefined || user.status === status)
    .map(user => ({
      ...user,
      chatCount: getUserChatCount(user.id),
      ...(recordedUsage.get(user.id) ?? { recordedTokensToday: 0, recordedTokensTotal: 0 }),
    }));
  response.json(users);
});

router.get('/users/:id/usage', async (request, response) => {
  const { id } = request.params;
  if (!readAccountById(id)) throw new RequestError(404, 'User account not found.');
  response.json({
    ...(await getUserUsage(id)),
    ...(getRecordedTokenUsage().get(id) ?? { recordedTokensToday: 0, recordedTokensTotal: 0 }),
  });
});

router.patch('/users/:id/status', express.json({ limit: '4kb' }), (request, response) => {
  const currentAdmin = response.locals.user;
  const targetUserId = request.params.id;
  const { status } = request.body || {};

  if (targetUserId === currentAdmin.id && !currentAdmin.isSuperAdmin) {
    throw new RequestError(400, 'You cannot suspend or modify the status of your own account.');
  }

  const updated = updateUserStatus(targetUserId, status, currentAdmin.id);
  response.json(updated);
});

router.delete('/users/:id', (request, response) => {
  const currentAdmin = response.locals.user;
  const targetUserId = request.params.id;

  if (targetUserId === currentAdmin.id && !currentAdmin.isSuperAdmin) {
    throw new RequestError(400, 'You cannot delete your own account.');
  }

  response.json(deleteUser(targetUserId, currentAdmin.id));
});

router.post('/users/:id/trial-decision', express.json({ limit: '4kb' }), (request, response) => {
  const currentAdmin = response.locals.user;
  const targetUserId = request.params.id;
  const { decision, messageAllowance } = request.body || {};
  response.json(decideUserTrial(targetUserId, decision, messageAllowance, currentAdmin.id));
});

router.post('/users/:id/plan-decision', express.json({ limit: '4kb' }), (request, response) => {
  const currentAdmin = response.locals.user;
  const targetUserId = request.params.id;
  const { decision, plan } = request.body || {};
  response.json(decideUserPlanRequest(targetUserId, decision, plan, currentAdmin.id));
});

router.patch('/users/:id/quota', express.json({ limit: '4kb' }), (request, response) => {
  const currentAdmin = response.locals.user;
  const targetUserId = request.params.id;
  const { messageAllowance, resetUsed } = request.body || {};
  response.json(updateUserQuota(targetUserId, messageAllowance, resetUsed, currentAdmin.id));
});

router.patch('/users/:id/plan', express.json({ limit: '4kb' }), (request, response) => {
  const currentAdmin = response.locals.user;
  const targetUserId = request.params.id;
  const { plan, messageAllowance } = request.body || {};
  response.json(updateUserPlan(targetUserId, plan, messageAllowance, currentAdmin.id));
});

function validatePlanPayload(body, forcedId) {
  const id = (forcedId || body?.id || body?.name || '')
    .toString()
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9_-]+/g, '-')
    .replace(/^-+|-+$/g, '');
  const name = typeof body?.name === 'string' ? body.name.trim() : '';
  if (!id || !name) throw new RequestError(400, 'Plan name is required.');
  const priceMonthlyBdt = Number(body?.priceMonthlyBdt ?? 0);
  const priceYearlyBdt = Number(body?.priceYearlyBdt ?? priceMonthlyBdt * 10);
  const messageAllowance = Number(body?.limits?.dailyChatQuestions ?? body?.messageAllowance ?? 50);
  if (!Number.isInteger(priceMonthlyBdt) || priceMonthlyBdt < 0) {
    throw new RequestError(400, 'Monthly price must be a whole non-negative number.');
  }
  if (!Number.isInteger(priceYearlyBdt) || priceYearlyBdt < 0) {
    throw new RequestError(400, 'Yearly price must be a whole non-negative number.');
  }
  if (!Number.isInteger(messageAllowance) || messageAllowance < 0 || messageAllowance > 1000000) {
    throw new RequestError(400, 'Message allowance must be a whole number between 0 and 1,000,000.');
  }
  const features = Array.isArray(body?.features)
    ? body.features.map(f => String(f).trim()).filter(Boolean).slice(0, 12)
    : [];
  const limits = {
    auditsPerMonth: Number(body?.limits?.auditsPerMonth ?? 10),
    dailyChatQuestions: messageAllowance,
    dailyTokenBudget: Number(body?.limits?.dailyTokenBudget ?? Math.max(10000, messageAllowance * 1000)),
    rateLimitPerMinute: Number(body?.limits?.rateLimitPerMinute ?? 15),
    seats: Number(body?.limits?.seats ?? 1),
    docsPerBundle: Number(body?.limits?.docsPerBundle ?? 5),
  };
  return {
    id,
    name,
    tagline: typeof body?.tagline === 'string' ? body.tagline.trim() : '',
    priceMonthlyBdt,
    priceYearlyBdt,
    messageAllowance,
    limits,
    features,
    recommended: Boolean(body?.recommended),
    active: body?.active !== false,
  };
}

router.post('/plans', express.json({ limit: '16kb' }), (request, response) => {
  const payload = validatePlanPayload(request.body);
  if (getPlan(payload.id)) {
    throw new RequestError(409, `A plan with ID "${payload.id}" already exists.`);
  }
  const saved = savePlan(payload);
  recordAuditLog({
    action: 'PLAN_CREATED',
    adminId: response.locals.user.id,
    targetId: saved.id,
    details: `Created plan ${saved.name} (${saved.priceMonthlyBdt} BDT/mo, ${saved.messageAllowance} messages)`,
  });
  response.status(201).json({ plan: saved, plans: listPlans() });
});

router.put('/plans/:id', express.json({ limit: '16kb' }), (request, response) => {
  const payload = validatePlanPayload(request.body, request.params.id);
  const saved = savePlan(payload);
  recordAuditLog({
    action: 'PLAN_UPDATED',
    adminId: response.locals.user.id,
    targetId: saved.id,
    details: `Updated plan ${saved.name} (${saved.priceMonthlyBdt} BDT/mo, ${saved.messageAllowance} messages)`,
  });
  response.json({ plan: saved, plans: listPlans() });
});

router.get('/audit-logs', (_request, response) => {
  response.json(getAuditLogs());
});

router.get('/plan-requests', (_request, response) => {
  response.json(listPlanRequests());
});

let governancePolicies = {
  strictCitationGate: true,
  allowUnverifiedLegalDrafts: false,
  requireAdminApprovalForTrials: true,
  requireAdminApprovalForDeletions: true,
  updatedAt: new Date().toISOString(),
};

router.get('/files', (_request, response) => {
  response.json({ files: [] });
});

router.get('/policies', (_request, response) => {
  response.json(governancePolicies);
});

router.put('/policies', express.json({ limit: '4kb' }), (request, response) => {
  governancePolicies = {
    ...governancePolicies,
    ...(request.body || {}),
    updatedAt: new Date().toISOString(),
  };
  response.json(governancePolicies);
});

const settingsPaths = ['/usage-limits', '/settings'];
router.get(settingsPaths, (_request, response) => {
  response.json(getUsageLimits());
});

function updateSettings(request, response) {
  response.json(saveUsageLimits(request.body, response.locals.user.id));
}

router.put(settingsPaths, express.json({ limit: '4kb' }), updateSettings);
router.post('/usage-limits', express.json({ limit: '4kb' }), updateSettings);

router.use((error, _request, response, next) => {
  if (response.headersSent) return next(error);
  const message = error instanceof RequestError ? error.message : 'Could not process the administrator request.';
  response.status(error.status || 500).json({ error: message });
});

module.exports = router;
