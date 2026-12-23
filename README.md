# City of Light

The static website is served from the repository root. Vercel runs the API in `api/[...path].js`, and Supabase stores prayer requests and newsletter subscribers. `server.js` remains available for local/demo use and stores its data in local JSON files; those files are not used by the Vercel API.

## Supabase setup

Create these tables in the Supabase SQL Editor:

```sql
create table public.prayer_requests (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  email text not null,
  topic text not null default '',
  message text not null default '',
  created_at timestamptz not null default now(),
  is_read boolean not null default false
);

create table public.subscribers (
  id uuid primary key default gen_random_uuid(),
  email text not null,
  created_at timestamptz not null default now(),
  is_read boolean not null default false
);

create unique index subscribers_email_lower_unique
  on public.subscribers (lower(email));

alter table public.prayer_requests enable row level security;
alter table public.subscribers enable row level security;
```

The server-side Supabase key bypasses row-level security. Never expose it in browser code.

## Deploy to Vercel

Import the GitHub repository into Vercel, then add these project environment variables:

- `SUPABASE_URL`: the Supabase project URL.
- `SUPABASE_SECRET_KEY`: a Supabase server-side secret/service-role key.
- `ADMIN_PASSWORD`: a strong password for the admin dashboard.
- `ADMIN_SESSION_SECRET`: a separate long random secret used to sign the admin session cookie.

Optional email notifications use `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, and `ADMIN_EMAIL`. Add variables for the desired Vercel environments, then redeploy.

The API keeps the existing `/api/prayer`, `/api/subscribe`, and `/api/admin/*` paths used by the frontend. Existing records in `data/*.json` are local-only and are not uploaded or imported automatically.

For local use, `npm start` runs the legacy Express server. Use `vercel dev` to test the Vercel functions against local Vercel environment variables.
