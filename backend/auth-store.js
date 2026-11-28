const { createHash, randomUUID } = require('node:crypto');
const { closeSync, mkdirSync, openSync, readFileSync } = require('node:fs');
const path = require('node:path');
const { Database, DatabaseSync } = require('node:sqlite');
const { accountsFile, auditLogsFile, chatsFile } = require('./local-data');

const file = path.join(path.dirname(accountsFile), 'auth.sqlite');
mkdirSync(path.dirname(file), { recursive: true, mode: 0o700 });
closeSync(openSync(file, 'a', 0o600));
const SQLiteDatabase = Database ?? DatabaseSync;
const db = new SQLiteDatabase(file);
db.exec('PRAGMA foreign_keys = ON; PRAGMA recursive_triggers = ON; PRAGMA busy_timeout = 5000;');

function transaction(work) {
  db.exec('BEGIN IMMEDIATE');
  try {
    const result = work();
    db.exec('COMMIT');
    return result;
  } catch (error) {
    db.exec('ROLLBACK');
    throw error;
  }
}

function readLegacy(filePath) {
  let contents;
  try {
    contents = readFileSync(filePath, 'utf8');
  } catch (error) {
    if (error.code === 'ENOENT') return [];
    throw error;
  }
  const records = JSON.parse(contents);
  if (!Array.isArray(records)) throw new Error('Expected an array in ' + filePath);
  return records;
}

function saveAccount(account) {
  db.prepare(`
    INSERT INTO accounts (id, username, name, salt, hash, role, status, created_at, is_env_account)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT(id) DO UPDATE SET name = excluded.name, salt = excluded.salt,
      hash = excluded.hash, role = excluded.role, status = excluded.status,
      is_env_account = excluded.is_env_account
  `).run(account.id, account.username.toLowerCase(), account.name || account.username.split('@')[0],
    account.salt, account.hash, account.role || 'user', account.status || 'active',
    account.createdAt || Date.now(), Number(Boolean(account.isEnvAccount)));
}

function recordAuditLog({ id = randomUUID(), action, adminId = null, targetId = null,
  details = '', timestamp = Date.now() }) {
  const event = { id, action, adminId, targetId, details, timestamp };
  db.prepare('INSERT INTO audit_events VALUES (?, ?, ?, ?, ?, ?)')
    .run(id, action, adminId, targetId, details, timestamp);
  return event;
}

const accountColumns = 'id, username, name, salt, hash, role, status, created_at AS createdAt, is_env_account AS isEnvAccount';

transaction(() => {
  const { user_version: version } = db.prepare('PRAGMA user_version').get();
  if (version >= 1 && version <= 5) return;
  if (version !== 0) throw new Error('Unsupported auth database schema version.');
  db.exec(`
    CREATE TABLE accounts (
      id TEXT PRIMARY KEY CHECK (length(trim(id)) > 0),
      username TEXT NOT NULL UNIQUE CHECK (username = lower(trim(username)) AND length(username) > 0),
      name TEXT NOT NULL,
      salt TEXT NOT NULL CHECK (length(salt) = 32 AND salt NOT GLOB '*[^0-9a-f]*'),
      hash TEXT NOT NULL CHECK (length(hash) = 128 AND hash NOT GLOB '*[^0-9a-f]*'),
      role TEXT NOT NULL CHECK (role IN ('user', 'admin')),
      status TEXT NOT NULL CHECK (status IN ('active', 'suspended')),
      created_at INTEGER NOT NULL CHECK (created_at > 0),
      is_env_account INTEGER NOT NULL CHECK (is_env_account IN (0, 1))
    ) STRICT;
    CREATE TABLE sessions (
      token_hash TEXT PRIMARY KEY CHECK (length(token_hash) = 64),
      account_id TEXT NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
      created_at INTEGER NOT NULL,
      expires_at INTEGER NOT NULL CHECK (expires_at > created_at)
    ) STRICT;
    CREATE INDEX sessions_by_account ON sessions(account_id);
    CREATE INDEX sessions_by_expiry ON sessions(expires_at);
    CREATE TABLE audit_events (
      id TEXT PRIMARY KEY,
      action TEXT NOT NULL CHECK (length(trim(action)) > 0),
      adminId TEXT,
      targetId TEXT,
      details TEXT NOT NULL,
      timestamp INTEGER NOT NULL CHECK (timestamp > 0)
    ) STRICT;
    CREATE INDEX audit_events_by_time ON audit_events(timestamp DESC);
  `);
  for (const account of readLegacy(accountsFile)) {
    if (db.prepare('SELECT 1 FROM accounts WHERE username = ? OR id = ?')
      .get(account.username.toLowerCase(), account.id)) {
      throw new Error('Duplicate account in legacy account store.');
    }
    saveAccount(account);
  }
  for (const event of readLegacy(auditLogsFile)) recordAuditLog(event);
  db.exec('PRAGMA user_version = 1');
});

transaction(() => {
  if (db.prepare('PRAGMA user_version').get().user_version >= 2) return;
  db.exec(`
    ALTER TABLE accounts ADD COLUMN is_super_admin INTEGER NOT NULL DEFAULT 0
      CHECK (is_super_admin IN (0, 1) AND (is_super_admin = 0 OR (role = 'admin' AND status = 'active')));
    CREATE UNIQUE INDEX one_super_admin ON accounts(is_super_admin) WHERE is_super_admin = 1;
    CREATE TRIGGER protect_super_admin_update BEFORE UPDATE ON accounts
      WHEN OLD.is_super_admin = 1 BEGIN SELECT RAISE(ABORT, 'Super Admin is immutable'); END;
    CREATE TRIGGER protect_super_admin_delete BEFORE DELETE ON accounts
      WHEN OLD.is_super_admin = 1 BEGIN SELECT RAISE(ABORT, 'Super Admin is immutable'); END;
    ALTER TABLE sessions ADD COLUMN public_id TEXT;
    CREATE UNIQUE INDEX sessions_by_public_id ON sessions(public_id);
  `);
  const assign = db.prepare('UPDATE sessions SET public_id = ? WHERE token_hash = ?');
  for (const row of db.prepare('SELECT token_hash FROM sessions').all()) {
    assign.run(randomUUID(), row.token_hash);
  }
  db.exec('PRAGMA user_version = 2');
});

transaction(() => {
  if (db.prepare('PRAGMA user_version').get().user_version >= 3) return;
  db.exec(`
    CREATE TABLE password_registrations (
      account_id TEXT PRIMARY KEY REFERENCES accounts(id) ON DELETE CASCADE,
      email TEXT NOT NULL CHECK (
        length(email) BETWEEN 5 AND 64 AND email = lower(trim(email))
        AND instr(email, ' ') = 0 AND instr(email, '..') = 0
        AND email GLOB '?*@?*.?*' AND length(email) - length(replace(email, '@', '')) = 1
      ),
      display_name TEXT NOT NULL CHECK (
        length(display_name) BETWEEN 1 AND 80 AND trim(display_name) = display_name
        AND instr(display_name, char(0)) = 0
      ),
      scope_acknowledged INTEGER NOT NULL CHECK (scope_acknowledged = 1)
    ) STRICT;
    PRAGMA user_version = 3;
  `);
});

transaction(() => {
  if (db.prepare('PRAGMA user_version').get().user_version >= 4) return;
  db.exec(`
    CREATE TABLE google_identities (
      subject TEXT PRIMARY KEY CHECK (length(subject) BETWEEN 1 AND 255),
      account_id TEXT NOT NULL UNIQUE REFERENCES accounts(id) ON DELETE CASCADE
    ) STRICT;
    CREATE TABLE google_sign_in_attempts (
      state_hash TEXT PRIMARY KEY,
      verifier TEXT NOT NULL,
      expires_at INTEGER NOT NULL
    ) STRICT;
    CREATE INDEX google_sign_in_attempts_by_expiry ON google_sign_in_attempts(expires_at);
    PRAGMA user_version = 4;
  `);
});

transaction(() => {
  if (db.prepare('PRAGMA user_version').get().user_version >= 5) return;
  db.exec(`
    ALTER TABLE accounts ADD COLUMN is_banned INTEGER NOT NULL DEFAULT 0
      CHECK (is_banned IN (0, 1) AND (is_banned = 0 OR (role = 'user' AND status = 'suspended')));
    CREATE TABLE admin_settings (
      id INTEGER PRIMARY KEY CHECK (id = 1),
      value TEXT NOT NULL CHECK (json_valid(value))
    ) STRICT;
    CREATE TABLE token_usage (
      id TEXT PRIMARY KEY,
      account_id TEXT NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
      timestamp INTEGER NOT NULL,
      tokens INTEGER NOT NULL CHECK (tokens >= 0),
      reconciled INTEGER NOT NULL DEFAULT 0 CHECK (reconciled IN (0, 1))
    ) STRICT;
    CREATE INDEX token_usage_by_account ON token_usage(account_id, timestamp);
    CREATE INDEX audit_events_by_target_action ON audit_events(targetId, action);
    PRAGMA user_version = 5;
  `);
});

transaction(() => {
  const columns = new Set(db.prepare('PRAGMA table_info(accounts)').all().map(col => col.name));
  if (!columns.has('plan')) {
    db.exec("ALTER TABLE accounts ADD COLUMN plan TEXT NOT NULL DEFAULT 'free'");
  }
  if (!columns.has('trial_status')) {
    db.exec("ALTER TABLE accounts ADD COLUMN trial_status TEXT NOT NULL DEFAULT 'none'");
  }
  if (!columns.has('message_allowance')) {
    db.exec('ALTER TABLE accounts ADD COLUMN message_allowance INTEGER NOT NULL DEFAULT 0');
  }
  if (!columns.has('messages_used')) {
    db.exec('ALTER TABLE accounts ADD COLUMN messages_used INTEGER NOT NULL DEFAULT 0');
  }
  if (!columns.has('trial_requested_at')) {
    db.exec('ALTER TABLE accounts ADD COLUMN trial_requested_at INTEGER');
  }
  if (!columns.has('trial_reason')) {
    db.exec('ALTER TABLE accounts ADD COLUMN trial_reason TEXT');
  }
  const hasAdminToFix = db.prepare(
    "SELECT 1 FROM accounts WHERE role = 'admin' AND (plan != 'pro' OR trial_status != 'approved' OR message_allowance < 999999) LIMIT 1"
  ).get();
  if (hasAdminToFix) {
    db.exec(`
      DROP TRIGGER IF EXISTS protect_super_admin_update;
      UPDATE accounts
      SET plan = 'pro',
          trial_status = 'approved',
          message_allowance = CASE WHEN message_allowance < 999999 THEN 999999 ELSE message_allowance END
      WHERE role = 'admin';
      CREATE TRIGGER protect_super_admin_update BEFORE UPDATE ON accounts
        WHEN OLD.is_super_admin = 1 BEGIN SELECT RAISE(ABORT, 'Super Admin is immutable'); END;
    `);
  }

  db.exec(`
    CREATE TABLE IF NOT EXISTS plans (
      id TEXT PRIMARY KEY CHECK (length(trim(id)) > 0),
      name TEXT NOT NULL,
      tagline TEXT NOT NULL DEFAULT '',
      price_monthly_bdt INTEGER NOT NULL DEFAULT 0,
      price_yearly_bdt INTEGER NOT NULL DEFAULT 0,
      message_allowance INTEGER NOT NULL DEFAULT 0,
      limits_json TEXT NOT NULL CHECK (json_valid(limits_json)),
      features_json TEXT NOT NULL CHECK (json_valid(features_json)),
      recommended INTEGER NOT NULL DEFAULT 0 CHECK (recommended IN (0, 1)),
      active INTEGER NOT NULL DEFAULT 1 CHECK (active IN (0, 1)),
      sort_order INTEGER NOT NULL DEFAULT 0,
      updated_at INTEGER NOT NULL
    ) STRICT;

    CREATE TABLE IF NOT EXISTS notifications (
      id TEXT PRIMARY KEY,
      recipient_user_id TEXT,
      recipient_role TEXT,
      type TEXT NOT NULL,
      title TEXT NOT NULL,
      message TEXT NOT NULL,
      meta_json TEXT NOT NULL DEFAULT '{}',
      is_read INTEGER NOT NULL DEFAULT 0 CHECK (is_read IN (0, 1)),
      created_at INTEGER NOT NULL
    ) STRICT;
    CREATE INDEX IF NOT EXISTS notifications_by_recipient ON notifications(recipient_user_id, recipient_role, created_at DESC);

    CREATE TABLE IF NOT EXISTS plan_requests (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      username TEXT NOT NULL,
      target_plan_id TEXT NOT NULL,
      billing_cycle TEXT NOT NULL,
      payment_method TEXT NOT NULL,
      transaction_id TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'pending',
      created_at INTEGER NOT NULL
    ) STRICT;
    CREATE INDEX IF NOT EXISTS plan_requests_by_user ON plan_requests(user_id, created_at DESC);
  `);

  const notifCols = new Set(db.prepare('PRAGMA table_info(notifications)').all().map(c => c.name));
  if (!notifCols.has('meta_json')) {
    db.exec("ALTER TABLE notifications ADD COLUMN meta_json TEXT NOT NULL DEFAULT '{}'");
  }

  const planCount = db.prepare('SELECT COUNT(*) AS count FROM plans').get().count;
  if (planCount === 0) {
    const now = Date.now();
    const seedPlan = db.prepare(`
      INSERT INTO plans (id, name, tagline, price_monthly_bdt, price_yearly_bdt, message_allowance, limits_json, features_json, recommended, active, sort_order, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    const defaults = [
      {
        id: 'basic',
        name: 'Basic',
        tagline: 'For independent advocates getting started with property document review',
        priceMonthlyBdt: 0,
        priceYearlyBdt: 0,
        messageAllowance: 50,
        limits: { auditsPerMonth: 5, dailyChatQuestions: 50, dailyTokenBudget: 50000, rateLimitPerMinute: 10, seats: 1, docsPerBundle: 3 },
        features: ['50 messages per cycle', 'Property Law Database citations', 'Document Scanning (PDF & photo)'],
        recommended: 0,
        active: 1,
        sortOrder: 1,
      },
      {
        id: 'plus',
        name: 'Plus',
        tagline: 'For active legal practices reviewing deeds and khatian records daily',
        priceMonthlyBdt: 1500,
        priceYearlyBdt: 15000,
        messageAllowance: 250,
        limits: { auditsPerMonth: 30, dailyChatQuestions: 250, dailyTokenBudget: 250000, rateLimitPerMinute: 20, seats: 3, docsPerBundle: 8 },
        features: ['250 messages per cycle', 'Priority Property Law Database search', 'Full Document Scanning workspace'],
        recommended: 1,
        active: 1,
        sortOrder: 2,
      },
      {
        id: 'pro',
        name: 'Pro',
        tagline: 'For law chambers requiring unlimited consultations and team governance',
        priceMonthlyBdt: 4500,
        priceYearlyBdt: 45000,
        messageAllowance: 999999,
        limits: { auditsPerMonth: -1, dailyChatQuestions: 999999, dailyTokenBudget: 1000000, rateLimitPerMinute: 60, seats: 10, docsPerBundle: 20 },
        features: ['Unlimited chamber messages', 'Full Document Audit & vetting suite', 'Priority chamber support'],
        recommended: 0,
        active: 1,
        sortOrder: 3,
      },
    ];
    for (const p of defaults) {
      seedPlan.run(
        p.id, p.name, p.tagline, p.priceMonthlyBdt, p.priceYearlyBdt, p.messageAllowance,
        JSON.stringify(p.limits), JSON.stringify(p.features), p.recommended, p.active, p.sortOrder, now
      );
    }
  }
});

function readAdminSettings() {
  const row = db.prepare('SELECT value FROM admin_settings WHERE id = 1').get();
  return row && JSON.parse(row.value);
}

function writeAdminSettings(settings) {
  db.prepare(`
    INSERT INTO admin_settings (id, value) VALUES (1, ?)
    ON CONFLICT(id) DO UPDATE SET value = excluded.value
  `).run(JSON.stringify(settings));
}

function wasAccountDeleted(accountId, username) {
  return Boolean(db.prepare(`
    SELECT 1 FROM audit_events WHERE action = 'USER_DELETED'
    AND (targetId = ? OR details = ?) LIMIT 1
  `).get(accountId, `Account ${username} permanently deleted`));
}

function recordTokenReservation(id, accountId, tokens, timestamp) {
  return transaction(() => {
    const account = readAccountById(accountId);
    if (!account || account.status !== 'active') return undefined;
    db.prepare('INSERT INTO token_usage (id, account_id, timestamp, tokens) VALUES (?, ?, ?, ?)')
      .run(id, accountId, timestamp, tokens);
    recordAuditLog({
      action: 'TOKEN_USAGE_RESERVED', targetId: accountId, timestamp,
      details: JSON.stringify({ reservationId: id, username: account.username, tokens }),
    });
    return account.username;
  });
}

function recordTokenReconciliation(id, accountId, tokens, reported, username) {
  return transaction(() => {
    const updated = db.prepare('UPDATE token_usage SET tokens = ?, reconciled = 1 WHERE id = ? AND reconciled = 0')
      .run(tokens, id);
    // An upstream request can finish after moderation deleted its account and usage row.
    if (!updated.changes && (readAccountById(accountId) ||
      db.prepare('SELECT 1 FROM audit_events WHERE id = ?').get('usage-completed-' + id))) return false;
    recordAuditLog({
      id: 'usage-completed-' + id,
      action: reported ? 'TOKEN_USAGE_REPORTED' : 'TOKEN_USAGE_ESTIMATED',
      targetId: accountId,
      details: JSON.stringify({ reservationId: id, username, tokens }),
    });
    return true;
  });
}

function listRecordedTokenUsage(dayStart) {
  return db.prepare(`
    SELECT account_id AS accountId, TOTAL(tokens) AS recordedTokensTotal,
      TOTAL(CASE WHEN timestamp >= ? THEN tokens ELSE 0 END) AS recordedTokensToday
    FROM token_usage GROUP BY account_id
  `).all(dayStart);
}

function findGoogleAccount(subject) {
  const identity = db.prepare('SELECT account_id FROM google_identities WHERE subject = ?').get(subject);
  return identity && readAccountById(identity.account_id);
}

function registerGoogleAccount(account, subject) {
  saveAccount(account);
  db.prepare('INSERT INTO google_identities (subject, account_id) VALUES (?, ?)').run(subject, account.id);
}

function isGoogleAccount(accountId) {
  return Boolean(db.prepare('SELECT 1 FROM google_identities WHERE account_id = ?').get(accountId));
}

function saveGoogleAttempt(state, verifier, now, lifetime) {
  transaction(() => {
    db.prepare('DELETE FROM google_sign_in_attempts WHERE expires_at <= ?').run(now);
    db.prepare('INSERT INTO google_sign_in_attempts VALUES (?, ?, ?)').run(tokenHash(state), verifier, now + lifetime);
  });
}

function consumeGoogleAttempt(state, now) {
  const attempt = db.prepare('DELETE FROM google_sign_in_attempts WHERE state_hash = ? RETURNING verifier, expires_at')
    .get(tokenHash(state));
  return attempt?.expires_at > now ? attempt.verifier : undefined;
}

function registerAccount(account, acknowledged) {
  saveAccount(account);
  db.prepare('INSERT INTO password_registrations VALUES (?, ?, ?, ?)')
    .run(account.id, account.username, account.name, Number(acknowledged === true));
}

const currentAccountColumns = accountColumns.replace('role, status,',
  "role, CASE WHEN is_banned = 1 THEN 'banned' ELSE status END AS status,") +
  ', is_super_admin AS isSuperAdmin, plan, trial_status AS trialStatus, message_allowance AS messageAllowance, messages_used AS messagesUsed, trial_requested_at AS trialRequestedAt, trial_reason AS trialReason';

function getSuperAdmin() {
  return db.prepare('SELECT ' + currentAccountColumns + ' FROM accounts WHERE is_super_admin = 1').get();
}

function markSuperAdmin(id) {
  db.prepare('UPDATE accounts SET is_super_admin = 1 WHERE id = ?').run(id);
}

function readAccount(username) {
  return db.prepare('SELECT ' + currentAccountColumns + ' FROM accounts WHERE username = ?').get(username);
}

function readAccountById(id) {
  return db.prepare('SELECT ' + currentAccountColumns + ' FROM accounts WHERE id = ?').get(id);
}

function listAccounts() {
  return db.prepare('SELECT ' + currentAccountColumns + ' FROM accounts ORDER BY rowid').all();
}

function updateProfile(account, originalHash) {
  const result = db.prepare(`
    UPDATE accounts SET name = ?, salt = ?, hash = ?
    WHERE id = ? AND hash = ? AND status = 'active' AND is_banned = 0
  `).run(account.name, account.salt, account.hash, account.id, originalHash);
  return result.changes ? readAccountById(account.id) : undefined;
}

function setStatus(id, status) {
  const banned = status === 'banned';
  db.prepare('UPDATE accounts SET status = ?, is_banned = ? WHERE id = ?')
    .run(banned ? 'suspended' : status, Number(banned), id);
  if (status !== 'active') revokeAccountSessions(id);
}

function requestUserTrial(id, reason, now = Date.now()) {
  const result = db.prepare(`
    UPDATE accounts
    SET trial_status = 'pending', trial_requested_at = ?, trial_reason = ?
    WHERE id = ? AND is_super_admin = 0 AND trial_status IN ('none', 'rejected')
  `).run(now, reason, id);
  return result.changes > 0 ? readAccountById(id) : null;
}

function setTrialDecision(id, decision, messageAllowance) {
  if (decision === 'approved') {
    db.prepare(`
      UPDATE accounts
      SET trial_status = 'approved',
          message_allowance = ?,
          messages_used = CASE WHEN trial_status != 'approved' THEN 0 ELSE messages_used END
      WHERE id = ? AND is_super_admin = 0
    `).run(messageAllowance, id);
  } else {
    db.prepare(`
      UPDATE accounts
      SET trial_status = 'rejected'
      WHERE id = ? AND is_super_admin = 0
    `).run(id);
  }
  return readAccountById(id);
}

function setUserQuota(id, messageAllowance, resetUsed = false) {
  db.prepare(`
    UPDATE accounts
    SET message_allowance = ?,
        messages_used = CASE WHEN ? THEN 0 ELSE messages_used END,
        trial_status = CASE WHEN ? > 0 AND trial_status != 'approved' THEN 'approved' ELSE trial_status END
    WHERE id = ? AND is_super_admin = 0
  `).run(messageAllowance, Number(Boolean(resetUsed)), messageAllowance, id);
  return readAccountById(id);
}

function setUserPlan(id, plan, messageAllowance) {
  const isPaid = plan === 'basic' || plan === 'plus' || plan === 'pro';
  db.prepare(`
    UPDATE accounts
    SET plan = ?,
        message_allowance = ?,
        trial_status = CASE WHEN ? THEN 'approved' ELSE trial_status END
    WHERE id = ? AND is_super_admin = 0
  `).run(plan, messageAllowance, Number(isPaid), id);
  return readAccountById(id);
}

function incrementMessagesUsed(id) {
  const result = db.prepare(`
    UPDATE accounts
    SET messages_used = messages_used + 1
    WHERE id = ? AND status = 'active' AND is_banned = 0
      AND trial_status = 'approved' AND messages_used < message_allowance
  `).run(id);
  return result.changes > 0;
}

function revokeAccountSessions(id) {
  const revoked = db.prepare('DELETE FROM sessions WHERE account_id = ? RETURNING public_id AS id, account_id AS accountId').all(id);
  for (const session of revoked) recordSessionEvent('SESSION_REVOKED', session);
}

let chatsAttached = false;

function deleteAccount(id) {
  if (!chatsAttached) {
    db.prepare('ATTACH DATABASE ? AS chat_data').run(chatsFile);
    chatsAttached = true;
  }
  db.prepare('DELETE FROM chat_data.chats WHERE owner_id = ?').run(id);
  revokeAccountSessions(id);
  db.prepare('DELETE FROM accounts WHERE id = ?').run(id);
}

function tokenHash(token) {
  return createHash('sha256').update(token).digest('hex');
}

function recordSessionEvent(action, session, timestamp = Date.now()) {
  const account = readAccountById(session.accountId);
  recordAuditLog({
    action, targetId: session.accountId, timestamp,
    details: JSON.stringify({ sessionId: session.id, username: account?.username }),
  });
}

function createSession(token, accountId, createdAt, expiresAt) {
  const id = randomUUID();
  db.prepare('INSERT INTO sessions (token_hash, account_id, created_at, expires_at, public_id) VALUES (?, ?, ?, ?, ?)')
    .run(tokenHash(token), accountId, createdAt, expiresAt, id);
  recordSessionEvent('SESSION_CREATED', { id, accountId }, createdAt);
}

function getSession(token) {
  if (!token) return undefined;
  return db.prepare('SELECT public_id AS id, account_id AS accountId, expires_at AS expiresAt FROM sessions WHERE token_hash = ?')
    .get(tokenHash(token));
}

function deleteSession(token, action, now = Date.now()) {
  if (!token) return;
  const session = db.prepare(`
    DELETE FROM sessions WHERE token_hash = ?
    RETURNING public_id AS id, account_id AS accountId, expires_at AS expiresAt
  `).get(tokenHash(token));
  if (session) recordSessionEvent(session.expiresAt <= now ? 'SESSION_EXPIRED' : action, session,
    session.expiresAt <= now ? session.expiresAt : now);
}

function expireSession(token, now) {
  transaction(() => {
    const session = db.prepare(`
      DELETE FROM sessions WHERE token_hash = ? AND expires_at <= ?
      RETURNING public_id AS id, account_id AS accountId, expires_at AS expiresAt
    `).get(tokenHash(token), now);
    if (session) recordSessionEvent('SESSION_EXPIRED', session, session.expiresAt);
  });
}

function deleteExpiredSessions(now) {
  const expired = db.prepare(`
    DELETE FROM sessions WHERE expires_at <= ?
    RETURNING public_id AS id, account_id AS accountId, expires_at AS expiresAt
  `).all(now);
  for (const session of expired) recordSessionEvent('SESSION_EXPIRED', session, session.expiresAt);
}

function listSessions(accountId, now) {
  return db.prepare(`
    SELECT public_id AS id, created_at AS createdAt, expires_at AS expiresAt
    FROM sessions WHERE account_id = ? AND expires_at > ? ORDER BY created_at DESC
  `).all(accountId, now);
}

function revokeSession(accountId, id, now) {
  const result = db.prepare('DELETE FROM sessions WHERE account_id = ? AND public_id = ? AND expires_at > ?')
    .run(accountId, id, now);
  if (result.changes) recordSessionEvent('SESSION_REVOKED', { id, accountId }, now);
  return result.changes > 0;
}

function getAuditLogs() {
  return db.prepare('SELECT * FROM audit_events ORDER BY timestamp DESC, rowid DESC LIMIT 100').all();
}

function serializePlanRow(row) {
  if (!row) return null;
  return {
    id: row.id,
    name: row.name,
    tagline: row.tagline,
    priceMonthlyBdt: row.price_monthly_bdt,
    priceYearlyBdt: row.price_yearly_bdt,
    messageAllowance: row.message_allowance,
    limits: JSON.parse(row.limits_json),
    features: JSON.parse(row.features_json),
    recommended: Boolean(row.recommended),
    active: Boolean(row.active),
    sortOrder: row.sort_order,
    updatedAt: row.updated_at,
  };
}

function listPlans() {
  return db.prepare('SELECT * FROM plans ORDER BY sort_order ASC, price_monthly_bdt ASC').all().map(serializePlanRow);
}

function getPlan(id) {
  return serializePlanRow(db.prepare('SELECT * FROM plans WHERE id = ?').get(id));
}

function savePlan(plan) {
  const now = Date.now();
  const maxOrder = db.prepare('SELECT COALESCE(MAX(sort_order), 0) AS m FROM plans').get().m;
  const existing = getPlan(plan.id);
  const sortOrder = plan.sortOrder ?? existing?.sortOrder ?? (maxOrder + 1);
  const allowance = Number.isInteger(plan.messageAllowance)
    ? plan.messageAllowance
    : Number(plan.limits?.dailyChatQuestions ?? existing?.messageAllowance ?? 50);
  db.prepare(`
    INSERT INTO plans (id, name, tagline, price_monthly_bdt, price_yearly_bdt, message_allowance, limits_json, features_json, recommended, active, sort_order, updated_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT(id) DO UPDATE SET
      name = excluded.name,
      tagline = excluded.tagline,
      price_monthly_bdt = excluded.price_monthly_bdt,
      price_yearly_bdt = excluded.price_yearly_bdt,
      message_allowance = excluded.message_allowance,
      limits_json = excluded.limits_json,
      features_json = excluded.features_json,
      recommended = excluded.recommended,
      active = excluded.active,
      updated_at = excluded.updated_at
  `).run(
    plan.id,
    plan.name,
    plan.tagline || '',
    plan.priceMonthlyBdt ?? 0,
    plan.priceYearlyBdt ?? 0,
    allowance,
    JSON.stringify(plan.limits || { auditsPerMonth: 10, dailyChatQuestions: allowance, dailyTokenBudget: 100000, rateLimitPerMinute: 15, seats: 1, docsPerBundle: 5 }),
    JSON.stringify(Array.isArray(plan.features) ? plan.features : []),
    Number(Boolean(plan.recommended)),
    Number(plan.active !== false),
    sortOrder,
    now
  );
  return getPlan(plan.id);
}

function createPlanRequest({ id = randomUUID(), userId, username, targetPlanId, billingCycle, paymentMethod, transactionId, createdAt = Date.now() }) {
  db.prepare(`
    INSERT INTO plan_requests (id, user_id, username, target_plan_id, billing_cycle, payment_method, transaction_id, status, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, 'pending', ?)
  `).run(id, userId, username, targetPlanId, billingCycle, paymentMethod, transactionId, createdAt);
  return { id, userId, username, targetPlanId, billingCycle, paymentMethod, transactionId, status: 'pending', createdAt };
}

function listPlanRequests() {
  const rows = db.prepare(`
    SELECT id, user_id AS userId, username, target_plan_id AS targetPlanId,
           billing_cycle AS billingCycle, payment_method AS paymentMethod,
           transaction_id AS transactionId, status, created_at AS createdAt
    FROM plan_requests
    ORDER BY created_at DESC
    LIMIT 50
  `).all();

  const seenUserIds = new Set(rows.filter((r) => r.status === 'pending').map((r) => r.userId));
  const notifRows = db.prepare(`
    SELECT id, related_user_id AS userId, title, body, target_plan_id AS targetPlanId, created_at AS createdAt
    FROM notifications
    WHERE type = 'plan_request' AND resolved = 0
    ORDER BY created_at DESC
    LIMIT 50
  `).all();

  for (const n of notifRows) {
    if (!n.userId || seenUserIds.has(n.userId)) continue;
    seenUserIds.add(n.userId);
    const userRow = db.prepare('SELECT username, name FROM users WHERE id = ?').get(n.userId);
    rows.push({
      id: n.id,
      userId: n.userId,
      username: userRow?.name || userRow?.username || 'User',
      targetPlanId: n.targetPlanId || 'plus',
      billingCycle: 'monthly',
      paymentMethod: 'bKash',
      transactionId: 'Pending verification',
      status: 'pending',
      createdAt: n.createdAt,
    });
  }

  return rows.sort((a, b) => b.createdAt - a.createdAt);
}

function resolvePlanRequestsForUser(userId, decision) {
  db.prepare(`
    UPDATE plan_requests SET status = ? WHERE user_id = ? AND status = 'pending'
  `).run(decision, userId);
}

function createNotification({ id = randomUUID(), recipientUserId = null, recipientRole = null, type, title, message, meta = {}, createdAt = Date.now() }) {
  db.prepare(`
    INSERT INTO notifications (id, recipient_user_id, recipient_role, type, title, message, meta_json, is_read, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, 0, ?)
  `).run(id, recipientUserId, recipientRole, type, title, message, JSON.stringify(meta || {}), createdAt);
}

function listNotificationsForUser(user) {
  const rows = user.role === 'admin'
    ? db.prepare('SELECT * FROM notifications WHERE recipient_user_id = ? OR recipient_role = ? ORDER BY created_at DESC LIMIT 50').all(user.id, 'admin')
    : db.prepare('SELECT * FROM notifications WHERE recipient_user_id = ? ORDER BY created_at DESC LIMIT 50').all(user.id);
  return rows.map(r => {
    let meta = {};
    try { meta = r.meta_json ? JSON.parse(r.meta_json) : {}; } catch { meta = {}; }
    return {
      id: r.id,
      type: r.type,
      title: r.title,
      message: r.message,
      meta,
      isRead: Boolean(r.is_read),
      createdAt: r.created_at,
    };
  });
}

function resolveAdminNotificationsForUser(targetUserId, types, decision) {
  const rows = db.prepare(`
    SELECT id, type, meta_json FROM notifications
    WHERE recipient_role = 'admin' AND type IN (${types.map(() => '?').join(', ')})
  `).all(...types);
  const update = db.prepare('UPDATE notifications SET meta_json = ?, is_read = 1 WHERE id = ?');
  for (const row of rows) {
    let meta = {};
    try { meta = row.meta_json ? JSON.parse(row.meta_json) : {}; } catch { meta = {}; }
    if (meta.userId === targetUserId && (!meta.status || meta.status === 'pending')) {
      meta.status = decision;
      update.run(JSON.stringify(meta), row.id);
    }
  }
}

function markNotificationsRead(user, notificationId) {
  if (notificationId) {
    if (user.role === 'admin') {
      db.prepare('UPDATE notifications SET is_read = 1 WHERE id = ? AND (recipient_user_id = ? OR recipient_role = ?)').run(notificationId, user.id, 'admin');
    } else {
      db.prepare('UPDATE notifications SET is_read = 1 WHERE id = ? AND recipient_user_id = ?').run(notificationId, user.id);
    }
  } else {
    if (user.role === 'admin') {
      db.prepare('UPDATE notifications SET is_read = 1 WHERE recipient_user_id = ? OR recipient_role = ?').run(user.id, 'admin');
    } else {
      db.prepare('UPDATE notifications SET is_read = 1 WHERE recipient_user_id = ?').run(user.id);
    }
  }
  return listNotificationsForUser(user);
}

module.exports = {
  readAdminSettings, writeAdminSettings, wasAccountDeleted, recordTokenReservation, recordTokenReconciliation, listRecordedTokenUsage,
  transaction, registerAccount, saveAccount, readAccount, readAccountById, listAccounts, updateProfile, setStatus,
  requestUserTrial, setTrialDecision, setUserQuota, setUserPlan, incrementMessagesUsed, deleteAccount,
  findGoogleAccount, registerGoogleAccount, isGoogleAccount, saveGoogleAttempt, consumeGoogleAttempt,
  getSuperAdmin, markSuperAdmin, revokeAccountSessions, listSessions, revokeSession, createSession, getSession, deleteSession, expireSession, deleteExpiredSessions, recordAuditLog, getAuditLogs,
  listPlans, getPlan, savePlan, createPlanRequest, listPlanRequests, resolvePlanRequestsForUser, createNotification, listNotificationsForUser, markNotificationsRead, resolveAdminNotificationsForUser,
};
