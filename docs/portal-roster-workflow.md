# Guest master and portals

The master list is the source of guest names, WhatsApp numbers, guest side and accommodation. Import a CSV or XLSX in Admin → Master List. Guest side accepts Bride, Groom or Artist. Edit individual entries there or in the hotel portal, and download the current list before making bulk edits. Keep record IDs in downloaded files when reimporting.

The Guest Guide reads allocations from the master subject to the organiser’s visibility settings. Hotel staff can edit allocations, review ID status and check guests in. Checked-in groups move below pending groups. The ID Search page is separate from the room table.

## Portal sign-in

The organiser signs in with the configured admin email and password. Hotel staff use the hotel username and password. Supabase Auth verifies credentials and database policies control access.

To provision or reset accounts locally, set the server-only `SUPABASE_SECRET_KEY` in the ignored `.env.local` alongside the project URL and run

```sh
node --env-file=.env.local scripts/provision-portal-accounts.mjs admin
node --env-file=.env.local scripts/provision-portal-accounts.mjs hotel
```

The script asks for confirmation and passwords. Never commit the secret key. Use unique passwords and rotate hotel access after the event.
