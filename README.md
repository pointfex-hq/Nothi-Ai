<div align="center">

# Nothi AI (নথি এআই) — `v1.2.0`

**Bangladeshi Property Law Research, Statutory Document Vetting & Access Governance Platform**

<p>
  <a href="https://nothi.choto.site/"><img src="https://img.shields.io/badge/Live%20Platform-nothi.choto.site-1B4332?style=for-the-badge" alt="Live Platform" /></a>
  <a href="https://pointfex.com/"><img src="https://img.shields.io/badge/Company-Pointfex-0F766E?style=for-the-badge" alt="Pointfex" /></a>
  <img src="https://img.shields.io/badge/Team-Boron-B45309?style=for-the-badge" alt="Team Boron" />
  <img src="https://img.shields.io/badge/Release-v1.2.0-111827?style=for-the-badge" alt="Release v1.2.0" />
  <img src="https://img.shields.io/badge/Stack-Next.js%2016%20%7C%20Express%20%7C%20SQLite-1E3A8A?style=for-the-badge" alt="Tech Stack" />
</p>

<br />

<!-- Animated System Banner -->
<svg width="100%" height="156" viewBox="0 0 960 156" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Nothi AI v1.2.0 by Team Boron and Pointfex">
  <defs>
    <linearGradient id="nothiBg" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="#06120D">
        <animate attributeName="stop-color" values="#06120D;#0D241B;#06120D" dur="8s" repeatCount="indefinite" />
      </stop>
      <stop offset="52%" stop-color="#133326">
        <animate attributeName="stop-color" values="#133326;#1C4735;#133326" dur="8s" repeatCount="indefinite" />
      </stop>
      <stop offset="100%" stop-color="#201A11">
        <animate attributeName="stop-color" values="#201A11;#2B2216;#201A11" dur="8s" repeatCount="indefinite" />
      </stop>
    </linearGradient>
    <linearGradient id="signalGrad" x1="0%" y1="0%" x2="100%" y2="0%">
      <stop offset="0%" stop-color="#34D399" />
      <stop offset="50%" stop-color="#F3D26B" />
      <stop offset="100%" stop-color="#D4AF37" />
    </linearGradient>
  </defs>

  <rect x="0" y="0" width="960" height="156" rx="16" fill="url(#nothiBg)" />
  <rect x="1.5" y="1.5" width="957" height="153" rx="14.5" fill="none" stroke="#D4AF37" stroke-opacity="0.45" stroke-width="1.2" />

  <!-- Subtle animated status pulse -->
  <circle cx="44" cy="44" r="6" fill="#34D399">
    <animate attributeName="opacity" values="1;0.45;1" dur="2.4s" repeatCount="indefinite" />
  </circle>
  <circle cx="44" cy="44" r="6" fill="none" stroke="#34D399" stroke-width="1.5" opacity="0.6">
    <animate attributeName="r" values="6;17;6" dur="2.4s" repeatCount="indefinite" />
    <animate attributeName="opacity" values="0.65;0;0.65" dur="2.4s" repeatCount="indefinite" />
  </circle>

  <text x="72" y="50" fill="#F9FAFB" font-family="system-ui, -apple-system, Segoe UI, Roboto, sans-serif" font-size="24" font-weight="700" letter-spacing="0.4">
    NOTHI AI (নথি এআই) · v1.2.0
  </text>
  <text x="72" y="79" fill="#D1FAE5" font-family="system-ui, -apple-system, Segoe UI, Roboto, sans-serif" font-size="13.5">
    Statutory Property Law Research · Document Vetting · Trial &amp; Dynamic Plan Governance · Team Boron · Pointfex
  </text>
  <text x="72" y="106" fill="#F3D26B" font-family="ui-monospace, SFMono-Regular, Menlo, monospace" font-size="12">
    Next.js 16 · React 19 · TypeScript · Node.js &amp; Express · SQLite · Qdrant RAG · PDF &amp; OCR · Google OAuth · Upstash Redis
  </text>

  <!-- Animated progress rail -->
  <rect x="72" y="124" width="816" height="3.5" rx="1.75" fill="#1F2937" opacity="0.7" />
  <rect x="72" y="124" width="220" height="3.5" rx="1.75" fill="url(#signalGrad)">
    <animate attributeName="x" values="72;668;72" dur="7s" repeatCount="indefinite" />
    <animate attributeName="width" values="170;240;170" dur="7s" repeatCount="indefinite" />
  </rect>
</svg>

<br />

| Live Deployment | Organization | Engineering Team | Version |
| :---: | :---: | :---: | :---: |
| **[nothi.choto.site](https://nothi.choto.site/)** | **[Pointfex](https://pointfex.com/)** | **Team Boron** | **`v1.2.0`** |

</div>

---

## Table of Contents

1. [Executive Overview](#executive-overview)
2. [Organization & Team Boron](#organization--team-boron)
3. [System Architecture](#system-architecture)
4. [Core Subsystems & Technical Design](#core-subsystems--technical-design)
5. [Feature & Workflow Breakdown (`v1.2.0`)](#feature--workflow-breakdown-v120)
6. [Tech Stack](#tech-stack)
7. [Repository Structure](#repository-structure)
8. [Environment Configuration](#environment-configuration)
9. [Local Setup, Build & Test Verification](#local-setup-build--test-verification)
10. [Security, Privacy & License](#security-privacy--license)

---

## Executive Overview

**Nothi AI (`v1.2.0`)** is a fullstack legal research, statutory grounding, and document-vetting platform developed by **Team Boron** in association with **[Pointfex](https://pointfex.com/)** and deployed live at **[https://nothi.choto.site/](https://nothi.choto.site/)**.

Built for Bangladeshi property law research, legal chambers, title and deed review, and compliance teams, Nothi AI combines a **Next.js 16 / React 19** frontend with a **Node.js / Express / SQLite** backend, statutory vector retrieval (**Qdrant** with local statutory corpus fallback), optional **OpenRouter** LLM reasoning, **PDF & OCR** document processing, **Google OAuth 2.0**, optional **Upstash Redis** rate limiting, dynamic subscription plans, free-trial approval queues, Transaction ID upgrade requests, and real-time notifications.

---

## Organization & Team Boron

| Role | Name / Entity |
| :--- | :--- |
| **Company** | **[Pointfex](https://pointfex.com/)** — All rights reserved by Pointfex |
| **Engineering Team** | **Team Boron** |
| **Project Manager** | **MD. Ferdous Hasan Rahid** |
| **Team Members** | **Fahim Uddin**, **Abed Hossain**, **Iffat Jahan**, **Tahsinul Hoque Kabbo** |

---

## System Architecture

```text
┌──────────────────────────────────────────────────────────────────────────────┐
│                     Frontend — Next.js 16 + React 19 + TS                    │
│  Landing (/) · Chat (/chat) · Dashboard (/dashboard/*) · Audit (/audit/*)    │
│  Admin Console (/admin/*) · Unified Navbar · Light/Dark Themes · Modals      │
└──────────────────────────────────────┬───────────────────────────────────────┘
                                       │ HTTPS / REST + Signed Session Cookies
                                       ▼
┌──────────────────────────────────────────────────────────────────────────────┐
│                     Backend — Node.js + Express REST API                     │
│  Auth & Google OAuth 2.0 · RBAC & CSRF/CORS · Trial & Plan Workflows         │
│  Chat Isolation (403) · Notification Engine · Rate Limits & Token Quotas     │
└───────────────┬──────────────────────┬───────────────────────┬───────────────┘
                │                      │                       │
                ▼                      ▼                       ▼
┌──────────────────────────┐ ┌─────────────────────┐ ┌─────────────────────────┐
│     SQLite Database      │ │  RAG & AI Pipeline  │ │  Document Processing    │
│  Accounts · Roles        │ │  Qdrant Vector DB   │ │  PDF Text Extraction    │
│  Trials & Reasons        │ │  Local Law Corpus   │ │  OCR for Scanned Files  │
│  Plans · TxID Upgrades   │ │  OpenRouter LLM     │ │  Clause & Quote Review  │
│  Chats · Notifications   │ │  Deterministic Gate │ │                         │
└──────────────────────────┘ └─────────────────────┘ └─────────────────────────┘
                                       │
                                       ▼ (Optional)
                       ┌───────────────────────────────┐
                       │         Upstash Redis         │
                       │  Sliding-Window Rate Limits   │
                       │  Daily Token Budget Tracking  │
                       └───────────────────────────────┘
```

---

## Core Subsystems & Technical Design

### 1. Frontend Architecture (`Next.js 16` App Router + `React 19` + `TypeScript`)
* **Structured Routes:**
  * `/` — Production landing page presenting Nothi AI workflows, target audiences, plans, and legal scope.
  * `/chat` — Interactive legal research and document-vetting workspace with a session-focused drawer (**New Chat** and **Your Sessions** only).
  * `/dashboard`, `/dashboard/pricing`, `/dashboard/settings` — Active plan and remaining message overview, bKash/Rocket/transfer Transaction ID plan upgrade requests, profile name and password updates (with read-only email), and Light/Dark theme controls.
  * `/audit/*` — Dedicated document audit workspace for clause-level and statutory review.
  * `/admin`, `/admin/users`, `/admin/plans`, `/admin/knowledge-base`, `/admin/policies`, `/admin/logs`, `/admin/settings` — Administrative console for trial approvals, Transaction ID upgrade verification, dynamic plan management, user quota/role/status controls, knowledge base and policy governance, and audit logs.
* **UI/UX Consistency:**
  * Single cohesive top navigation bar across user and admin views.
  * High-contrast **Light** and **Dark** theme tokens across chat bubbles, lists, excerpt boxes, cards, and inputs.
  * Live **Notification Bell** for users and admins, paired with viewport-centered **ConfirmDialog** confirmation prompts on sensitive and state-changing actions.

### 2. Backend Architecture (`Node.js` + `Express`)
* **Authentication & Access Control:** Email/password authentication and **Google OAuth 2.0**, signed session cookies, server-side Role-Based Access Control (RBAC), CORS/CSRF protection, and immutable Super Admin account protections.
* **Privacy & Quota Enforcement:** Per-user chat ownership enforcement (`403` on unauthorized or cross-user access), per-minute and daily request limits, daily token budgets (with optional **Upstash Redis** backing), and audit logging.
* **Commercial & Governance Workflows:** Free-trial requests with required user reasons, admin approvals (`3`, `10`, or custom message allowances), dynamic plan creation/updates, and plan upgrade requests with payment method (**bKash**, **Rocket**, or transfer) and **Transaction ID**.

### 3. RAG, Statutory Retrieval, PDF & OCR Pipeline
* **Statutory Grounding:** Combines curated Bangladeshi property law corpus data with **Qdrant** vector search and optional **OpenRouter** LLM reasoning, falling back cleanly to deterministic statutory retrieval when external vector or LLM services are not configured.
* **PDF & OCR Ingestion:** Extracts text from uploaded or attached PDFs and runs OCR on scanned or image-based legal documents so users can inspect clauses, direct quotes, missing provisions, and strengthening recommendations.

### 4. Database Layer (`SQLite`)
* Persists user accounts, roles, account statuses, trial states and reasons (`trial_reason`), message allowances and usage counts, dynamic plans, Transaction ID upgrade requests, notifications, chat sessions/messages, and audit records.

---

## Feature & Workflow Breakdown (`v1.2.0`)

* **Sign-In & Registration:**
  * Client and server validation on blur and submit, live password strength indicator (`Weak`, `Fair`, `Good`, `Strong`) with requirement checks, show/hide password toggles, and friendly duplicate-email handling.
  * One-click **Continue with Google** positioned at the top of the auth modal without requiring the manual scope confirmation checkbox.
* **First-Time Trial Gating & Profile Controls:**
  * New users begin in view-only chat mode until they submit a **Free Trial Request** with a reason and an admin approves it with a message allowance (`3`, `10`, or custom).
  * Users can review their own chat sessions, inspect their current plan and remaining allowance, update their **display name** and **password** (with confirmation), and cannot edit their **email address** (read-only).
* **Dynamic Plans & Transaction ID Upgrades:**
  * Admins can create and update plans dynamically and assign plans or message allowances live.
  * Users can select a plan and submit an upgrade request by choosing a payment channel (**bKash**, **Rocket**, or transfer) and entering a **Transaction ID** for admin verification and activation.
* **Notifications & Confirmation Guardrails:**
  * Persistent notification bells alert users and admins to trial requests, upgrade requests, trial decisions, plan updates, and quota changes.
  * Centered confirmation dialogs protect sensitive and state-changing actions (sign-out, trial/plan/upgrade requests, profile/password updates, chat deletion, and admin permission/plan/policy/quota actions).

---

## Tech Stack

| Layer | Technologies |
| :--- | :--- |
| **Frontend** | Next.js 16 (App Router), React 19, TypeScript, Tailwind CSS, ESLint |
| **Backend** | Node.js, Express, Session Auth, Google OAuth 2.0 |
| **Database** | SQLite (accounts, plans, trial/upgrade requests, notifications, chats & audit logs) |
| **AI, RAG & Documents** | Qdrant Vector Search, OpenRouter LLM Reasoning, Deterministic Statutory Fallback, PDF & OCR Pipeline |
| **Rate Limiting & Tooling** | Upstash Redis (optional distributed rate/token limits), Monorepo Dev Runner (`scripts/dev.js`) |

---

## Repository Structure

```text
Nothi-Ai/
├── backend/                  # Express API, SQLite store, auth, trials, plans, notifications & RAG/OCR/PDF
├── frontend/                 # Next.js 16 + React 19 UI (landing, chat, dashboard, audit, admin)
├── scripts/                  # Monorepo development & automation scripts
├── package.json              # Root workspace scripts & version (1.2.0)
└── README.md                 # Project documentation
```

---

## Environment Configuration

Configure environment variables in `backend/.env` and `frontend/.env.local` as needed. Never commit real secrets, production session keys, OAuth client secrets, or live credentials to Git.

```dotenv
# Runtime & Server
NODE_ENV=development
HOST=127.0.0.1
PORT=3001
CLIENT_ORIGIN=http://localhost:3000,[http://127.0.0.1:3000](http://127.0.0.1:3000)
SESSION_SECRET=replace-with-a-random-32-character-or-longer-secret-key
COOKIE_SAMESITE_NONE=false

# Optional Initial Provisioning Accounts (clear SUPER_ADMIN_* after bootstrap)
SUPER_ADMIN_USERNAME=
SUPER_ADMIN_PASSWORD=
USER_EMAIL=user@example.com
USER_PASSWORD=ChangeMe123!

# Optional External Services (RAG, LLM, Vector DB & Rate Limiting)
REDIS_URL=
OPENROUTER_API_KEY=
QDRANT_URL=
QDRANT_API_KEY=
QDRANT_LEGAL_COLLECTION=nothi-legal

# Rate Limiting & Token Quotas (resets at midnight UTC)
NOTHI_ASK_PER_MINUTE=5
NOTHI_ASK_PER_DAY=10
NOTHI_ASK_MAX_OUTPUT_TOKENS=500
NOTHI_ASK_DAILY_TOKEN_BUDGET=50000

# Google OAuth 2.0 (configure via environment / secret manager)
GOOGLE_OAUTH_CLIENT_ID=
GOOGLE_OAUTH_CLIENT_SECRET=
GOOGLE_OAUTH_REDIRECT_URI=http://localhost:3000/api/auth/google/callback
```

---

## Local Setup, Build & Test Verification

### 1. Install Dependencies
```bash
npm install
npm --prefix backend install
npm --prefix frontend install
```

### 2. Start Development Servers
```bash
# Start frontend (:3000) and backend (:3001)
npm run dev:all
```

If port `3001` is already occupied by a previous process:
```bash
fuser -k 3001/tcp 2>/dev/null || true
npm run dev:all
```

### 3. Run Build & Tests
```bash
npm --prefix frontend run build
npm --prefix backend test
npm --prefix frontend test
```

---

## Security, Privacy & License

* **Security & Privacy:** Chat sessions are strictly isolated per owner (`403` on unauthorized cross-user access), authorization checks run server-side, Super Admin accounts are protected, and `.env`, `.env.local`, local SQLite database files, and credentials must never be committed to Git.
* **Legal Scope Notice:** Nothi AI assists with Bangladeshi property law research and document vetting workflows and does not constitute formal legal advice.
* **Copyright & License:** © Pointfex ([https://pointfex.com/](https://pointfex.com/)). All rights reserved by Pointfex. Developed by **Team Boron**.
