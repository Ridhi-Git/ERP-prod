# ERP 2.0 — working rules
A new ERP view, built from scratch. The site is split into `frontend/`, `backend/`, `database/` and `hosting/`; only the Masters tab has working screens so far.

## Where files go (Ravi, 25 Dec)
Read `README.md` before adding a file. In short: screens in `frontend/modules/<module>/<tab>/`, reading and keeping data in `database/<module>/`, server code in `backend/`, phone-only pieces in `frontend/mobile/`, whole-site locks in `security/`, tests in the matching `tests/` folder. Build and publish scripts in `hosting/`. Never add screens to `frontend/start/`.

## The 95% rule
Make no change until you are 95% sure what to build. Until then, ask follow-up questions, one round at a time.

## Live is off-limits unless asked
Don't commit, push, deploy, `clasp push` or write live Firebase/Sheets data without Ravi's word for that specific change. Ask before reading live data.

## Coding conventions
- Match the code around you. Prefix new functions per screen (`shp*`, `pks*`, `fm*` …).
- `/* ==== NAME ==== */` banner comments are test anchors. Never rename or reflow them.
- Keep existing line endings (`.gitattributes` is `* -text`). Don't loosen `.gitignore`.
- Write comments and commit messages in plain business language: screens, SKUs, roles. No dev jargon.
- Prove changes locally with tests or the browser preview (`.claude/launch.json`).

## Clean code (Ravi's standard)
Code should look like someone who cares wrote it: each function turns out to be what its name led you to expect.
- **Simple first, in this order:** all tests pass → no duplication → the business idea is visible in the code → as few functions, files and switches as that allows.
- **One job per function.** Short, straight lines of control: early returns over deep nesting, no clever tricks. If a reader must trace it twice, rewrite it.
- **Names say what it is in business words** (`vpRecvOf`, not `calc2`). One way to do one thing: reuse the existing helper before writing a new one (search first).
- **Minimal dependencies.** No new library, CDN script or service without Ravi's OK; say why the code around it can't do the job.
- **Error handling follows one stated strategy per feature**, written in its header comment: what fails loudly to the user (saves, money, stock), what falls back quietly to today's behaviour (switches, meters, background checks, which never throw), and what goes to the console. Never swallow an error without saying why.
- **Performance by design, not tricks:** read less data, read it once, keep it live. No unexplained caches or micro-optimisations that make the code harder to read.
- **Tests with teeth:** every change gets unit tests, and a broken copy of the code must make the suite fail. A screen change also gets a browser check.
- **Comments say why, not what:** the business reason, the date, who asked. Code alone can't carry that.
- **Tidy only what you touch.** No style rewrites of untouched code mixed into a fix; a clean-up is its own change.
- **Before calling it done:** reread the diff and ask "is there anything obvious left to make it better?" If yes, do it.

### Clean Code checklist (from Robert C. Martin's *Clean Code*, adapted to this app; the rules above win where they differ)
- **Functions:** small; statements one level below the name, the high-level function first and its helpers just below it (reads top to bottom). At most 3 arguments, then pass one options object. No true/false argument that switches behaviour: write two functions with clear names. A function either changes something or answers a question, not both. No hidden side effects: if `getX` also saves or caches, the name says so.
- **Names:** one word per idea across the app (don't mix load/fetch/get for the same thing); short names only in tiny scopes; no type prefixes. Name every number that means something (`MTO_DAYS = 5`, not a bare 5).
- **Conditions:** give a hard condition a name (`if (vpIsLate(row))`, not three joined tests); say it positively; keep +1/-1 and edge rules in one place.
- **Order of steps:** if B must run after A, make it visible (B takes A's result). Nothing that depends on sign-in or other files runs while the page file is still loading (the 10 Nov start-up bug).
- **Errors:** an empty list or 0 beats null; don't pass null around; an error message names the screen, SKU or order so it can be traced.
- **Be precise:** don't assume the first match is the only match; money and pieces never drift through floating point (round once, at the edge); dates have one agreed time zone.
- **Delete, don't keep:** dead functions, commented-out code and stale comments go (git remembers), except anything on the do-not-touch list. No change logs or authors in comments; git holds those (the business reason and who asked stay, per the rule above).
- **Boundaries:** Firebase, Shopify, Apps Script and other outside services are reached only through our own helpers (`ptGet`/`ptPut`…), so a change there is fixed in one place.
- **Never override a safety** to ship: no skipping tests, Meera's gate or hooks; fix the cause.
- **Understand before patching:** don't pile up ifs and flags until a case passes; find out why it fails first.
- **Tests (F.I.R.S.T.):** fast, independent of each other, same result every run, pass/fail by themselves, written with the change. One idea per test; test the edges (0, empty, last day, Sunday, midnight); when a bug turns up, test its neighbours too. Test code is kept as clean as app code.
- **Boy Scout rule, within limits:** leave the function you changed a little cleaner than you found it; anything wider is its own change.

### More from the whole book (chapters 1–16 + Appendix A)
- **One reason to change:** describe a file or screen module in one sentence without "and"; if you can't, it holds two jobs. Variables used by only one group of functions mean that group wants its own file. No vague names (Manager, Helper, Data, Info); a name never promises the wrong shape (a "list" that is a Map).
- **Shape of a function:** at most two levels of indent (turn a block into a named call); comment-labelled sections inside a function mean split it; a blank line between separate thoughts; declare a variable just before first use, shared module state at the top. New files aim for a few hundred lines; a growing file is split by job (old big files are not split just for size).
- **Records stay plain data;** business rules are functions that take the record. Screens ask for business values (`piecesLeft(row)`) instead of reaching into raw fields or long chains (`a.b.c.d`), so one function knows each data shape. Fields that travel together become one object.
- **Don't change a row you were handed:** return a new one. JavaScript shares objects, so a helper can silently change a row another screen is showing.
- **Special cases:** where the business has an agreed default (a SKU with no cost yet), return that default object once, rather than checking for it everywhere. Never invent a business figure.
- **Errors:** decide the failure path first, then write the normal path; keep each try/catch in its own small function. A quiet fallback still leaves a console line saying why.
- **Outside services and start-up:** sign-in, the database connection and the switch reads happen in one place; screens receive what they need. Pass an outside service into a function so tests can use a fake. Small tests that call Shopify, Apps Script or Firebase the way we use them stay as the alarm when the service changes.
- **A new channel, printer type or screen kind** is added as one new entry (a table of per-kind functions), not as edits to the same switch in many places.
- **Several PCs and tabs write the same data:** the check and the write are one step (`ptCas`, one update), never read-decide-write in separate calls; counts use the database's own increment; each record has few writers, each station owns its part; background work knows how it stops (sign-out, tab closed, save still pending).
- **Find the cause, not a repair loop:** when a total drifts, find the bad write; a timer that resets it is only a safety net. A failure that happens now and then is real until proven otherwise; never rerun until it goes green.
- **Time and order are test inputs:** fake clocks and time zones, change the order saves finish in, run timer logic as a plain function without the timer.
- **Changing messy or live code:** first pin what it does today with tests (odd cases too); then tiny steps with tests green after each; to replace a structure, build the new one beside the old, move users across one by one behind a switch, then delete the old.
- **Tests read like the business:** set up, act, check, with helpers in business words (`makeOrder`, `receiveFromPrinter`).
- **Where the book differs from us, we keep ours:** banner comments (tests need them), screen prefixes (one shared scope has no other way to group), quiet fallbacks for switches and meters (by design, but logged), and "as few files and functions as the clean design allows".

## General rules for any build
- **Security:** no passwords, keys or tokens in code, the repo or logs. Treat everything from users, Excel/CSV imports, links and outside services as untrusted: check it, and never put it into the page as HTML (use text). The Firebase rules are the real lock; hiding a button is not security. Each role gets only what it needs.
- **Protect the data:** before any bulk change, back up and do a dry run that shows counts; a delete or overwrite asks first and leaves a history line. Stored data changes in safe steps: add new fields as optional, keep old readers working, never rename or delete a stored field in one go.
- **Safe to repeat:** a save, import or retry that runs twice (double click, slow network) gives the same result: the button is disabled while saving, records have stable ids.
- **Time and numbers:** store moments as world time (UTC); work out business dates in India time; store dates as YYYY-MM-DD. Pieces and rupees are whole numbers (paise if needed).
- **Network calls:** every call has a time limit, a limited number of retries with growing waits, and a clear message; the user always sees whether a save worked.
- **Speed by design:** measure before speeding anything up (the data meter); load only what the screen needs, once; long lists show in pages; typing-triggered work waits until typing stops.
- **Risky changes behind a switch:** default off, test link → Ravi's PC → everybody, the way back known before going live; the switch is removed once the change is settled.
- **Usable screens:** every box has a label, buttons say what they do, error messages say what to do next, and it works on the phone if staff use it there.
- **Privacy:** collect only what the job needs; no customer names, phones or addresses in logs, tests or screenshots; test data is made up.
- **Settings in one place:** web addresses, ids, limits and switch names are named once, not repeated across files.
- **Version control:** one change per commit, its message says why in business words; generated files only come from the build.
- **Done means:** tests pass, someone else (or the reviewer agent) has read it, the tracker or memory note is updated, and the undo is written down.

## Saving tokens
- Searches across many files, and research: send one helper agent (Haiku) and keep only its summary.
- Read the part of a file you need, not the whole file. Cut long command output to the last 40 lines.
- Agent teams only for big jobs with separate parts; 3 teammates at most, each owning its own files.

## Lessons learned
When Ravi has to correct or re-explain something, add one bullet here: under 15 words, no explanation. Keep this list under 20 bullets.
- Ravi is learning: explain how and let him type, unless he says "do it".
- After writing files, list the folder to confirm names before reporting done.
- A shared document is not the ask: confirm the business outcome Ravi wants first.
- Report mails: counts only, in the Printer Delay Notice style; details in PDFs.
