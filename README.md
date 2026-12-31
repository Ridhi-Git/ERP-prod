# ERP 2.0: where everything lives

Every module has its own folder, and every tab inside a module has its own folder (Ravi, 25 Dec).

| Folder | What is in it |
|---|---|
| `frontend/frame` | Top bar, tabs, account menu, the list of pages |
| `frontend/modules/<module>/<tab>` | The screens, one folder per tab. `#masters/sku` lives in `modules/masters/sku` |
| `frontend/modules/masters/shared` | What all the Masters tabs use: the table, the card, Excel, changes |
| `frontend/shared` | What several modules use |
| `backend` | Server code. Empty: the site has no server yet |
| `frontend/start` | Only the start files, the styles and the Ridhi theme |
| `frontend/public` | Drawings, icon and the built Bulk edit sheet |
| `frontend/mobile` | Phone-only pieces |
| `hosting` | Putting the site on a server, and the scripts that build the local copy, the links' copy and the HTML page |
| `database` | Reading the ERP's lists, and keeping them in this browser. Inside the ERP, reading and saving goes through `database/erpHost.ts`; `/erp-demo.html` tries it against a pretend ERP |
| `security` | Locks that cover the whole site |
| `tests` | The automatic checks, in the same folders as the code |
| `private-data` | Real vendor and printer details. Never share. A shared copy takes only vendor names, types and states (Ravi, 28 Dec) |
| `dist-shared`, `html-page` | Made by the scripts; never edited by hand |

## Where new work goes

1. A new tab: `frontend/modules/<module>/<tab>/`, named as in the web address.
2. A tool inside a tab gets its own sub-folder once it has two files.
3. A file lives with the tab whose business it describes, even if a shared screen uses it. `shared/` is for what belongs to no single tab.
4. Anything that reads or stores data goes in `database/<module>/`. Screens never call the database directly.
5. Phone-only pieces go in `frontend/mobile/`. Small phone adjustments stay beside their screen; no second set of screens.
6. Secret keys and server code go in `backend/` only. Everything in `frontend` and `database` reaches the visitor's browser.
7. A test goes in the `tests` folder that matches the code it checks.
8. Folder names are lowercase with dashes. Imports use relative paths.

## Running it

- `npm run erp-build`: the pages the current ERP shows (`frontend/start/erp.tsx`, `erp2.html` to `dist-erp/`), copied into the ERP's `public/erp2/`. It reads no `.env` file.
- `npm test`: the checks. `npx tsc -b`: the type check. `npm run dev`: the site on this PC (reads the live lists).
- `npm run shared-copy` and `npm run html-page` read the live lists: ask Ravi first.
