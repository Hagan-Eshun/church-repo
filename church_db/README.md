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

## Enable event management

Import or run `schema.sql` against the existing church database to create the `events` table. The schema uses `CREATE TABLE IF NOT EXISTS`, so existing data is preserved. Administrators can then add, edit, and remove dated events in **Admin Dashboard → Events & gallery** without changing website source files. Each event’s date automatically determines whether it appears under Upcoming or Past events. Optional photos can be JPEG, PNG, GIF, or WebP images up to 3 MB. Add large videos with a YouTube or Vimeo link; the gallery embeds supported links instead of uploading video files to the church host. Editing or deleting an event updates only its database record.

If you already created the `events` table from an earlier version of this schema, add video link support with `ALTER TABLE events ADD COLUMN video_url VARCHAR(500) DEFAULT NULL;`.
