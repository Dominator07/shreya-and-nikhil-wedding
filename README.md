# Shreya & Nikhil Wedding

A Next.js static-export wedding website backed by Supabase.

## Local development

Use Node.js 22. Copy `.env.example` to `.env.local` and fill in the public Supabase URL and publishable key.

```sh
npm ci
npm run dev
```

Open http://localhost:3000. The organiser portal is at `/admin/` and the hotel portal at `/hotel/`. Local changes to data use the Supabase project configured in `.env.local`.

## Checks

```sh
npm test
npx tsc --noEmit
npm run build -- --webpack
```

## Deployment

GitHub Actions builds the static site and deploys `out/` to GitHub Pages on pushes to `main`. The custom domain is set in `public/CNAME`. Configure the repository Actions variable `NEXT_PUBLIC_SUPABASE_URL` and secret `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`. Set Pages’ source to GitHub Actions.

SQL files in `supabase/migrations/` are ordered schema history. Apply only migrations not yet installed in the target database, in order. GitHub Pages does not run migrations. Never commit `.env.local`, secret keys, guest lists or identity documents.

## Portals

The organiser uses the Master List to import or edit guest allocations and the Updates page to publish notices. Hotel staff use Master List for room assignments and check-in, and ID Search to review documents. See [portal workflow](docs/portal-roster-workflow.md) and [ID handling](docs/hotel-id-uploads.md).
