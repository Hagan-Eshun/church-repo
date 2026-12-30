# Living Word Sanctuary

The website pages are served through the shared Astro layout, including the home page, event gallery, announcements, Scripture reflections, join form, member portal, and member/admin dashboards. The existing page markup and PHP/MySQL API remain in place. Announcements, reflections, and joining are also available as their own routes at `/announcements/`, `/reflections/`, and `/join/`.

## Build the website

```sh
npm install
npm run dev
```

For local event data, run the PHP API separately with PHP and the local database configured:

```sh
php -S 127.0.0.1:8000 api.php
```

Astro proxies `/api` requests to that PHP server during development. Create a production build with:

```sh
npm run build
```

Upload the generated `dist/` directory alongside the PHP API and server configuration. The build includes the stylesheet and page scripts in `dist/`; the original page source files should remain beside the Astro project because the shared layout imports their content during the build.

## Set up the database

Import `schema.sql` into the website database using phpMyAdmin. It creates all tables required by the member portal, admin dashboard, Scripture reflections, announcements, event gallery, and audit log. The statements use `CREATE TABLE IF NOT EXISTS`, so importing the file does not drop or replace existing tables or data. It does not create an administrator account.

To enable admin sign-in, first register the intended account through the member portal, then run this query with that account’s email:

```sql
UPDATE users SET role = 'admin' WHERE email = 'your-admin-email@example.com';
```

The administrator username and password are configured separately in the server’s private `config.local.php`. Never add those credentials to this SQL file or commit them.

Administrators can add, edit, and remove dated events in **Admin Dashboard → Events & gallery** without changing website source files. Each event’s date determines whether it appears under Upcoming or Past events. Optional photos can be JPEG, PNG, GIF, or WebP images up to 3 MB. Add large videos with a YouTube or Vimeo link; the gallery embeds supported links instead of uploading video files to the church host.

If you already created the `events` table from an earlier version of this schema, add video link support once with:

```sql
ALTER TABLE events ADD COLUMN video_url VARCHAR(500) DEFAULT NULL;
```
