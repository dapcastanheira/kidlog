# Database

Migrations in `supabase/migrations`:

| File | Contents |
| --- | --- |
| `…0100_foundation.sql` | profiles, families, family_members, invitations, role helpers, base RLS |
| `…0200_domain.sql` | children, calendar, events, exceptions, reminders, tasks, health, dashboard, shopping, photos, documents, audit log, realtime publication |
| `…0300_rpc.sql` | create_family, invitations, pairing, dashboard PIN, task/shopping ticks for the tablet, save_medical_appointment, save_vaccination, delete_family |
| `…0400_storage.sql` | private buckets keyed by `family_id/` path prefix |
| `…0800_dashboard_add_more.sql` | lets the tablet create tasks, appointments, vaccinations and shopping items (create only, it cannot read medical details) |
| `…0900_dashboard_edit_events.sql` | lets the tablet edit and delete events; health entries can only be moved or deleted, never read |

Conventions:

- Every family table has `family_id`, `created_at`, `updated_at`, `created_by`, `updated_by`; triggers stamp these.
- A `check_same_family` trigger stops rows from linking across families.
- Changes to sensitive tables are written to `audit_log`.
- Invitation tokens are stored as sha256 hashes; dashboard PINs as bcrypt hashes with a 5-attempt lockout.
- RPC execute rights are revoked from `public` and `anon`.

Tests: `supabase/tests/database/*.test.sql` (pgTAP, run with `pnpm db:test`).
