# Supabase authentication setup

1. For a new project, run `schema.sql` in the Supabase SQL Editor. For an existing project with login errors about a missing profile, run `profile_recovery_patch.sql`; it restores the Auth-user trigger and backfills missing profile and consent rows without overwriting existing records.
2. If patient entries are blocked by database policies, run `consent_analysis_patch.sql` after `schema.sql`. Health Data Processing consent controls saving entries; optional AI-analysis consent controls Recovery Engine calculations and should not prevent saving.
3. Run `recovery_engine.sql` after `schema.sql` to install the triggers and functions that recalculate Recovery Index values. A user's AI / rule-based analysis consent must be enabled for those calculations.
4. In **Authentication → URL Configuration**, allow `neurosync://email-confirmed` as a redirect URL so confirmation links can return to the app.
5. Configure and verify a custom sender in **Authentication → SMTP Settings**. Supabase's built-in email sender has strict rate limits and is not intended for production delivery. Repeated signup attempts will not clear a rate limit; wait for it to reset and use a custom SMTP provider for reliable delivery.

Email delivery limits are enforced by the Supabase project and cannot be bypassed in the Android app. The app now sends the confirmation redirect as the Auth API's `redirect_to` query parameter and reports rate-limit errors without implying that an email was sent.
