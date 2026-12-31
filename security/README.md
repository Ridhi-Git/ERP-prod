# Security

Locks that cover the whole site. A check that belongs to one feature stays with that feature.

| What is locked | Where |
|---|---|
| `private-data/` opens only on this PC, not to others on the office network | `security/privateData.ts` |
| A shared copy or HTML page is not built if it holds a vendor's phone, email, address or tax number, or the database key | `hosting/scripts/sharedFolder.mjs` |
| `private-data/` and `.env.local` stay out of version control | `.gitignore` |

There is no sign-in yet: anyone who can open a copy sees everything on it.
