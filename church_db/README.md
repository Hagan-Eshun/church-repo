# Living Word Sanctuary

The public home page and event gallery are built with Astro. The existing PHP/MySQL member portal, admin dashboard, Scripture page, and API remain in place.

## Build the public site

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

Upload the generated `dist/` directory alongside the existing PHP and portal files. The included `.htaccess` serves the Astro home page and gallery from `dist/` (`/gallery/` and `/gallery.html`) while leaving the API and existing portal routes available. The existing homepage also links directly to the gallery.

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
