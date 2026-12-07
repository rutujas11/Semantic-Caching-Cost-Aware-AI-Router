# CacheWise AI

**Intelligence, without the unnecessary compute.**

CacheWise AI is a semantic caching and cost-aware model routing platform for RAG-style AI applications. It runs **real open-source Hugging Face models directly in the browser** with Transformers.js. There are no paid APIs, no API keys and no Hugging Face token.

- A real embedding model (`all-MiniLM-L6-v2`) turns each question into a 384-d vector.
- A semantic cache compares that vector against your previous questions (cosine similarity ≥ threshold) and reuses the answer when the meaning matches.
- On a miss, a complexity analyzer scores the prompt 0–100 and routes it to a small model (SmolLM2-360M) or a large one (SmolLM2-1.7B).
- Every request records measured latency, tokenizer-based token counts, the model ID and the backend (WebGPU or WASM) it actually ran on.
- Firebase (anonymous auth + Firestore) stores each user's cache, request logs and settings privately.

> Screenshots: _add yours here after deploying_ (`docs/overview.png`, `docs/playground.png`, `docs/router.png`).

---

## Contents

1. [Architecture](#architecture)
2. [Hugging Face model compatibility](#hugging-face-model-compatibility)
3. [Features](#features)
4. [Project structure](#project-structure)
5. [Installation & local run](#installation--local-run)
6. [Firebase setup](#firebase-setup)
7. [Environment variables](#environment-variables)
8. [Push to GitHub](#push-to-github)
9. [Deploy to Vercel](#deploy-to-vercel)
10. [Verify the deployment](#verify-the-deployment)
11. [Testing](#testing)
12. [Security](#security)
13. [Cost model: what is real and what is estimated](#cost-model-what-is-real-and-what-is-estimated)
14. [Known limitations](#known-limitations)

---

## Architecture

```
 Browser tab
 ┌───────────────────────────────────────────────────────────────────────────────┐
 │  Next.js App Router UI (React, Tailwind, Framer Motion, Recharts)             │
 │        │                                                                      │
 │        ▼                                                                      │
 │  Zustand store ── runQuery() pipeline (pure, unit-tested)                     │
 │        │   1. validate + rate-limit                                           │
 │        │   2. exact-match lookup (normalized text)                            │
 │        │   3. embed query ──────────────┐                                     │
 │        │   4. cosine search vs cache    │                                     │
 │        │   5. HIT → return cached answer│                                     │
 │        │   6. MISS → complexity score → small | large model                   │
 │        │   7. save entry + request log  │                                     │
 │        ▼                                ▼                                     │
 │  Repository ◄────────────┐     Web Worker (ai.worker.ts)                      │
 │   ├ Firestore (if env)   │      Transformers.js 3.8 + ONNX Runtime Web        │
 │   └ IndexedDB (fallback) │      WebGPU (q4f16) or WASM (q8/q4)                │
 └──────────┬───────────────┴──────────────────┬────────────────────────────────┘
            │                                  │ model weights (first use only,
            ▼                                  ▼ then Cache Storage)
   Firebase Auth (anonymous)            huggingface.co (public repos, no token)
   Firestore users/{uid}/…
```

Key decisions:

- **Inference runs in a Web Worker**, so the UI never blocks. Model loads are de-duplicated, generation streams tokens back, and the **Stop** button interrupts generation through `InterruptableStoppingCriteria`.
- **Fully static deployment.** Every route is pre-rendered. Vercel serves it from the CDN with no serverless functions, so there is no cold start and no server state.
- **Transformers.js is served from the app's own origin.** At `predev`/`prebuild`, `scripts/vendor-transformers.mjs` copies the prebuilt browser bundle and ONNX Runtime WASM files from `node_modules` into `public/vendor/`. This avoids a Next 14 minifier incompatibility and removes the runtime CDN dependency.
- **Cross-origin isolation** (`COOP: same-origin`, `COEP: credentialless`) enables multi-threaded WASM while still allowing downloads from the Hugging Face CDN.
- **Storage is pluggable.** If the `NEXT_PUBLIC_FIREBASE_*` variables are present the app uses Firestore. Otherwise it runs in *local mode* on IndexedDB, so a fresh clone works with zero setup.

## Hugging Face model compatibility

Each model was checked against its Hugging Face repo listing for Transformers.js-compatible ONNX weights. Sizes are the weight files actually downloaded for each backend.

| Role | Model | Repo | WebGPU dtype / size | WASM dtype / size |
|---|---|---|---|---|
| Embeddings (default) | all-MiniLM-L6-v2 | [`Xenova/all-MiniLM-L6-v2`](https://huggingface.co/Xenova/all-MiniLM-L6-v2) | runs on WASM · q8 · 23 MB | q8 · 23 MB |
| Embeddings (alt) | all-MiniLM-L6-v2 (official) | [`sentence-transformers/all-MiniLM-L6-v2`](https://huggingface.co/sentence-transformers/all-MiniLM-L6-v2) | fp32 · 90 MB | fp32 · 90 MB |
| Small (default) | SmolLM2-360M-Instruct | [`HuggingFaceTB/SmolLM2-360M-Instruct`](https://huggingface.co/HuggingFaceTB/SmolLM2-360M-Instruct) | q4f16 · 273 MB | q8 · 365 MB |
| Small (tiny) | SmolLM2-135M-Instruct | [`HuggingFaceTB/SmolLM2-135M-Instruct`](https://huggingface.co/HuggingFaceTB/SmolLM2-135M-Instruct) | q4f16 · 118 MB | q8 · 137 MB |
| Small (alt) | Qwen2.5-0.5B-Instruct | [`onnx-community/Qwen2.5-0.5B-Instruct`](https://huggingface.co/onnx-community/Qwen2.5-0.5B-Instruct) | q4f16 · 483 MB | q8 · 512 MB |
| Large (default) | SmolLM2-1.7B-Instruct | [`HuggingFaceTB/SmolLM2-1.7B-Instruct`](https://huggingface.co/HuggingFaceTB/SmolLM2-1.7B-Instruct) | q4f16 · 1.11 GB | q4 · 1.41 GB |

Notes:

- `Xenova/all-MiniLM-L6-v2` is the same `sentence-transformers/all-MiniLM-L6-v2` model, converted and int8-quantized for Transformers.js. The official repo is available in Settings as the fp32 option.
- If the GPU lacks `shader-f16`, WebGPU falls back to plain `q4` weights automatically.
- Memory: the 1.7B model needs roughly 1.5–2.5 GB of free GPU/RAM. On devices without WebGPU it runs on the CPU, which works but is slow. Use the 135M or 360M model there.
- **No Hugging Face account or token is needed.** All repos are public. Your HF account is not used by the app.

## Features

| Area | What it does |
|---|---|
| **Onboarding** | Welcome screen → anonymous sign-in → WebGPU check → embedding model download with progress → opt-in generation model downloads (sizes shown) → real similarity test → dashboard. Large models are never downloaded automatically. |
| **Overview** | Greeting, live system status (storage, backend, models), metric cards (requests, hit rate, estimated cost avoided, latency), request-volume chart, hit/miss split, model distribution, cost trend, latency comparison, live activity feed. |
| **AI Playground** | Streaming chat with real local inference. Auto-route / Small / Large selector, threshold indicator, Stop (cancellation), Copy, Regenerate (bypasses the cache and replaces the entry), and an expandable **execution trace** with real runtime data for cache, router, inference and cost. Includes a 5-step **guided demo** and *Reset demo data*. |
| **Semantic Cache** | Debounced **semantic search** that ranks entries by real cosine similarity, plus filters (model, live/expired) and sort. Shows hit counts, model, backend, TTL bar and an expandable response. Per-entry invalidation, purge expired, clear all, a cache-health split, threshold and TTL sliders, and a **similarity inspector** that compares two questions. |
| **Model Router** | Animated pipeline diagram that lights up the actual path of any recent request. Complexity breakdown per signal, a *complexity lab* for scoring any prompt, a threshold slider, and model cards showing ID, size, dtype, backend, load status, observed latency, throughput and request count. |
| **Analytics** | 1h/24h/7d/30d/all filters. Request distribution, estimated cost savings, cache performance (exact vs semantic), model usage, inference-backend distribution, p50/p90/p99 latency per path, and **CSV export** with formula-injection protection. |
| **Request History** | Paginated straight from Firestore (`startAfter` cursors), 20 per page, with expandable execution details. |
| **Settings** | Similarity threshold, TTL, complexity threshold, auto-routing, model selection, max tokens, preferred backend, auto-load and auto-download preferences, illustrative pricing, removal of downloaded model files, a **hardware compatibility** report, and data deletion. |

### How routing works

`src/lib/routing/complexity.ts` scores six signals (capped at 100):

| Signal | Points |
|---|---|
| Query length | 1 per word beyond 6, max 20 |
| Number of questions | 10 per extra `?`, max 20 |
| Technical terminology | 7 per distinct term, max 28 |
| Multi-step instructions | 12 per pattern (step-by-step, how do I…, build/design, lists of requirements), max 24 |
| Reasoning requirements | 10 per cue (why, compare, trade-off, design, optimize…), max 20 |
| Requested output complexity | 8 per cue (detailed, code, table/plan, explain how…), max 16 |

The score is compared with the threshold (default **35**): ≤ 35 goes to the small model, > 35 to the large one. For example, *"What is Docker?"* scores 7 (small) and *"Explain how to design a scalable RAG system with semantic caching and intelligent routing."* scores 66 (large).

If the router picks the large model but it hasn't been downloaded, the request is answered by the small model. The UI, the execution trace and the request log all state this fallback; the app never labels a small-model answer as large.

## Project structure

```
├── firestore.rules              # owner-only security rules (deploy these!)
├── firebase.json                # lets `firebase deploy --only firestore:rules` find the rules
├── .env.example                 # Firebase web config variables
├── scripts/vendor-transformers.mjs  # copies Transformers.js + ORT WASM into public/vendor
├── src/
│   ├── app/
│   │   ├── page.tsx             # landing page
│   │   ├── onboarding/          # 6-step onboarding
│   │   └── dashboard/           # overview, playground, cache, router, analytics, history, settings
│   ├── components/
│   │   ├── layout/              # collapsible sidebar with AI status, topbar, mobile nav
│   │   ├── playground/          # chat turn, composer, execution trace, demo panel, markdown renderer
│   │   ├── cache/               # similarity inspector
│   │   ├── router/              # animated route diagram, model cards, complexity breakdown
│   │   ├── charts/              # Recharts + HTML charts, validated colour palette
│   │   ├── common/              # metric cards, status dots, model status, error boundary, dialogs
│   │   └── ui/                  # shadcn-style primitives (Radix)
│   ├── config/                  # model registry (IDs, dtypes, sizes) + defaults
│   ├── hooks/                   # model info, debounce
│   ├── lib/
│   │   ├── ai/                  # worker, worker protocol, client RPC, hardware detection
│   │   ├── cache/               # exact + semantic matching, TTL, eviction
│   │   ├── routing/             # complexity analyzer + router
│   │   ├── pipeline/            # runQuery(): the end-to-end request pipeline
│   │   ├── analytics/           # summaries, percentiles, time buckets, CSV
│   │   ├── cost/                # hosted-equivalent cost estimates
│   │   ├── firebase/            # Firestore + IndexedDB repositories, validators
│   │   └── security/            # token-bucket rate limiter
│   ├── store/app-store.ts       # Zustand store: session, models, cache, logs, chat
│   └── types/
└── tests/                       # Vitest unit tests (66)
```

## Installation & local run

Requirements: **Node.js 18.18+** (20 LTS recommended) and a Chromium-based browser (Chrome/Edge 113+) for WebGPU. Firefox and Safari work on WASM.

```bash
npm install
npm run dev          # http://localhost:3000. Runs in local mode until you add Firebase env vars
```

Other scripts:

```bash
npm test             # unit tests (Vitest)
npm run lint         # ESLint
npm run build        # production build (all routes static)
npm start            # serve the production build
```

To connect Firebase locally, copy `.env.example` to `.env.local`, fill in the values (see below) and restart `npm run dev`.

## Firebase setup

Everything here works on the free **Spark** plan. No Blaze features are used.

1. **Create a project.** Go to <https://console.firebase.google.com> → *Add project* and name it (e.g. `cachewise-ai`). Google Analytics is optional.
2. **Enable anonymous authentication.** Go to *Build → Authentication → Get started → Sign-in method → Anonymous → Enable → Save*.
3. **Create Firestore.** Go to *Build → Firestore Database → Create database*, pick a location close to your users, and start in **production mode**. The rules below replace the default lock-down.
4. **Register a web app.** Go to *Project settings (gear icon) → General → Your apps → Web (`</>`)*, give it a nickname, and skip Firebase Hosting. Copy the `firebaseConfig` values. You'll need them for the environment variables.
5. **Deploy the security rules.** Choose one option:
   - **Console:** go to *Firestore Database → Rules*, paste the contents of [`firestore.rules`](firestore.rules), and click *Publish*.
   - **CLI:**
     ```bash
     npm install -g firebase-tools
     firebase login
     firebase use --add            # select your project, alias "default"
     firebase deploy --only firestore:rules
     ```
6. **(Recommended)** Under *Authentication → Settings → Authorized domains*, add your Vercel domain (e.g. `cachewise-ai.vercel.app`).
7. **(Optional hardening)** In Google Cloud Console → *APIs & Services → Credentials*, restrict the browser API key to HTTP referrers `https://your-domain.vercel.app/*` and `http://localhost:3000/*`.

Data layout (everything is scoped under the user's UID):

```
users/{uid}                         uid, createdAt, lastSeenAt, preferences
users/{uid}/cacheEntries/{id}       ownerUid, originalQuery, normalizedQuery, response, embedding[384],
                                    embeddingModelId, modelId, modelTier, backend, inputTokens,
                                    outputTokens, createdAt, expiresAt, hitCount, lastAccessedAt
users/{uid}/requestLogs/{id}        ownerUid, query, selectedModel, cacheStatus, similarityScore,
                                    inferenceLatencyMs, estimatedCost, tokenEstimate, createdAt, …
users/{uid}/userSettings/default    ownerUid, similarityThreshold, smallModelKey, largeModelKey,
                                    complexityThreshold, cacheTtlMinutes, …
```

The collections are subcollections of `users/{uid}` rather than top-level collections filtered by `ownerUid`. This makes ownership structural, keeps the rules simple, and means queries need no composite indexes. Every document still carries `ownerUid`, and the rules check it.

## Environment variables

| Variable | Required | Where to find it |
|---|---|---|
| `NEXT_PUBLIC_FIREBASE_API_KEY` | for Firebase mode | Firebase web app config → `apiKey` |
| `NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN` | for Firebase mode | `authDomain` |
| `NEXT_PUBLIC_FIREBASE_PROJECT_ID` | for Firebase mode | `projectId` |
| `NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET` | optional | `storageBucket` |
| `NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID` | optional | `messagingSenderId` |
| `NEXT_PUBLIC_FIREBASE_APP_ID` | for Firebase mode | `appId` |

These are **public client configuration**, not secrets; Firebase is designed for them to ship in the browser bundle, and access is enforced by `firestore.rules`. No other variables exist: no Hugging Face token, no AI API key, no Firebase Admin credentials. If the variables are missing, the app runs in local (IndexedDB) mode.

## Push to GitHub

Create an empty repository on GitHub (no README or .gitignore), then from the project folder run:

```bash
git init
git add .
git status                      # check that .env.local, node_modules and public/vendor are NOT listed
git commit -m "CacheWise AI: semantic caching and cost-aware routing with in-browser models"
git branch -M main
git remote add origin https://github.com/<your-github-username>/cachewise-ai.git
git push -u origin main
```

`.gitignore` already excludes `node_modules`, `.next`, `.env*.local` and `public/vendor` (that folder is regenerated on every build).

## Deploy to Vercel

1. Sign in at <https://vercel.com> with GitHub (the free Hobby plan is enough).
2. Click *Add New… → Project*, then **Import** your `cachewise-ai` repository.
3. Vercel auto-detects **Next.js**. Leave the build command (`npm run build`, which runs the `prebuild` vendor step automatically), the output directory and the install command at their defaults.
4. Expand **Environment Variables** and add the six `NEXT_PUBLIC_FIREBASE_*` variables from the table above for *Production*, *Preview* and *Development*.
5. Click **Deploy**. The build takes about 1–2 minutes and every page is served statically.
6. Copy your production domain (e.g. `cachewise-ai.vercel.app`) into Firebase *Authentication → Settings → Authorized domains*.
7. If you change environment variables later, trigger a redeploy (*Deployments → ⋯ → Redeploy*), because `NEXT_PUBLIC_*` values are baked in at build time.

## Verify the deployment

1. Open the site and click **Get started**.
2. In onboarding step 2 the panel should say **"Signed in anonymously to Firebase"**. If it says *local browser storage*, the env vars didn't reach the build, so redeploy.
3. Step 3 downloads the 23 MB embedding model. Step 5 shows two real similarity scores; the related pair should score far higher than the unrelated one.
4. In the Playground, run **Guided demo → 1 Exact cache hit**. Approve the small-model download; the first answer is a `MISS`, the repeat is `HIT · exact`. Open the execution trace to see the measured timings.
5. In the Firebase console under *Firestore → Data*, you should see `users/<uid>/cacheEntries` and `requestLogs` documents.
6. Optional rules check: open the site in a private window (a different anonymous UID). The cache there is empty, because users can't see each other's data.
7. DevTools → Console should show `self.crossOriginIsolated === true` (multi-threaded WASM).

## Testing

```bash
npm test
```

There are 66 unit tests across 7 files:

| File | Covers |
|---|---|
| `similarity.test.ts` | cosine similarity math, zero vectors, dimension mismatch, normalization |
| `semantic-cache.test.ts` | exact matching and normalization, semantic matching, inclusive threshold, best-of-N, embedding-model isolation, TTL expiry, LRU eviction |
| `routing.test.ts` | complexity scoring (not length-only, multi-question, bounds), small/large routing for the spec's examples, threshold, manual override |
| `cost-analytics.test.ts` | hosted-cost formula, hit rate, savings, model usage, latency averages, nearest-rank percentiles, time buckets, backend distribution, CSV escaping and injection protection |
| `security.test.ts` | ownership validation, malformed records, query size limits, settings clamping, rate limiter, rules file asserts owner-only access with a default deny |
| `pipeline.test.ts` | end-to-end `runQuery`: miss → generate → cache, exact hit skips embedding and inference, semantic hit, unrelated query never reuses a wrong answer, honest fallback, generation errors propagate (no invented answer), empty and interrupted outputs are not cached, bypass, regenerate; plus a source scan proving generation only goes through the Transformers.js worker |
| `ai-client.test.ts` | the worker RPC interface: embedding request/response, token streaming, typed error mapping |

The app was also tested end to end in Chromium against a production build, with real model downloads from Hugging Face. See the delivery notes for those results.

## Security

- **Authentication:** Firebase anonymous auth. Each browser gets a stable private UID.
- **Authorization:** `firestore.rules` allows each user to read and write only `users/{their uid}/…`. A catch-all rule denies everything else. Writes are schema-checked: allowed keys, string lengths (query ≤ 1000, response ≤ 12 000), embedding size (≤ 1024), enum values, `ownerUid == auth.uid`, and `actualApiCost == 0`. Cache hits may only increment `hitCount`/`lastAccessedAt`, and request logs are immutable.
- **Client-side validation** mirrors the rules (`src/lib/firebase/validators.ts`), so bad writes fail before they reach the network.
- **Abuse protection:** a token-bucket rate limiter (12 requests/min) and a 1000-character query limit. Inference runs on the user's own device, so there is no shared compute to abuse.
- **No secrets anywhere:** there are no API keys or tokens in the code, the bundle or Firestore. Firebase web config is public by design.
- **Privacy:** prompts are never sent to any AI provider. Conversations are stored only in the user's own Firestore space (or browser), and can be deleted from Settings.
- **Headers:** COOP/COEP, `X-Content-Type-Options`, `X-Frame-Options: DENY`, `Referrer-Policy` and `Permissions-Policy`.
- **Rendering:** model output is rendered by a tiny Markdown-to-React renderer. There is no `dangerouslySetInnerHTML`, so model output can't inject HTML.

## Cost model: what is real and what is estimated

| Metric | Nature |
|---|---|
| Actual API expenditure | **Real: always $0.** Inference runs locally in the browser. |
| Estimated equivalent hosted cost | **Estimate.** Real tokenizer counts × illustrative per-1M-token prices (editable in Settings; defaults are $0.15/$0.60 for the small tier and $3/$15 for the large tier). |
| Estimated cost avoided | **Estimate.** For each cache hit, the hosted cost of the original generation that was reused. |
| Latency (embedding, lookup, inference, total, time-to-first-token) | **Real**, measured with `performance.now()`. |
| Backend (WebGPU/WASM), model ID | **Real**: reported by the worker that ran the model. |

Hit rate = hits / total requests × 100, and estimated savings = estimated cost without cache − estimated cost with cache. All analytics come from stored request logs; nothing is pre-populated.

## Known limitations

- **First-run downloads are large.** 23 MB for embeddings, 118 MB–1.4 GB for generation models. They are cached by the browser afterwards, but clearing site data removes them.
- **Small models make mistakes.** SmolLM2 (135M–1.7B) is impressive for its size but can be wrong or repetitive. The point of the project is the infrastructure (caching, routing, observability), not frontier-quality answers.
- **WebGPU support varies.** Chrome/Edge on desktop are best. Firefox, Safari and many mobile browsers fall back to WASM; the 1.7B model is very slow on CPU.
- **Semantic thresholds are a trade-off.** MiniLM scores close paraphrases ~0.9+, but looser rewordings (e.g. *"Explain caching based on the meaning of a query"* vs *"What is semantic caching?"*) score ~0.74–0.83, which is a miss at 0.88. This is shown honestly; lower the threshold to see more hits, at the risk of false matches.
- **No conversation memory.** Each prompt is answered independently so answers stay cacheable.
- **Analytics window.** Dashboards aggregate the most recent 500 logs (History paginates through all of them). The cache index loads the 300 most recently used entries per session.
- **Firestore free quotas.** Spark gives 50k reads / 20k writes per day. Each request costs about 2 writes. If the quota is exceeded, the app pauses writes and keeps working in memory.
- **Rate limiting is client-side.** Firestore rules enforce shape and ownership but can't rate-limit without App Check or Cloud Functions, which this project avoids to stay on the free plan.
- **No hosted fallback.** Hugging Face hosted inference is intentionally not wired in, since it would require a server-side token. If a device can't run a model, the app says so and suggests a smaller one.

## Tech stack

Next.js 14 (App Router) · React 18 · TypeScript · Tailwind CSS · shadcn/ui-style Radix primitives · Framer Motion · Recharts · Lucide · Zustand · Transformers.js 3.8 / ONNX Runtime Web · Firebase 11 (Auth + Firestore) · Vitest
