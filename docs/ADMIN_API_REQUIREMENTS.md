# Nothi AI — Admin & Plan Governance API Requirements

> **CRITICAL SECURITY NOTICE (RBAC Enforcement)**
> Frontend route guards and role checks in Next.js (`useAuth`, `/admin/*` layouts) are **strictly for UX only**.
> The backend (`backend/`) **MUST** enforce `requireUser` and `user.role === 'admin'` (returning HTTP `401` / `403`) on **every** `/api/admin/*` endpoint listed below, and must enforce self-demotion/self-deletion and last-admin protections server-side.

---

## 1. Existing Endpoints (Already Implemented in `backend/`)

| Area | Method | Path | Notes |
| :--- | :--- | :--- | :--- |
| Health | `GET` | `/api/health` | Returns `{ status, version, service }` |
| Auth / Session | `GET` | `/api/auth/session` | Returns `{ user }` from `httpOnly` cookie |
| Auth / Sessions | `GET` | `/api/auth/sessions` | Lists active sessions for authenticated user |
| Auth / Sessions | `DELETE` | `/api/auth/sessions/:id` | Revokes a specific session |
| Auth / Profile | `PATCH` | `/api/auth/profile` | Updates `name`, `currentPassword`, `newPassword` |
| Admin Users | `GET` | `/api/admin/users` | Optional `?status=active\|suspended\|banned` |
| Admin Usage | `GET` | `/api/admin/users/:id/usage` | Live Redis/SQLite usage for user |
| Admin Status | `PATCH` | `/api/admin/users/:id/status` | `{ status: 'active' \| 'suspended' \| 'banned' }` |
| Admin Delete | `DELETE` | `/api/admin/users/:id` | Deletes user account |
| Admin Logs | `GET` | `/api/admin/audit-logs` | Returns `ServerAuditLog[]` |
| Admin Limits | `GET` / `PUT` | `/api/admin/usage-limits` | `{ questionsPerMinute, questionsPerDay, maxOutputTokens, dailyTokenBudget }` |
| User Quota | `GET` | `/api/chats/quota` | Returns daily usage & `resetAt` |

---

## 2. Missing Endpoints Required for Full Backend Persistence

### A. User Management Extensions

#### 1. `POST /api/admin/users`
- **Required Role**: `admin`
- **Request Body**:
  ```json
  {
    "name": "Adv. Tariqul Islam",
    "email": "tariqul@chamber.bd",
    "role": "user",
    "plan": "plus",
    "temporaryPassword": "TempPassword123!"
  }
  ```
- **Response (`201 Created`)**: `{ "user": ServerAdminUser }`
- **Errors**: `400` validation error, `403` non-admin, `409` duplicate email/username.

#### 2. `PATCH /api/admin/users/:id`
- **Required Role**: `admin`
- **Request Body**: `{ "name"?: string, "email"?: string, "role"?: "user" | "admin", "plan"?: "basic" | "plus" | "pro" }`
- **Safeguards**: Must reject (`400`) if an admin attempts to demote themselves or the last remaining active admin.
- **Response (`200 OK`)**: `{ "user": ServerAdminUser }`
- **Errors**: `400` invalid role/safeguard, `403` non-admin, `404` user not found.

#### 3. `POST /api/admin/users/:id/reset-quota`
- **Required Role**: `admin`
- **Request Body**: `{}`
- **Response (`200 OK`)**: `{ "success": true, "userId": string, "resetAt": string }`
- **Errors**: `403` non-admin, `404` user not found.

#### 4. `GET /api/admin/users/:id/sessions`
- **Required Role**: `admin`
- **Response (`200 OK`)**: `Array<{ id: string, createdAt: number, lastActiveAt: number, userAgent?: string, ip?: string }>`
- **Errors**: `403` non-admin, `404` user not found.

---

### B. Knowledge Base (RAG Files)

> **Citation-Lock Invariant**: Unverified files (`verifiedForCitation: false`) MUST NEVER be indexed into the legal citation corpus or used to generate statutory citations.

#### 1. `GET /api/admin/kb/files`
- **Required Role**: `admin`
- **Response (`200 OK`)**: `KbFileRecord[]` (`id`, `title`, `filename`, `act`, `version`, `tags`, `sizeBytes`, `mimeType`, `status`: `'uploaded' | 'processing' | 'indexed' | 'failed'`, `verifiedForCitation`, `uploadedAt`, `updatedAt`, `history`: `Array<{ version: string, updatedAt: number, filename: string }>`)

#### 2. `POST /api/admin/kb/files`
- **Required Role**: `admin`
- **Request**: `multipart/form-data` (`file`, `title`, `act`, `version`, `tags`, `verifiedForCitation`)
- **Validation**: `.pdf,.docx,.txt,.md,.json`, max 15 MB per file.
- **Response (`201 Created`)**: `KbFileRecord`
- **Errors**: `400` unsupported type/oversize, `403` non-admin, `413` payload too large.

#### 3. `PATCH /api/admin/kb/files/:id`
- **Required Role**: `admin`
- **Request Body**: `{ "title"?: string, "act"?: string, "version"?: string, "tags"?: string[], "verifiedForCitation"?: boolean }`
- **Response (`200 OK`)**: `KbFileRecord`
- **Errors**: `400` invalid payload, `403` non-admin, `404` file not found.

#### 4. `POST /api/admin/kb/files/:id/replace`
- **Required Role**: `admin`
- **Request**: `multipart/form-data` (`file`, `version`) — stores previous version in `history`.
- **Response (`200 OK`)**: `KbFileRecord`

#### 5. `POST /api/admin/kb/files/:id/reindex`
- **Required Role**: `admin`
- **Response (`202 Accepted` / `200 OK`)**: `{ "id": string, "status": "processing" | "indexed" }`

#### 6. `DELETE /api/admin/kb/files/:id`
- **Required Role**: `admin`
- **Response (`200 OK`)**: `{ "success": true, "id": string }`

---

### C. Plans & Pricing (Single Source of Truth)

#### 1. `GET /api/plans`
- **Required Role**: Public (unauthenticated landing page, `/pricing`, user plan view, and admin editor all read from here).
- **Response (`200 OK`)**: `ManagedPlan[]` (`id`: `'basic' | 'plus' | 'pro'`, `name`, `tagline`, `priceMonthlyBdt`, `priceYearlyBdt`, `limits`: `{ auditsPerMonth, dailyChatQuestions, dailyTokenBudget, rateLimitPerMinute, seats, docsPerBundle }`, `features`: `string[]`, `recommended`, `active`)

#### 2. `PUT /api/admin/plans/:id`
- **Required Role**: `admin`
- **Request Body**: Partial or full `ManagedPlan` (whole non-negative BDT amounts, `priceYearlyBdt <= priceMonthlyBdt * 12`).
- **Response (`200 OK`)**: `{ "plan": ManagedPlan, "historyEntry": PlanChangeHistoryItem }`
- **Errors**: `400` validation failure, `403` non-admin, `404` unknown plan ID.

#### 3. `GET /api/admin/plans/history`
- **Required Role**: `admin`
- **Response (`200 OK`)**: `Array<{ id: string, planId: string, changedBy: string, changedAt: number, summary: string, diff: Record<string, { old: unknown, new: unknown }> }>`

#### 4. `POST /api/user/plan-request`
- **Required Role**: `user` (authenticated)
- **Request Body**: `{ "targetPlanId": "basic" | "plus" | "pro", "billingCycle": "monthly" | "yearly", "note"?: string }`
- **Response (`201 Created`)**: `{ "requestId": string, "status": "pending_admin_review", "message": "Your request has been sent to the admin" }`

---

### D. Policies & User Preferences

#### 1. `GET /api/admin/policies` & `PUT /api/admin/policies`
- **Required Role**: `admin`
- **Payload**:
  ```json
  {
    "citationLockStrict": true,
    "maxUploadSizeMb": 15,
    "dataRetentionDays": 90,
    "maintenanceBanner": ""
  }
  ```

#### 2. `PATCH /api/auth/notifications` & `POST /api/auth/delete-request`
- **Required Role**: `user` / `admin` (self)
- **Payload**: `{ "emailAlerts": boolean, "securityAlerts": boolean }` / `{ "reason"?: string }`
