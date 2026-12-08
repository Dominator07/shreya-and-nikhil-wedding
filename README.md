# Shreya & Nikhil Wedding Site

Next.js 16, React, TypeScript, and Tailwind CSS. Each tab is a separate page, with Supabase powering guest RSVPs, live updates, and the Pledges board.

## Pages

- `/` — Our Story
- `/events/` — Events Schedule, countdown, guest updates, and resort map
- `/chat/` — Pledges and guest chat
- `/what-to-wear/` — Celebration-by-celebration attire guide
- `/nashik/` — Guest Guide, resort facilities, and local recommendations
- `/rsvp/` — Guest response form
- `/admin/` — Private organiser dashboard

## Local development

1. Copy `.env.example` to `.env.local` and set the Supabase project URL and publishable key.
2. Run `npm install`, then `npm run dev`.
3. Open `http://localhost:3000`.

The browser uses only Supabase's publishable key. Never put the Supabase service-role key in the website, GitHub Actions, or `.env` values prefixed with `NEXT_PUBLIC_`.

## GitHub Pages hosting

The site builds as a static export in `out/`. The included GitHub Actions workflow publishes the site at a free address such as `https://YOUR-USERNAME.github.io/YOUR-REPOSITORY/` after each push to `main` or `master`. The current workflow derives the project path from the GitHub repository name; when `shreyaandnikhil.com` is connected, the base path must be removed for the custom-domain build.

1. Upload all project files to your GitHub repository. Include `.github/workflows/deploy-github-pages.yml`; leave out `node_modules`, `.next`, `out`, `.env.local`, and service-role keys.
2. In the repository, open **Settings → Pages** and set **Build and deployment → Source** to **GitHub Actions**.
3. Open **Settings → Secrets and variables → Actions**. Add a repository variable named `NEXT_PUBLIC_SUPABASE_URL` with the Supabase Project URL, and a repository secret named `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` with the publishable/anon key.
4. The existing Supabase project already has its database schema and admin policies configured. Do not re-run migration SQL against it; migrations are retained here as the ordered schema history, and GitHub does not execute them. The public migration files contain schema and example amenity defaults only; private guest roster and accommodation data are maintained in Supabase.
5. In Supabase, open **Authentication → URL Configuration** and add the published site address plus `/admin/` to **Redirect URLs**, for example `https://YOUR-USERNAME.github.io/YOUR-REPOSITORY/admin/`.
6. Push or upload the files. Watch **Actions → Build and deploy wedding website**. When it succeeds, the public URL is shown under **Settings → Pages** and in the workflow deployment environment.

GitHub Pages cannot run Next.js server routes or API handlers. This site uses static pages and talks directly to Supabase. The GitHub repository must be public to use GitHub Pages on a free personal plan.

## Admin dashboard

Open the public URL followed by `admin/`. Enter `mgyanchandani@gmail.com`; Supabase emails a one-time sign-in link. The dashboard can review and export RSVP submissions, remove guest posts, and publish or remove live celebration updates. The email check in the page improves the sign-in experience; Supabase row-level security enforces access to the data.

The existing RSVP migration allows anonymous submissions but no public reads. Guest chat is readable and writable by visitors with the link, so guests should not post private information. Keep the RLS policies enabled. Guest names, phone numbers, room assignments, and other roster data belong in Supabase, never in this public repository.
