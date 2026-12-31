# BriefReady

**Turn messy, vague client messages into evidence-backed, mutually approved project briefs before development starts.**

BriefReady is an AI-assisted project scoping and client alignment platform for software builders and agencies. It extracts verbatim-grounded requirements into four categories (**Confirmed**, **Vague**, **Unclear**, and **Missing**), manages builder-directed clarification rounds through a no-login client portal (with dynamic, customizable WhatsApp and Email messages), reconciles client answers into reviewable change proposals, and locks final briefs only after deterministic dual-key approval.

[![Next.js](https://img.shields.io/badge/Next.js-15-000000?style=flat-square&logo=nextdotjs&logoColor=white)](https://nextjs.org/)
[![React](https://img.shields.io/badge/React-19-61DAFB?style=flat-square&logo=react&logoColor=black)](https://react.dev/)
[![TypeScript](https://img.shields.io/badge/TypeScript-5.7-3178C6?style=flat-square&logo=typescript&logoColor=white)](https://www.typescriptlang.org/)
[![Tailwind CSS](https://img.shields.io/badge/Tailwind_CSS-3.4-06B6D4?style=flat-square&logo=tailwindcss&logoColor=white)](https://tailwindcss.com/)
[![Supabase](https://img.shields.io/badge/Supabase-PostgreSQL-3FCF8E?style=flat-square&logo=supabase&logoColor=white)](https://supabase.com/)
[![Zod](https://img.shields.io/badge/Zod-4.6-3E67B1?style=flat-square&logo=zod&logoColor=white)](https://zod.io/)
[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg?style=flat-square)](LICENSE)
[![Live Demo](https://img.shields.io/badge/Demo-Live_on_Vercel-000000?style=flat-square&logo=vercel&logoColor=white)](https://brief-ready-x-man.vercel.app/)

[Live App](https://brief-ready-x-man.vercel.app/) · [Demo Walkthrough](#judge--demo-walkthrough) · [Architecture](#architecture) · [Installation](#installation) · [API Reference](#api-reference)

---

**Live App:** [https://brief-ready-x-man.vercel.app/](https://brief-ready-x-man.vercel.app/)

## Judge & Demo Walkthrough

You can try the live app right away at [https://brief-ready-x-man.vercel.app/](https://brief-ready-x-man.vercel.app/) with no login required. Each browser/device automatically gets its own private anonymous workspace (`briefready_workspace` `httpOnly` cookie) so your projects and progress are saved automatically.

### Quick 3-Minute Walkthrough

1. **Enter the client request (`/`)** — The site opens on the interactive AI prompt screen. Paste or type a client request and click **Review** (or press **Enter**). BriefReady automatically creates the project and navigates straight to `/projects/[id]` *(you can also visit `/dashboard` anytime to browse projects, clients, insights, approvals, and settings)*.
2. **Analyse the request (`/projects/[id]`)** — On the **Brief** tab, click **Analyse request** to classify requirements into **Confirmed**, **Vague**, **Unclear**, and **Missing**. Click any Confirmed, Vague, or Unclear item to highlight the exact verbatim quote in the locked original message.
3. **Ask the client & share (`/projects/[id]?tab=questions`)** — Open the **Questions** tab, draft one or more questions (with AI or manually), watch the **dynamic WhatsApp & Email client message** update live as you add, edit, or reorder questions, customize it if needed, and click **Send questions** to generate a client portal link (`/c/[token]`) with the copy-ready message.
4. **Answer as the client (`/c/[token]`)** — Open the generated link in a new Private/Incognito window (no client login needed), answer the open questions, and submit.
5. **Reconcile & review changes (`/projects/[id]?tab=responses` → `/projects/[id]/review`)** — Back in the builder workspace, open **Responses** and click **Reconcile answers**. On the change review route (`/projects/[id]/review`), Accept, Edit, or Reject each proposed update, then apply them to land on `/projects/[id]?tab=updated`.
6. **Mutual approval & export (`/projects/[id]?tab=final` ↔ `/c/[token]`)** — Open **Final Brief**, create a draft, approve and share it to the client portal, then reopen `/c/[token]` and click **Approve**. Once both sides approve the exact same version, it locks as **Final** and unlocks **Markdown** (`?format=md`) and **PDF** (`?format=pdf`) exports.

---

## What Is Built & Working

- **Automatic per-device workspace:** No sign-up or login needed—each browser gets its own private workspace via a 256-bit `httpOnly` cookie (`briefready_workspace`, stored SHA-256 hashed in Supabase), with Dashboard, Projects, Insights, Requirements, Approvals, Settings, and Help pages backed by real database data.
- **Interactive winter prompt landing page:** `/` opens with an interactive prompt scene with ambient snow and an isometric box loader that creates a new project and opens its workspace automatically.
- **Locked original request:** Once a project is created, the client's original message is saved and cannot be altered.
- **Four-category, evidence-backed requirements:** AI extracts requirements into **Confirmed**, **Vague**, **Unclear**, and **Missing**. Every Confirmed, Vague, or Unclear item must carry an exact verbatim quote from the client's message; if a quote cannot be verified, it is moved to Missing.
- **Interactive highlighting & inline editing:** Clicking a requirement highlights its supporting quote in the original request (and clicking highlighted text selects the requirement). Builders can also edit requirements, reclassify categories, flag items, add manual items, or delete projects.
- **Builder-directed questions:** Builders choose what to ask, draft plain-language questions (manually or with AI), reorder/edit/delete draft questions, preview how the client will see them, and send them in rounds.
- **Dynamic customizable WhatsApp & Email messages:** Right below the questions (live in draft rounds, after sending inside the Send modal, and on sent rounds), BriefReady generates both a **friendly WhatsApp message** and a **formal Email message** (with separate editable subject line) that automatically scale from a single question to multiple numbered questions as you add, edit, reorder, or remove items. Builders can toggle link/options/context, edit text freely, copy with one click, or launch `wa.me` / `mailto:` directly. Edits persist in `localStorage` with live portal tokens automatically scrubbed before storage.
- **No-login client portal:** Clients open a single private link (`/c/[token]`) to answer questions, view draft briefs, request changes, reject, or approve—without creating an account.
- **AI reconciliation & change review:** Client answers become proposed clarifications, additions, modifications, or rejections. Nothing updates the brief until the builder accepts or edits it, and snapshots are saved before and after every round.
- **Final brief & dual-key approval:** AI helps format the final brief, builders can edit drafts and share them for feedback, and a version only becomes **Final** after both builder and client approve that exact version.
- **Version history & reopen:** Builders can create new versions when changes are requested or reopen a Final brief into a new draft.
- **Gated exports:** Markdown download and print-to-PDF are blocked until the brief is **Final**.
- **Motion, theme & mobile responsiveness:** Full-viewport **scribble route transitions** (blue `#0030ff` in light mode, white `#ffffff` in dark mode) across internal navigation, animated circular **dark/light theme toggle**, ambient background snow layer, and responsive layouts/bottom sheets across mobile, tablet, and desktop.

### Known Limitations

- **Word (`.docx`) export** is not built yet (Markdown and print-to-PDF are available).
- **PDF export** currently opens a browser print view of the brief text rather than a custom-styled PDF file.
- **Portal link secrecy:** For security, the plaintext portal link URL is only returned once upon creation or rotation (only its SHA-256 hash is stored), so saved message customizations substitute `[Insert client portal link]` when reopened later.
- **Free-tier AI limits:** Heavy back-to-back AI calls may occasionally hit rate limits, and if the AI returns unverified output twice in a row, the action stops safely without changing any saved data.

---

## Table of Contents

- [Overview](#overview)
- [Features](#features)
- [Tech Stack](#tech-stack)
- [Screenshots & Demo](#screenshots--demo)
- [Architecture](#architecture)
- [Project Structure](#project-structure)
- [Installation](#installation)
- [Environment Variables](#environment-variables)
- [Usage & API Reference](#usage--api-reference)
- [Testing](#testing)
- [Contributing](#contributing)
- [License](#license)
- [Credits](#credits)

---

## Overview

### Problem
Software agencies and solo builders frequently receive unstructured, ambiguous project requests over email, chat, or discovery calls. Turning those messages into an agreed scope usually involves manual copy-pasting, unverified assumptions, scattered follow-up emails, and "scope drift" once development begins.

### Solution
**BriefReady** enforces an evidence-first scoping workflow:
1. **Immutable Source of Truth:** The client's original message is locked at project creation and cannot be edited.
2. **Verified AI Extraction:** AI structures requirements into `Confirmed`, `Vague`, `Unclear`, and `Missing` categories, and backend verification ensures every `Confirmed`, `Vague`, or `Unclear` item cites an exact verbatim quote from the original text.
3. **Human-in-the-Loop Control:** AI drafts clarification questions and proposes brief updates from client answers, but nothing enters the agreed brief until the builder explicitly accepts or edits it.
4. **Frictionless Client Alignment:** Builders share dynamic, editable WhatsApp or Email follow-ups, clients review questions and draft briefs via a secure, no-login portal (`/c/[token]`), and backend code enforces deterministic dual-key approval before unlocking exports.

---

## Features

| Area | Capabilities |
|---|---|
| **Builder Dashboard** | Multi-page workspace (`Overview`, `Projects`, `Insights`, `Requirements`, `Approvals`, `Settings`, `Help`) with global search (`/api/search`), notification tracking, project deletion, dark/light theme toggle, ambient snow, and scribble route transitions. |
| **Requirement Analysis** | Structured AI extraction (`lib/ai/analyse.ts`) into four categories (`Confirmed`, `Vague`, `Unclear`, `Missing`), verbatim quote verification, automatic downgrade of unverified quotes to `Missing`, inline editing, and bidirectional text highlighting (`lib/highlight/findRanges.ts`). |
| **Clarification Rounds & Client Messages** | Manual or AI-assisted question drafting (`lib/ai/question.ts`), client preview, round-based sending, 32-byte SHA-256 hashed portal links (`lib/tokens/portalLink.ts`), and dynamic customizable **WhatsApp (friendly)** / **Email (formal)** messages (`lib/workspace/clientMessage.ts`, `ClientMessageComposer.tsx`) that auto-update from 1 to N questions. |
| **Client Portal (`/c/[token]`)** | Token-gated, responsive no-login view where clients answer open questions, review shared brief drafts, request changes, reject, or approve. |
| **AI Reconciliation & Review** | Converts client answers into typed `change_proposals` (`clarification`, `addition`, `modification`, `rejection`) with pre/post `brief_snapshots` and per-proposal Accept / Edit / Reject controls. |
| **Final Brief & Dual-Key Lock** | AI-assisted formatting (`lib/ai/finaliseWording.ts`), versioned drafts, `finalise_version()` database RPC locking once both builder and client approve, and reopen-to-draft support. |
| **Gated Exports** | Server-side Markdown (`.md`) download and print-ready HTML/PDF view via `/api/projects/[id]/final/export`, strictly blocked until status is `Final`. |
| **UI, Motion & Responsiveness** | Interactive winter prompt landing scene (`WinterPromptScene.tsx`), ambient background snow (`AmbientSnow.tsx`), GSAP scribble page transitions (`TransitionProvider.tsx`, blue in light mode / white in dark mode), circular View Transition theme toggle, and mobile-first sheets/navigation. |
| **Security & Hardening** | Anonymous 256-bit `httpOnly` workspace cookies (`briefready_workspace`, SHA-256 hashed in DB), Edge middleware CSRF/origin checks, strict CSP & security headers, RLS-locked Supabase tables, and DB-backed rate limiting. |

---

## Tech Stack

| Layer | Technology | Purpose |
|---|---|---|
| **Framework** | Next.js 15 (App Router) & React 19 | Server/client rendering, route handlers, and Edge middleware |
| **Language** | TypeScript 5.7 | End-to-end type safety across UI, API, AI, and DB layers |
| **Styling & Motion** | Tailwind CSS 3.4, Lucide React, Motion, GSAP | Responsive UI, dark/light themes, scribble route transitions, and ambient snow |
| **Database** | Supabase PostgreSQL (`@supabase/supabase-js`, `@supabase/ssr`) | Relational persistence, atomic RPCs, and RLS protection |
| **Validation** | Zod 4.6 | Runtime validation for environment variables, API payloads, and AI JSON schemas |
| **AI Pipeline** | Google Gemini (`gemini-3.5-flash-lite`) & Groq (`openai/gpt-oss-120b`) | Structured JSON generation with schema enforcement, semantic checks, and fallback |
| **Security** | Node `crypto`, `bcryptjs`, DB-backed rate limiting | SHA-256 workspace & portal token hashing, origin/CSRF checks, and abuse protection |
| **Testing** | Node.js Test Runner (`node --test` + `--experimental-strip-types`) | Zero-dependency unit and pipeline verification tests |

---

## Screenshots & Demo

- **Live Deployment:** [https://brief-ready-x-man.vercel.app/](https://brief-ready-x-man.vercel.app/) (see [Judge & Demo Walkthrough](#judge--demo-walkthrough) above for instant access).
- **Interactive Prompt Landing Scene:** Available at `/` (and `/snow`), featuring interactive snow accumulation and instant project creation into the workspace.
- *(Static UI screenshots for the builder workspace and client portal are not yet committed to the repository; see the live demo for the full interactive walkthrough.)*

---

## Architecture

BriefReady keeps all database and AI credentials strictly on the server. The browser communicates only with Next.js Route Handlers, which enforce workspace-cookie or portal-token authorization before calling Supabase (via `service_role`) or the structured AI pipeline.

```mermaid
flowchart LR
    B["Builder Browser"] -->|"httpOnly Workspace Cookie"| MW["Next.js Edge Middleware\n(Workspace Token + Origin/CSRF)"]
    C["Client Browser\n(/c/[token])"] -->|"32-byte Portal Token"| MW

    MW --> API["Next.js App Router\nAPI Handlers (/api/*)"]
    API --> RL["Rate Limiter\n(check_rate_limit RPC)"]
    API --> DB["Supabase PostgreSQL\n(service_role + RLS)"]
    API --> AI["AI JSON Pipeline\n(Zod + Quote Verification)"]

    AI -->|"Primary"| GEM["Google Gemini API"]
    AI -->|"Fallback / Alt"| GROQ["Groq API"]
```

### Core Scoping Workflow

```mermaid
stateDiagram-v2
    [*] --> OriginalRequest : "Project created (immutable)"
    OriginalRequest --> Analysed : "AI extracts Confirmed / Vague / Unclear / Missing"
    Analysed --> ClarificationSent : "Builder sends round + dynamic WhatsApp/Email message"
    ClarificationSent --> Reconciled : "Client submits answers -> AI proposals"
    Reconciled --> Analysed : "Builder reviews & applies (with snapshots)"
    Reconciled --> DraftBrief : "Create Final Brief draft"
    DraftBrief --> SharedWithClient : "Builder approves & shares"
    SharedWithClient --> DraftBrief : "Client requests changes / Reopen"
    SharedWithClient --> FinalLocked : "Both Builder & Client approve same version"
    FinalLocked --> [*] : "Markdown & PDF exports unlocked"
```

---

## Project Structure

```text
BriefReady_Prodigy/
├── app/
│   ├── (dashboard)/           # Builder pages (Overview, Projects, Clients, Insights, Requirements, Approvals, Settings, Help)
│   ├── (workspace)/           # Project workspace & change review UI (/projects/[id], /review)
│   ├── api/                   # Server-only REST API route handlers (clients, projects, AI, questions, public portal)
│   ├── c/[token]/             # No-login client portal page
│   ├── snow/                  # Winter prompt scene route
│   ├── globals.css            # Theme variables (incl. dark mode & scribble --blue color)
│   ├── layout.tsx             # Root layout (TransitionProvider, AmbientSnow, fonts, theme init)
│   ├── not-found.tsx
│   ├── page.tsx               # Interactive prompt landing page
│   └── robots.ts
├── components/
│   ├── charts/                # Dashboard analytics visualizations
│   ├── portal/                # Client portal views (questions, progress rail, brief review, approval actions)
│   ├── questions/             # Client question preview component
│   ├── snow/                  # AmbientSnow and interactive WinterPromptScene
│   ├── ui/                    # Reusable UI primitives (Card, CountUp, AnimatedThemeToggler, BoxLoader)
│   ├── views/                 # Dashboard page view components
│   ├── workspace/             # Split-pane workspace, highlighting, ClientMessageComposer, reconciliation, final brief UI
│   ├── AppShell.tsx
│   ├── Header.tsx
│   ├── Sidebar.tsx
│   └── TransitionProvider.tsx # GSAP scribble page transition provider & TransitionLink
├── lib/
│   ├── ai/                    # Structured JSON pipeline, Gemini/Groq callers, and task prompts/tests
│   ├── auth/                  # Anonymous workspace cookie/hash resolution (session.ts)
│   ├── db/                    # Server-only Supabase client, TypeScript types, and query modules
│   ├── highlight/             # Verbatim quote range matching and unit tests
│   ├── security/              # HTTP helpers and DB-backed rate limiter
│   ├── snow/                  # Snow particle, physics, accumulation, pointer, and snowman helpers
│   ├── tokens/                # Portal link generation and SHA-256 token hashing
│   ├── workspace/             # Brief ordering logic, dynamic client message templates, and unit tests
│   ├── env.ts                 # Zod-validated server environment configuration
│   ├── scribble-data.ts       # Measured path & keyframe timing data for scribble transition
│   └── scribble.ts            # Catmull-Rom spline builder & keyframe sampler
├── supabase/
│   ├── migrations/            # Ordered SQL migrations (001_init.sql -> 013_add_vague_category.sql)
│   ├── README.md              # Database setup notes
│   └── seed.sql               # Optional development seed data
├── DATABASE.md                # Full PostgreSQL schema and ER documentation
├── MVP.md                     # MVP engineering specification
├── PRODUCT.md                 # Product scope and principles
├── middleware.ts              # Edge workspace cookie provisioning, CSRF origin check, and X-Robots-Tag headers
├── next.config.mjs            # Next.js config and strict security headers (CSP, HSTS, etc.)
└── package.json
```

---

## Installation

### Prerequisites

- **Node.js** `>= 22.0.0` (required for `node --experimental-strip-types` test execution and `@types/node ^22`)
- **npm** (comes with Node.js)
- A **Supabase** project ([supabase.com](https://supabase.com))
- An API key for **Google Gemini** and/or **Groq**

### Setup Steps

1. **Clone the repository:**
   ```bash
   git clone https://github.com/rmnthn07/BriefReady_Prodigy.git
   cd BriefReady_Prodigy
   ```

2. **Install dependencies:**
   ```bash
   npm install
   ```

3. **Configure environment variables:**
   Copy `.env.example` to `.env.local` and fill in your credentials (see [Environment Variables](#environment-variables)):
   ```bash
   cp .env.example .env.local
   ```

4. **Run Supabase database migrations:**
   Apply every SQL file in `supabase/migrations/` in **alphabetical order** (`001_init.sql` through `013_add_vague_category.sql`) via the Supabase SQL Editor or the Supabase CLI (`npx supabase db push`).
   - Make sure `012_anonymous_workspaces.sql` and `013_add_vague_category.sql` are both applied—`013` adds the `vague` classification constraint on `public.requirements` and appends `vague_count` to `builder_dashboard_projects` while preserving the post-`002` `question_rounds` and `shared_draft_count` columns.
   - *(Optional)* Load `supabase/seed.sql` after replacing `<hash>` with a valid `bcrypt` password hash.

5. **Start the development server:**
   ```bash
   npm run dev
   ```
   Open [http://localhost:3000](http://localhost:3000) in your browser.

6. **Build for production:**
   ```bash
   npm run build
   npm run start
   ```

---

## Environment Variables

All environment variables are validated at runtime by [`lib/env.ts`](lib/env.ts). Never prefix `SUPABASE_SERVICE_ROLE_KEY` or AI keys with `NEXT_PUBLIC_`.

| Variable | Required | Default | Description |
|---|---|---|---|
| `SUPABASE_URL` | **Yes** | — | Your Supabase Project URL |
| `SUPABASE_SERVICE_ROLE_KEY` | **Yes** | — | Server-only Supabase `service_role` key |
| `LLM_PROVIDER` | No | `gemini` | Active AI provider: `gemini` or `groq` |
| `LLM_MODEL` | No | `gemini-3.5-flash-lite` / `openai/gpt-oss-120b` | Optional model override for the selected provider |
| `LLM_API_KEY` | Conditional | — | API key for `LLM_PROVIDER` (required if provider-specific key is not set) |
| `GEMINI_API_KEY` | Conditional | — | Google Gemini API key (used when `LLM_PROVIDER=gemini`) |
| `GROQ_API_KEY` | Conditional | — | Groq API key (used when `LLM_PROVIDER=groq`, or as automatic fallback for Gemini) |
| `APP_BASE_URL` | No | Request origin | Canonical production URL (e.g., `https://your-app.vercel.app`) for portal links & origin checks |

Example `.env.local`:

```env
SUPABASE_URL=https://your-project-ref.supabase.co
SUPABASE_SERVICE_ROLE_KEY=your-supabase-service-role-key
LLM_PROVIDER=gemini
LLM_MODEL=
LLM_API_KEY=
GEMINI_API_KEY=your-gemini-api-key
GROQ_API_KEY=your-groq-api-key
APP_BASE_URL=http://localhost:3000
```

---

## Usage & API Reference

### Available Scripts

```bash
npm run dev     # Start Next.js development server
npm run build   # Build production bundle
npm run start   # Start production server
npm run lint    # Run ESLint (next lint)
npm test        # Run all 6 unit/pipeline test suites (32 tests)
```

### API Reference

#### Builder Workspace, AI & Projects
| Method | Endpoint | Description |
|---|---|---|
| `GET`, `POST` | `/api/clients` | List or create clients |
| `GET`, `PATCH` | `/api/clients/[id]` | Read or update/archive a client |
| `GET`, `POST` | `/api/projects` | List projects or create a new project with locked original request |
| `GET`, `PATCH`, `DELETE` | `/api/projects/[id]` | Read, update, or delete a project |
| `POST` | `/api/projects/[id]/analyse` | Run AI requirement extraction (4 categories) & quote verification |
| `POST` | `/api/projects/[id]/requirements` | Manually add a requirement |
| `PATCH`, `DELETE` | `/api/requirements/[id]` | Edit, reclassify, or remove a requirement |
| `POST` | `/api/questions` | Create a clarification question |
| `POST` | `/api/questions/generate` | Draft a plain-language clarification question with AI |
| `PATCH`, `DELETE` | `/api/questions/[id]` | Edit, reorder, or delete a draft question |
| `POST` | `/api/projects/[id]/portal-link` | Check, create, or rotate the project's client portal link |
| `POST` | `/api/projects/[id]/rounds/[rid]/send` | Send a clarification round to the client portal |
| `POST` | `/api/projects/[id]/reconcile` | Reconcile client responses into AI change proposals |
| `PATCH` | `/api/proposals/[id]` | Accept, edit, or reject an individual change proposal |
| `POST` | `/api/projects/[id]/proposals/accept-remaining` | Bulk-accept remaining pending proposals |
| `POST` | `/api/projects/[id]/apply` | Apply accepted proposals with pre/post snapshots |
| `POST` | `/api/projects/[id]/finalise-wording` | Format brief wording with AI |
| `PATCH` | `/api/projects/[id]/final/[vid]` | Edit a final brief draft version |
| `POST` | `/api/projects/[id]/final/[vid]/approve` | Record builder approval for a brief version |
| `POST` | `/api/projects/[id]/final/[vid]/share` | Share a brief version to the client portal |
| `POST` | `/api/projects/[id]/final/[vid]/reopen` | Reopen a Final brief into a new draft version |
| `GET` | `/api/projects/[id]/final/export` | Export Final brief (`?format=md` or `?format=pdf` print-ready HTML) |
| `GET` | `/api/search` | Search across workspace projects and clients |
| `POST` | `/api/notifications/seen` | Mark workspace notifications as seen |

#### Public Client Portal (Token-Gated)
| Method | Endpoint | Description |
|---|---|---|
| `POST` | `/api/public/links/[token]/submit` | Submit client answers to open clarification questions |
| `POST` | `/api/public/briefs/[token]/approve` | Record client approval (triggers `finalise_version()` if builder approved) |
| `POST` | `/api/public/briefs/[token]/request-changes` | Submit client change request feedback on a shared draft |
| `POST` | `/api/public/briefs/[token]/reject` | Reject a shared brief draft |

---

## Testing

Run the test suite with:

```bash
npm test
```

This executes Node's native test runner across six verification suites (32 tests):
- `lib/highlight/findRanges.test.ts` — Verbatim quote matching, normalization, overlapping ranges, and byte-identical concatenation
- `lib/ai/analyse.test.ts` — Four-category classification (`confirmed`, `vague`, `unclear`, `missing`), quote downgrade to `Missing`, and retry/validation failure safety
- `lib/ai/reconcile.test.ts` — Proposal normalization, semantic validation, and upstream `429`/`503` propagation
- `lib/ai/finaliseWording.test.ts` — Scope placement and invented-number checks
- `lib/workspace/briefLogic.test.ts` — Unresolved requirement ordering and workspace navigation
- `lib/workspace/clientMessage.test.ts` — Friendly WhatsApp & formal Email templates, dynamic 1 → N question scaling, signature tracking, placeholder token scrubbing, and `wa.me` / `mailto:` link formatting

---

## Contributing

Contributions are welcome! To contribute:

1. Fork the repository and create a feature branch (`git checkout -b feat/your-feature`).
2. Install dependencies and verify the existing tests pass (`npm test`) and lint is clean (`npm run lint`).
3. Keep changes scoped, preserve server-only security boundaries, and add unit tests for new logic.
4. Open a Pull Request describing the problem, your solution, and how it was tested.

---

## License

This project is licensed under the **MIT License** — see the [LICENSE](LICENSE) file for details.

---

## Credits

- **Isometric 3D Box Loader:** Inspired by `@jatin-yadav05` on 21st.dev (styled in [`app/globals.css`](app/globals.css)).
