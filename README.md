# Easy.Doc

Easy.Doc is a set of simple PDF and image tools. Almost every tool runs in the visitor's browser, so those files are never uploaded. PDF to DOCX is the exception: that file is uploaded, converted on a server, and then deleted.

The public site and the admin site are React apps built with Vite. Shared PDF work lives in a plain TypeScript package. Settings, ads, feedback, analytics, and conversion jobs are stored in Supabase.

The previous single-page site is kept in [`legacy/`](legacy/) as a reference. New work does not go there.

## What works today

| Tool | Status |
| --- | --- |
| Merge PDF | Works in the browser |
| Split, compress, delete pages, watermark | Listed, not rebuilt yet |
| Rotate, organize, extract, page numbers, PDF to images | Listed, not built yet |
| Image to PDF, resize, crop, compress image | Listed, not rebuilt yet |
| PDF to DOCX | API and worker exist. The public button is still off. Needs Supabase, a service role key, and Gotenberg |

Admin can sign in, edit the site name and maintenance mode, manage five ad slots, review feedback, and read analytics. An account can open the admin only when its Supabase `app_metadata.role` is `admin`.

Ad slots stay off until you enable them. Leave AdSense disabled until Google approves the live site.

## Repository layout

```
apps/web          Public site (port 5173)
apps/admin        Admin site (port 5174)
packages/pdf      PDF operations and tests. No page code
packages/shared   Tool ids, ad slots, feedback statuses
services/convert  PDF to DOCX API (port 8787) and queue worker
supabase/         SQL migrations
legacy/           The original static site
```

Browser tools call a function in `packages/pdf` and download the result. That function does not know about buttons, routes, or Supabase. The screen only reads public settings and writes an analytics event.

PDF to DOCX uses three pieces:

1. The visitor's browser uploads the PDF to the conversion API.
2. The API stores the file temporarily and inserts a row in `conversion_jobs`.
3. A worker claims that row and sends the PDF to Gotenberg, which runs LibreOffice.

The public site never talks to Gotenberg.

## Requirements

- Node.js 20 or newer
- pnpm 11 (`corepack enable`, then `corepack prepare pnpm@11.17.0 --activate` if `pnpm` is missing)
- A Supabase project
- Docker Desktop, only if you are running PDF to DOCX

## Setup

Install dependencies from the repository root:

```powershell
pnpm install
```

Copy the environment template and fill it in:

```powershell
copy .env.example .env
```

There is one `.env` file, at the repository root. The public site, the admin site, and the conversion service all read it.

| Variable | Who reads it | Purpose |
| --- | --- | --- |
| `VITE_SUPABASE_URL` | Public site, admin, conversion service | Supabase project URL |
| `VITE_SUPABASE_ANON_KEY` | Public site and admin | Publishable key. Safe to ship in the browser. Access is limited by row-level security |
| `SUPABASE_SERVICE_ROLE_KEY` | Conversion service only | Bypasses row-level security for the job queue. Never prefix this with `VITE_` |
| `GOTENBERG_URL` | Conversion worker | LibreOffice container. Default `http://localhost:3000` |
| `PORT` | Conversion API | Default `8787` |
| `CORS_ORIGIN` | Conversion API | Site allowed to upload. Default `http://localhost:5173` |
| `MAX_QUEUE` | Conversion API | How many jobs may be waiting or running. Default `20` |
| `CONVERT_TMP_DIR` | Conversion service | Local folder for files when no bucket is set |
| `CONVERT_BUCKET` | Conversion service | Optional private Supabase Storage bucket, for more than one worker machine |

Vite only exposes variables whose names start with `VITE_` to the browser. The service role key stays on the server because it does not use that prefix.

The service role key is in the Supabase dashboard under Project Settings → API. The old static site did not have this key.

### Database

[`supabase/migrations/20261207120000_easydoc.sql`](supabase/migrations/20261207120000_easydoc.sql) creates `app_settings`, `pdf_tools`, `ad_slots`, `user_feedback`, `analytics_events`, and `conversion_jobs`, plus row-level security.

If this Supabase project already has those tables, compare the migration with the live database before applying it. Running it unchanged will fail when a policy already exists.

Apply it with the Supabase CLI from the repository root:

```powershell
supabase db push
```

Or paste the SQL into the Supabase SQL editor after reviewing it.

Create the administrator in Supabase Authentication, then set the user's app metadata:

```json
{ "role": "admin" }
```

Public visitors can insert feedback and analytics, and they can read the site name, maintenance flag, and enabled ads. They cannot read feedback, analytics, or conversion jobs. The conversion worker uses the service role key, which bypasses those rules.

## Run it

From the repository root:

```powershell
pnpm dev:web
```

Open http://localhost:5173.

```powershell
pnpm dev:admin
```

Open http://localhost:5174.

`pnpm dev` starts both sites together.

Other commands:

```powershell
pnpm test     # merge tests
pnpm build    # production build of both sites
```

### PDF to DOCX

Start Gotenberg first. Install [Docker Desktop](https://www.docker.com/products/docker-desktop/), start it, then:

```powershell
docker run --rm -p 127.0.0.1:3000:3000 gotenberg/gotenberg:9
```

Leave that window open. Then, in two more terminals, with `SUPABASE_SERVICE_ROLE_KEY` filled in:

```powershell
pnpm dev:convert
pnpm worker
```

- `8787` is the Easy.Doc conversion API (`GET /health`, `POST /convert/pdf-to-docx`).
- `3000` is Gotenberg. Only the worker calls it.
- `5173` is the public site during development. `CORS_ORIGIN` should match it.

The public PDF to DOCX screen is not wired up yet. The API accepts a multipart field named `file` (PDF, 20 MB maximum) and returns a job id. Poll `GET /convert/jobs/:id`, then download `GET /convert/jobs/:id/download`. The PDF and the Word file are deleted after download, or after 15 minutes.

Uploads are limited to 5 per address each 10 minutes. If the queue is already at `MAX_QUEUE`, the API refuses the file.

## Ports

| Port | Process |
| --- | --- |
| 5173 | Public site (`pnpm dev:web`) |
| 5174 | Admin (`pnpm dev:admin`) |
| 8787 | Conversion API (`pnpm dev:convert`) |
| 3000 | Gotenberg (`docker run`) |

Merge does not use 8787 or 3000.

## Project scripts

| Script | What it does |
| --- | --- |
| `pnpm dev` | Public site and admin together |
| `pnpm dev:web` | Public site only |
| `pnpm dev:admin` | Admin only |
| `pnpm dev:convert` | Conversion API, reading the root `.env` |
| `pnpm worker` | Conversion worker |
| `pnpm test` | `packages/pdf` tests |
| `pnpm build` | Typecheck and production build of both sites |

## Privacy

Merge reads the selected PDFs in the browser and downloads `merged-document.pdf`. Those bytes are not sent to Supabase.

Analytics stores an event name, an anonymous browser id from `localStorage`, and the page path. It does not store the document.

When advertisements are enabled, the shell loads the configured slot. Switching tools does not reload the ad. The admin site never loads the ad script.
