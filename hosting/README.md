# Hosting

The site will run on a DigitalOcean Droplet. **It is not set up there yet.**

| File | What it is |
|---|---|
| `nginx.conf` | How the Droplet's web server hands out the built site |
| `scripts/` | Copy the drawings and Bulk edit sheet in; build the shared copy and the HTML page |

## Before it goes on a server

`npm run build` writes the site to `dist/`. A site built with `.env.local` reads the live lists, so
anyone who knows its address could read them. Put a sign-in in front of it first.
