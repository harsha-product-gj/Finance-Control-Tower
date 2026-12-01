# Finance Control Tower web app

The team-facing app for SleepyHug's Finance Control Tower. Phase 1 shows the Flipkart reconciliation status and progress straight from the Supabase recon tables. Later phases add receivables, cash forecast, margin, P&L, compliance and data health (they show dimmed in the left rail until they ship).

Stack: Next.js 16 · Supabase (Postgres + Auth) · Vercel. UI follows the **Intellsys** design system (same shell as the SleepyHug CS app).

## Screens (Reconciliation)

| Screen | What it shows |
| --- | --- |
| Overview `/recon` | Order items, reconciled share, payouts received, unpaid/zero payout, open gap items; reconciliation and payout status bars; gaps G1–G9 with value and validated share |
| Payouts `/recon/payouts` | Every payout tag (P0–P6) and fulfilment tag (F00–F91) with items, order value and net settled |
| Gaps `/recon/gaps` | One card per gap; `/recon/gaps/G1` lists the items with search and paging |
| Order lookup `/recon/orders?q=` | Full trail of an OD order or order item: Flipkart status, Unicommerce line, ledger payouts with UTR, returns, gap checks |
| Run history `/recon/runs` | Every run with reconciled share, open gaps and the change since the previous run |

Every screen except Order lookup takes `?run=<id>` (default: the latest run with results) and `?from=YYYY-MM&to=YYYY-MM` to show orders from one month or a range of months (default: all months in the run). The month filter goes by Flipkart order date; gap items that are returns on orders older than the run's period count only under all months. The sidebar keeps the chosen run and months as you move between screens.

## Local setup

1. `cd web && npm install`
2. Copy `.env.example` to `.env.local` and fill in the values from Supabase → Project Settings → API Keys.
3. `npm run user:invite -- person@company.com "Full Name"` creates a sign-in with a temporary password and prints it; the app asks the person to set their own password at first sign-in (`/welcome`). Running it again for an existing account issues a new temporary password. `npm run user:create` still makes an account with a password you choose.
4. `npm run user:role -- person@company.com finance` sets a role: admin, leadership, finance, ops or ca (default ops). Roles decide which Downloads folders a person can open (`src/lib/downloads.ts`).
5. `npm run downloads:add -- manifest.json` publishes Excel workings to Downloads (private `workings` bucket in Supabase Storage; the manifest format is at the top of `scripts/add-downloads.mts`). Files are handed out only as one-minute signed links after a role check.
4. `npm run dev` and open http://localhost:3000

## Deploying on Vercel

1. Vercel → Add New → Project → import `harsha-product-gj/Finance-Control-Tower`.
2. **Root Directory: `web`** (framework is detected as Next.js).
3. Environment variables: `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY` (publishable key), `SUPABASE_SERVICE_ROLE_KEY` (secret key).
4. Deploy. Every push to `main` redeploys; every PR gets a preview link.

In Supabase → Authentication → Sign In / Providers, turn **off** "Allow new users to sign up" so only accounts made with `npm run user:create` can sign in.

## Notes

- All data reads are server-side with the service-role key. The recon tables have RLS on with no policies, so the browser key can read nothing.
- Run results never change, so each server instance caches them per run; gap task statuses are cached for 5 minutes.
- Phase 1 has no roles: every signed-in user sees everything. Roles (admin, finance, ops) and Google sign-in come next.
- Design tokens: `design/intellsys-tokens.json` → `npm run tokens` regenerates `src/app/tokens.css`.
