# NeuroSync

Stroke rehabilitation and recovery tracking platform rebuilt as a React, TypeScript, Vite, and Tailwind CSS web application.

## Core Capabilities

- **Patient Recovery Dashboard**: Composite Recovery Index (`0–100`) using proportional domain scoring across Motor (FMA-UE), Balance & Mobility (Berg + daily mobility), Daily Living (Barthel Index), and Cognitive/Focus, with partial-data weight re-normalization, 7-day rehab consistency, and Range of Motion progress charts.
- **Guided Motion & Photo ROM Tracking**: Live webcam preview and interactive kinematic pose rig implementing moving-average angle smoothing, `RepCounter` state machine (`DOWN -> UP -> HOLD -> RETURN`), torso-lean compensation detection (`> 25°`), smoothness scoring, Web Speech voice cues, and a local 3-point Photo ROM caliper.
- **Daily Wellness Check-Ins & History**: Track sleep hours, medication adherence, mobility, pain, fatigue, spasticity, mood/focus, and assistance level with automatic safety alert generation for pain/spasticity `>= 8` or score drops.
- **Standardized Clinical Assessments**: Full Barthel Index (10 items, MCID 10), Berg Balance Scale (14 items, MCID 5), and Fugl-Meyer Upper Extremity (33 items, MCID 5) step-by-step wizards with local draft saving and baseline comparison.
- **Doctor Reports & Clinical Exports**: Store physician summaries, verify vitals (BP, blood sugar, cholesterol, NIHSS), chart blood pressure trends, export JSON health records, and print formatted clinical summaries.
- **Therapist & Caregiver Portals**: 6-character invite code linking (`NS4829` in demo data), shared recovery monitoring, alert acknowledgment, clinical notes, and therapist exercise prescriptions.

## Development

Create a root-level `.env.local` with the Supabase project URL and public anon key:

```env
VITE_SUPABASE_URL=https://gottbdzlmxtuiywieuiv.supabase.co
VITE_SUPABASE_ANON_KEY=your-public-anon-key
```

Never put a Supabase `service_role` key in a browser environment. The browser app uses the anon key and the signed-in user's session; table access is enforced by Supabase grants and row-level security.

```bash
npm ci
npm run dev
```

Runs the development server on `http://localhost:3000`.

## Live website and backend setup

The GitHub Pages workflow builds the full application in `src/`, including the patient and care-team portals, clinical assessments, check-ins, rehab plans, live camera posture/ROM tracking, and gallery-photo ROM analysis. Camera video and selected photos are processed on-device; only measured rehabilitation data is saved to Supabase.

Before using email confirmation or password recovery on Pages, configure Supabase **Authentication → URL Configuration**:

- Site URL: `https://lakshmikanth313.github.io/NEUROSYNC02/`
- Additional redirect URL: `https://lakshmikanth313.github.io/NEUROSYNC02/**`
- For local testing, also allow `http://localhost:3000/**`

Run `supabase/care_privacy_migration.sql` in the Supabase SQL Editor after the app's base schema and recovery-engine migrations. The migration is repeatable and adds the realtime publication entries used by alerts, care-team links, consent, patient profiles, recovery data, reports, and rehab records. The migration cannot be applied from the browser app's anon key; use the Supabase SQL Editor as a project administrator.

If a signed-in user sees a database access error, run `supabase/diagnose_app_access.sql` in the Supabase SQL Editor as a project administrator. It reports table grants, RLS policy definitions, and RPC execution privileges without reading patient records or changing the database. Do not fix permission errors by granting access to `anon` or disabling row-level security.

The web client can verify public configuration and schema reachability, but authenticated row access, RLS behavior, email delivery, storage policies, and realtime delivery must be validated with a real signed-in account in the Supabase project.
