<div align="center">

<p align="center">
  <img src="docs/project-image.png" alt="Clinic EHR" width="200">
</p>

# Clinic EHR

**A serverless electronic health record system for multi-section clinics.**

[Live demo](https://clinc-ehr.pages.dev) · [Screenshots](#screenshots) · [Features](#features) · [AI import](#ai-assisted-patient-import) · [Architecture](#architecture) · [Getting started](#getting-started)

[![CI](https://github.com/YossefKhalil/Clinic-EHR-System/actions/workflows/ci.yml/badge.svg?branch=master)](https://github.com/YossefKhalil/Clinic-EHR-System/actions/workflows/ci.yml)
[![Live demo](https://img.shields.io/badge/live_demo-clinc--ehr.pages.dev-2ea44f?style=flat-square)](https://clinc-ehr.pages.dev)
[![License: MIT](https://img.shields.io/badge/license-MIT-blue?style=flat-square)](LICENSE)
[![Node.js 20+](https://img.shields.io/badge/node-%E2%89%A520-339933?style=flat-square&logo=node.js&logoColor=white)](#prerequisites)

</div>

## Overview

Clinic EHR is a cloud-native electronic health record system for clinics with multiple sections. It covers patient registration, clinical notes, attachments, pricing, reporting, administration, and AI-assisted data entry in one bilingual interface.

The stack is deliberately serverless: a static Vite build on Cloudflare Pages, Supabase for Postgres, authentication, and Edge Functions, and Cloudinary for attachments. There is no application server, container, or VPS to provision or patch.

The AI import is the exception: the model runs in the browser on the clinic PC's CPU, so extraction never calls a cloud AI provider.

> Clinic EHR was rebuilt from [BelalAhmed2214/health](https://github.com/BelalAhmed2214/health), a Laravel application. The clinic workflow and Bootstrap interface are preserved; the runtime is not.

> **Demo branch.** The `demo` branch runs the whole interface with no backend: the patients, options, staff and a reviewable import job are seeded into `localStorage`, there is no login screen, and the import wizard uses a deterministic demo extractor instead of the model. Every edit is saved in the browser, and the user menu has **Reset demo data** to restore the seed. The `master` branch remains the production Supabase application.

| Area | Details |
| --- | --- |
| **Status** | Core EHR stable · local AI import available |
| **Frontend** | Vite 5, Alpine.js 3, Bootstrap 5.3 |
| **Backend** | Supabase Postgres, Auth, Edge Functions |
| **AI import** | In-browser CPU inference (wllama + LFM3-VL-2B) |
| **Attachments** | Cloudinary |
| **Hosting** | Cloudflare Pages |
| **Languages** | English and Arabic, with full RTL |
| **Access control** | Postgres RLS and JWT-gated Edge Functions |
| **License** | MIT |

## Screenshots

<p align="center">
  <img src="docs/screenshots/dashboard.png" alt="Dashboard with clinic totals, completion status, money by section and source, and recent patients" width="900">
</p>
<p align="center"><em>Dashboard: totals, completion, and money by section and source, with recent patients.</em></p>

| Patients directory | Patient record |
| --- | --- |
| ![Patients directory](docs/screenshots/patients.png) | ![Patient record with clinical notes](docs/screenshots/patient-profile.png) |

| Patient intake registry | Printable patient record |
| --- | --- |
| ![Patient intake registry](docs/screenshots/add-patient.png) | ![Printable patient record](docs/screenshots/patient-report.png) |

| Users management | Patients on mobile |
| --- | --- |
| ![Users management with section grants](docs/screenshots/settings-users.png) | ![Patients directory on a phone](docs/screenshots/mobile-patients.png) |

| Filters | Excel export | Global search |
| --- | --- | --- |
| ![Filters panel](docs/screenshots/filters.png) | ![Excel export options](docs/screenshots/export.png) | ![Global search results](docs/screenshots/search.png) |

| Dashboard in Arabic | Patients in Arabic |
| --- | --- |
| ![Dashboard in Arabic](docs/screenshots/dashboard-ar.png) | ![Patients directory in Arabic](docs/screenshots/patients-ar.png) |

<p align="center"><em>Full RTL support across the dashboard and the patients directory.</em></p>

## Features

### Clinical records

- **Patient registry** with a 17-field intake form: identity, contact details, demographics, address, visit data, diagnosis and treatment plan, funding source, price, and section. The National ID is unique when provided and may be left blank; contact details accept multiple phone numbers.
- **Patient profiles** with editable records, internal notes, completion status, and attachments.
- **Printable record**: a bilingual A4 report with the patient's identity, visit, clinical notes, and attachment list. It follows the active language, fits the main record to one page, and can append each attached image as a separate page.
- **Attachments**: photos are downscaled to a 1600px long side and re-encoded in the browser before uploading directly to Cloudinary; PDFs upload unchanged. Cards load 256/800px signed derivatives, and the original is requested only when the record is opened.
- **Section-aware access**: staff are granted read and/or write access per section; a Super Admin reaches every section and manages accounts.

### Search and reporting

- **Global search** across every patient field, with Arabic-aware normalization and fuzzy matching. A trigger-maintained `search_text` column with a `pg_trgm` GIN index keeps the query fast, and results support full keyboard navigation.
- **Dashboard** with total, completed, and pending counts, section and source breakdowns, a financial summary, and recent patients. Counts and totals come from `SECURITY INVOKER` aggregate RPCs, so section RLS applies without PostgREST's row limit truncating them. The overview is cached for five minutes.
- **Excel export** in Arabic by default, with English available, for all filtered rows, the current page, or selected patients. Columns are selectable, and SheetJS loads only when an export is requested.

### Administration

- **User management** inside Settings through the `manage-user` Edge Function: only Super Admins create, edit, or delete accounts, set the Super Admin role, and grant read/write access per section (write implies read).
- **Sign-in by email or username.** A username is resolved to the account email inside the `login` Edge Function, so staff never need a working mailbox.
- **Editable option lists** for followers, sections, and funding sources, with English and Arabic labels and an active/inactive state. Changes apply without a redeploy.

### AI-assisted import

- **Local, CPU-only extraction** with LiquidAI LFM3-VL-2B and its vision projector, running through wllama and llama.cpp compiled to WebAssembly. No cloud provider, API key, or model upload is involved.
- **One workspace** for add, extract, review, and import, with resumable jobs and a per-browser on/off switch.
- **A review table that mirrors the patients directory.** Every row opens the complete 17-field record, with validation flags, duplicate handling, and a reference to its source.
- **Opt-in by browser.** The entry appears only when the browser supports WebAssembly SIMD and **Settings → AI & Import → Show AI import** is on.

### Experience

- **Bilingual by design**: instant English/Arabic switching, full RTL layout, localized ARIA labels, and a persisted language preference.
- **Toasts**, in-place edits, and single-page navigation with no reloads.
- **Responsive layout** for desktop and mobile, including a mobile navigation bar.
- **Lazy loading** for spreadsheet, document, PDF, and export libraries, so the initial bundle stays small.
- **Deployment resilience**: a guarded `vite:preloadError` handler recovers from stale chunks after a redeploy.

## AI-assisted patient import

The import agent turns existing records into structured patient drafts, then gives staff a review surface before anything reaches the registry. Extraction runs in the browser on the clinic PC's CPU; the feature is opt-in and nothing is sent to a cloud provider.

<p align="center">
  <img src="docs/screenshots/import.png" alt="Import patients screen with a file drop zone, paste box, and local model status" width="900">
</p>
<p align="center"><em>The import workspace. The model runs on the machine and can be downloaded from Settings.</em></p>

<p align="center">
  <img src="docs/screenshots/import-review.png" alt="Review of imported patient drafts with validation flags and a ready-to-import count" width="900">
</p>
<p align="center"><em>Review: drafts stay out of the registry until import is confirmed.</em></p>

### Flow

1. **Add.** Choose or drop files, or paste text. Up to 10 files per import.
2. **Extract.** The browser reads the files, splits them into bounded chunks, and runs the pinned model locally. A thin progress strip shows `done / total` while the app stays usable.
3. **Review.** Draft rows appear in a table styled like the patients directory. Every row opens the complete 17-field record with validation flags, duplicate handling, and a source reference; nothing is written to the registry during extraction.
4. **Import.** Reviewed rows are written to the patient registry with the registrar's context and import provenance. Unfinished jobs resume from the **Add New Patient** dropdown.

### Model and runtime

| Item | Detail |
| --- | --- |
| Model | LiquidAI LFM3-VL-2B, QAD-Q4_0 GGUF (~1.05 GB) |
| Vision projector | `mmproj` Q8_0 GGUF (~203 MB) |
| Runtime | wllama 3.13 with llama.cpp compiled to WebAssembly |
| CPU paths | Relaxed SIMD + JSPI (Chromium/Edge), relaxed SIMD + Asyncify (Firefox), standard SIMD + Asyncify (fallback) |
| Threads | Sized from `hardwareConcurrency`; `SharedArrayBuffer` when the page is cross-origin isolated |
| Defaults | 4096-token context, Q4_0 KV cache, flash attention, model thinking disabled |

The model files are pinned by revision and verified by size and SHA-256. A user can download them from Hugging Face or select two GGUF files already on the machine. The model files stay in browser storage (OPFS, with a Cache Storage fallback) and are never uploaded.

### Supported inputs

| Input | Formats |
| --- | --- |
| Spreadsheets | XLSX, XLSM, XLS; one source per visible sheet |
| Delimited text | CSV and TSV, with encoding and delimiter detection |
| Documents | DOCX and text-layer PDF |
| Images | JPEG, PNG, WebP, GIF, BMP, HEIC, TIFF |
| Text | Pasted text |

Files are identified by content signature, not extension. Limits are 10 files per import, 8 MiB per file, 20 PDF pages, 500 rows, and 120 chunks per job. Oversized files, encrypted PDFs, and zip bombs are rejected before parsing.

### Privacy

There are no provider credentials, no cloud inference, and no AI secrets in the deployment. The browser runs the model locally and talks only to the clinic's own Supabase project, which stores the source chunks, extracted rows, and job state so a review can be paused and resumed. Nothing is sent to a third-party AI provider.

<p align="center">
  <img src="docs/screenshots/settings-ai.png" alt="AI Import settings with the pinned local model, download option, and per-browser toggle" width="900">
</p>
<p align="center"><em>Settings → AI &amp; Import: the pinned model, its files, and the per-browser switch.</em></p>

## Architecture

```mermaid
flowchart LR
    subgraph Browser["Browser"]
        SPA["Clinic EHR SPA<br/>Vite + Alpine.js + Bootstrap"]
        AI["Local AI import<br/>wllama + LFM3-VL-2B<br/>(runs on this PC)"]
    end
    subgraph Cloudflare["Cloudflare Pages"]
        CDN["Static build<br/>immutable caching"]
    end
    subgraph Supabase["Supabase"]
        Auth["Auth<br/>JWT"]
        DB[("Postgres<br/>RLS on every table")]
        Functions["Edge Functions<br/>login · manage-user<br/>import-job · import-cleanup<br/>cloudinary-sign"]
    end
    Cloudinary[("Cloudinary<br/>patient attachments")]
    Actions["GitHub Actions<br/>CI, schema, function deploys"]
    SPA -->|HTTPS| CDN
    SPA -->|sign in| Auth
    SPA -->|PostgREST + RLS| DB
    SPA -->|signed upload| Cloudinary
    SPA -->|JWT| Functions
    AI -->|chunks + rows| Functions
    Functions -->|service role| DB
    Actions -->|schema| DB
    Actions -->|deploy| Functions
```

- Static assets come from Cloudflare's edge; there is no application server in the request path.
- The browser authenticates with Supabase Auth and queries Postgres through PostgREST, where row-level security decides what each JWT may read or write.
- Privileged operations go through Edge Functions that verify the caller's JWT and role, then use the service-role client server-side.
- Attachments upload directly from the browser to Cloudinary. AI extraction has no server inference path: the browser runs the model and sends the source chunks and extracted rows to `import-job` for persistence.

**Trade-offs.** Authorization lives in the database rather than in client code, so a compromised frontend cannot widen access. The static frontend and managed services keep the operational surface small, at the cost of PHP-level server control; the original Laravel application remains the better fit if that control is required.

## Tech stack

| Layer | Technology |
| --- | --- |
| Frontend | Vite 5, Alpine.js 3, Bootstrap 5.3, Bootstrap Icons |
| Backend | Supabase Postgres, Auth, Edge Functions |
| Database | PostgreSQL with row-level security |
| File storage | Cloudinary |
| AI import | wllama 3.13 + llama.cpp WASM, LFM3-VL-2B QAD-Q4_0 + Q8_0 mmproj |
| Documents | SheetJS, mammoth, PDF.js |
| Hosting | Cloudflare Pages |
| CI/CD | GitHub Actions |
| Testing | Vitest, PGlite, fast-check |

## Security model

- **Authentication and authorization.** Supabase Auth issues JWTs, and row-level security is enabled on every table. Section staff are scoped to their grants; a Super Admin bypasses section scoping. Policies use `SECURITY DEFINER` helpers (`is_super_admin`, `can_read_section`, `can_write_section`) with `EXECUTE` revoked from `PUBLIC`, and patient policies resolve the caller's sections once per query. New accounts are created unprivileged; `handle_new_user()` ignores signup metadata for `is_admin` and `section`.
- **Privileged operations.** Edge Functions verify the caller's JWT and role before using the service-role client, and the service-role key never enters the frontend bundle. `login` runs without JWT verification because the caller is signed out, and `import-cleanup` authenticates `pg_cron` calls with a shared secret. No AI provider credentials exist.
- **Data integrity.** National IDs are unique when provided, the Egyptian ID structure is decoded to validate date of birth and governorate, and mobile numbers are normalized. Option values are validated by a trigger against `app_options`, while deactivated options remain valid on historical records. `updated_at` and the registrar's name are maintained by triggers, and date filters convert local day boundaries to UTC.
- **Operational notes.** Signed Cloudinary uploads are the default; the unsigned preset is an explicit local-only fallback and never suitable for patient data. Free Cloudinary environments block PDF delivery by default, so enable **Settings → Security → Allow delivery of PDF and ZIP files** if patient PDFs open with `401` and `X-Cld-Error: deny or ACL failure`. The daily database dump is encrypted and kept as a 30-day artifact, a restore drill verifies every dump, and Cloudinary originals are backed up weekly. Long-term copies must go to private storage, never a branch of this public repository. See [Backup and restore](docs/backup-restore.md).
- **Scope.** This repository is a software project, not a certified medical device or a compliance package. Deployers are responsible for their own regulatory, consent, retention, and security obligations.

## Getting started

### Prerequisites

- **Node.js 20+** and npm. CI uses Node 22.
- A **Supabase** project. The free tier is sufficient for development and small deployments.
- A **Cloudinary** account for patient attachments. Optional for a records-only setup.
- A **Cloudflare Pages** account for deployment. Optional for local development.
- The **Supabase CLI** for deploying Edge Functions or applying the schema.

### 1. Clone and install

```bash
git clone https://github.com/YossefKhalil/Clinic-EHR-System.git
cd Clinic-EHR-System
npm install
```

### 2. Configure the frontend

Copy the environment template and fill in your project values:

```bash
cp .env.example .env
```

```dotenv
VITE_SUPABASE_URL=https://<project-ref>.supabase.co
VITE_SUPABASE_ANON_KEY=<anon-key>
VITE_CLOUDINARY_CLOUD_NAME=<cloud-name>
VITE_CLOUDINARY_UPLOAD_PRESET=clinic_ehr_uploads
```

| Variable | Required | Purpose |
| --- | --- | --- |
| `VITE_SUPABASE_URL` | Yes | Supabase project URL |
| `VITE_SUPABASE_ANON_KEY` | Yes | Public anon key; RLS enforces access |
| `VITE_CLOUDINARY_CLOUD_NAME` | For attachments | Cloudinary cloud name |
| `VITE_CLOUDINARY_UPLOAD_PRESET` | For unsigned attachments | Unsigned upload preset |
| `VITE_CLOUDINARY_AUTHENTICATED` | No | Defaults to `true`: signed uploads and authenticated delivery. Set `false` only for local unsigned-preset setup. |
| `VITE_COMPRESS_ATTACHMENTS` | No | `false` uploads photos untouched; compression is on by default |

These values are public and embedded at build time. Never put a service-role key in a `VITE_*` variable.

### 3. Create the database

Run [`supabase/schema.sql`](supabase/schema.sql) in the Supabase SQL Editor. It creates the tables, triggers, indexes, RLS policies, and import tables, and is idempotent, so re-running it repairs an existing database. Then run [`supabase/verify-schema.sql`](supabase/verify-schema.sql) to check the columns the Edge Functions depend on.

To apply the schema from CI, add the `SUPABASE_DB_URL` repository secret and run the **Supabase Schema** workflow. Use the session pooler on port `5432` (or a direct connection), not the transaction pooler on `6543`, which cannot reliably run DDL.

> For long-term maintenance, move to versioned Supabase CLI migrations. This repository currently uses one idempotent schema file.

### 4. Deploy the Edge Functions

```bash
supabase login
supabase link --project-ref <project-ref>
supabase functions deploy manage-user
supabase functions deploy login --no-verify-jwt
supabase functions deploy import-cleanup --no-verify-jwt
supabase functions deploy import-job
supabase functions deploy cloudinary-sign
```

```bash
supabase secrets set IMPORT_CLEANUP_SECRET="$(openssl rand -hex 32)"
supabase secrets set CLOUDINARY_CLOUD_NAME=<cloud-name>
supabase secrets set CLOUDINARY_API_KEY=<api-key>
supabase secrets set CLOUDINARY_API_SECRET=<api-secret>
```

`login` and `import-cleanup` skip JWT verification because callers are signed out or authenticated by a shared secret. `CLOUDINARY_*` lets `cloudinary-sign` sign uploads and delivery URLs. Supabase provides `SUPABASE_SERVICE_ROLE_KEY` to hosted functions. There is no AI enable flag or provider secret; each browser turns the import entry on or off in Settings.

### 5. Create the first Super Admin

New accounts have no privileges and no section. After signing up, promote the first account in the SQL Editor:

```sql
update public.users
set is_super_admin = true, is_admin = true
where email = 'you@example.com';
```

A Super Admin can then create users and grant per-section read/write access from Settings.

The sign-in form takes the account **email or its username** — the part before the `@`. A username is resolved inside the `login` Edge Function, so staff never need a working mailbox. Two accounts whose emails share a local part (`sara@a.com`, `sara@b.com`) must sign in with the full address.

### 6. Run locally

```bash
npm run dev
```

Vite serves the app at `http://localhost:3000`. The AI import works in any browser that supports WebAssembly SIMD. Open **Settings → AI & Import** to download the pinned model or select two GGUF files on the machine, then use **Add New Patient → Import from file or paste**.

### 7. Build

```bash
npm run build
npm run preview
```

The production build is written to `dist/`.

## Deployment

### Cloudflare Pages

| Setting | Value |
| --- | --- |
| Build command | `npm run build` |
| Output directory | `dist` |
| Node version | 22 |

Add the `VITE_*` variables from `.env.example` as **build environment variables**. They are read at build time; runtime variables are not used by a static build. `public/_headers` sets the cross-origin isolation headers the AI runtime uses for multithreading, plus long-lived caching for the WebAssembly artifacts.

### GitHub Actions

| Workflow | Trigger | Purpose |
| --- | --- | --- |
| **CI** | Push and pull request | Install, lint, registry check, tests with coverage, build |
| **Deploy Edge Functions** | Push touching `supabase/functions/**` or `supabase/schema.sql` | Apply the schema and deploy the functions |
| **Supabase Schema** | Manual | Apply and verify `supabase/schema.sql` |
| **Backup and restore drill** | Daily | Encrypted dump, then a restore into a throwaway Postgres |
| **Cloudinary backup** | Weekly | Download and encrypt attachment originals |
| **Keep-alive** | Daily schedule | Query the database so a free-tier project does not pause |

The deploy workflow targets the project ref in `.github/workflows/deploy-functions.yml`. Change it to your own ref before using the workflow in a fork.

### Repository secrets

| Secret | Used by | Purpose |
| --- | --- | --- |
| `SUPABASE_DB_URL` | Schema, Deploy, Backup | Postgres connection string |
| `SUPABASE_ACCESS_TOKEN` | Deploy | Supabase CLI authentication |
| `SUPABASE_URL` | Keep-alive | Project URL |
| `SUPABASE_KEY` | Keep-alive | Public anon key |
| `BACKUP_PASSPHRASE` | Backup | Encryption passphrase for dumps |
| `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, `CLOUDINARY_API_SECRET` | Backup | Access to attachment originals |

## Testing

```bash
npm test               # unit and RLS suites
npm run test:coverage  # coverage gate used by CI
npm run test:db        # RLS policies only
npm run lint           # ESLint
npm run check:registry # field registry and schema contract
```

The suite contains **465 tests across 42 files**. RLS tests run against an in-process Postgres (PGlite) loaded with `supabase/schema.sql`, so policies are exercised against real SQL rather than mocks. Import fixtures cover XLSX, CSV, DOCX, and PDF readers, and property-based tests cover the normalizers. CI runs lint, the registry check, coverage, and the production build on every push and pull request.

## Project structure

```text
.
├── index.html                  # SPA shell and page templates
├── src/
│   ├── main.js                 # Alpine application controller
│   ├── services/               # Supabase, patients, dashboard, export, options, report
│   ├── features/import-agent/  # Wizard, readers, review state
│   │   ├── local/              # CPU runtime: wllama, model store, manifest
│   │   └── readers/            # XLSX, CSV, DOCX, PDF, image, text
│   ├── locales/                # English and Arabic translations
│   └── styles/                 # Bootstrap overrides and RTL styles
├── supabase/
│   ├── schema.sql              # Tables, triggers, RLS, import schema
│   ├── verify-schema.sql       # Column checks used by CI
│   └── functions/              # _shared, cloudinary-sign, import-cleanup,
│                               # import-job, import-extract, login, manage-user
├── public/wllama/              # WebAssembly runtime artifacts
├── m0/                         # Runtime feasibility harness
├── tests/                      # unit, rls, fixtures
├── docs/                       # Design notes, screenshots, import architecture
├── scripts/                    # Registry and fixture tooling
├── .github/workflows/          # CI, schema, deploys, backups, keep-alive
├── .env.example
├── package.json
└── vite.config.js
```

## Status and roadmap

**Stable:** patient registry, profiles, attachments, global search, dashboard with financial summary, Excel export, user management with section scoping, editable options, English/Arabic UI with RTL, and local AI import with review, resume, and commit.

**Planned:** versioned Supabase migrations; import batch undo and usage reporting; expanded browser-level test coverage; further model and runtime tuning for low-end clinic PCs.

## Documentation

- [AI import design and milestones](docs/import-agent/): pipeline, readers, persistence, review UI, and the local CPU runtime evidence.
- [Database schema](supabase/schema.sql) and [schema verification](supabase/verify-schema.sql).
- [Backup and restore](docs/backup-restore.md).
- [Environment template](.env.example).

## Contributing

Contributions are welcome. Open an issue to discuss substantial changes, keep pull requests focused, and run `npm run lint`, `npm test`, and `npm run build` before submitting. When changing the database, update `supabase/schema.sql` and `supabase/verify-schema.sql` together.

## License

Released under the MIT License. See [LICENSE](LICENSE).

## Acknowledgements

- [BelalAhmed2214/health](https://github.com/BelalAhmed2214/health) for the original Laravel application and clinic workflow.
- The Supabase, Cloudinary, Cloudflare, Bootstrap, Alpine.js, and Vite teams.
- [LiquidAI](https://huggingface.co/LiquidAI) for the LFM3-VL-2B model.
- Maintained by [Yossef Khalil](https://github.com/YossefKhalil).