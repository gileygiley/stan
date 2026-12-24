# Stan results server (Cloudflare Worker + KV)

Stores the Fun tab results people choose to save. Free tier is plenty. There are no secrets in these files.

One-time setup (about 5 minutes):

1. Create a free account at cloudflare.com and install Wrangler: `npm i -g wrangler`, then `wrangler login`.
2. In this folder: `wrangler kv namespace create RESULTS`. Copy the `id` it prints into `wrangler.toml`.
3. `wrangler deploy`. It prints your URL, like `https://stan-results.YOURNAME.workers.dev`.
4. Put that URL (no trailing slash) in `server-config.js` in the app, then commit.

Email about each new nickname and each deleted account (optional):

1. Sign up at resend.com with the address the emails should go to. Without a domain of your own, Resend only delivers to the address you signed up with.
2. In Resend: API Keys > Create API key, permission "Sending access". Copy the key (it is shown once).
3. Cloudflare dashboard > Workers > stan-results > Settings > Variables and Secrets > Add, type Secret, twice: `RESEND_KEY` = the key, `MAIL_TO` = the address you signed up to Resend with. Deploy.
4. Deploy the current `stan-results.js` if it isn't live yet.

Without both secrets no email is sent and nothing else changes. Never put either value in this repo. The emails hold the nickname (for a deletion, also any earlier nicknames from that phone) and the time, nothing else; a request to be let in also has the ski region and any nickname refused before from the same phone. A failed email never affects the nickname or the deletion; the reason is in the Worker's logs. To check the set-up, press "Send a test email" in the app's Admin tab: it shows Resend's own answer, without the key or address.

Email when the app's data stops updating (optional, needs the two email secrets above):

1. Deploy the current `stan-results.js`.
2. Cloudflare dashboard > Workers & Pages > stan-results > Settings > Triggers (or "Trigger Events") > add a Cron Trigger with the schedule `40 * * * *` (every hour at 40 minutes past). It can take up to 15 minutes to start.
3. Within about an hour and a quarter a one-time "Stan's data watch is on" email arrives. If it doesn't, look at Settings > Trigger Events > View events.

The check reads the dates inside the data files on the live site. It sends one email when something goes out of date and one when it is back, and keeps what it has sent under the KV key `watch`. Delete that key to get the "is on" email again. Limits are in `SOURCES` in `stan-results.js`.

Notes:
- Only https://gileygiley.github.io may call it (`ALLOW_ORIGIN`). Add other origins comma separated.
- `POST /reserve` holds a nickname as soon as it is chosen in the app (no results row until something is saved). A server without it answers 404 and the app falls back to looking the name up in `/results`.
- After changing `stan-results.js`, deploy it again (`wrangler deploy`, with your real KV id in `wrangler.toml`, or paste the file into the Worker's "Edit code" page in the Cloudflare dashboard and press Deploy).
- A nickname belongs to the first phone that reserves or saves it (a random code, stored hashed here). Another phone can move it over only with its 4-digit PIN (`POST /claim`). The PIN is stored salted and hashed, but four digits are few, so treat the KV data as private.
- Wrong PINs: 5 in a row lock moving that nickname for the internet connection they came from (15 minutes, then an hour, then a day for every 5), so a stranger can't lock out the owner. 20 together, from any connections, lock it for everybody for a day; saving a PIN on the phone that has the nickname ends that at once. Kept under `g:<nickname>` and `g:<nickname>:<scrambled connection>`, forgotten after 7 quiet days or a right PIN.
- Limits (`MAX`, v245): requests for each connection, 60 new nicknames or requests for one a day and 40 emails about people a day (Resend's free plan allows 100, and the data watch needs some). The app gets 429 `busy`, keeps everything and tries again later. The day's count is under `day`.
- The nickname Stan has a password (10 to 64 characters) instead of a PIN, saved with `POST /pin`. A Stan from before v245 keeps working on its phone but can't be moved until a password is chosen. New nicknames that only look like Stan are refused (`looksLikeStan`).
- A nickname without a PIN of its own can't be moved to another phone at all (v245). The app asks for a PIN whenever such a phone opens Stan. `/claim` answers 409 `taken` with `pin: false`.
- Forgotten PIN: the phone that owns the nickname can set a new one (⚙️ button > Profile > Nickname PIN). If that phone is gone: Cloudflare dashboard > KV > RESULTS > key `u:<nickname lowercase>`, edit the value and delete the `"th":"...",`, `"ph":"...",` and `"ps":"...",` parts (keep the rest valid: no comma left before the closing bracket). The nickname is then free and its results are kept: the first phone to choose it gets it, without vetting, so do it when the owner is ready to type it in at once.
- Private backups (`POST /backup`, `POST /restore`) are kept under `b:<nickname lowercase>`: which pistes and challenges (keys starting `@`) are ticked in each region and when, and the app's settings. Never part of `/results`. Kept only for nicknames with their own PIN, and given only to the phone that owns the nickname. A nickname freed by hand is cut off from its old backup, so freeing a nickname whose phone and PIN are both lost keeps the results but not the backup.
- Game scores: `x:<game>:<nickname lowercase>` holds one person's best score and one extra number for each of the last 40 days (the slalom, which came first: `s:<nickname lowercase>`). `GET /scores?game=<id>` lists everybody's, `POST /scores` adds the caller's and keeps only better ones; `/slalom` does the same for the slalom. The limits for each game are in `GAMES` in `stan-results.js`; a game that isn't listed works too, within wide limits, so a new game needs no deploy. It refuses future days, days over two weeks old and impossible scores. The phone keeps the score, so a determined person could still send a false one that looks possible: delete the key to remove their scores. Each saved improvement is one KV write (the free plan allows 1,000 a day).
- Vetting new users: the switch in the Admin tab (`POST /admin` with `vet: true|false`, kept under `vet`). While it is on, a new phone's nickname is kept as a request under `w:<nickname lowercase>` for 180 days and emailed to `MAIL_TO` with the ski region and time, until it is answered in the Admin tab (`decide: {nick, st: "yes"|"no"}`). It can take a minute to work everywhere.
- Trip plan without the password: the switch "Plan needs password" in the Admin tab (`POST /admin` with `plan: {salt, iter, key}` for off, `plan: false` for on, kept under `plan`). While it is off, `POST /plan` gives that key to any phone that owns a nickname here, so anyone who can get a nickname can read the plan. Switch on "Vet new users" to decide who can. Switching it on wipes the key here, but whoever opened the plan may have kept it. It can take a minute to work everywhere.
- Points are reported by the phone, so they run on trust.
- Changing nickname (v193): `POST /reserve` with `was: [earlier nicknames]` moves the results, game scores, PIN and private backup of every nickname on that list that the same phone owns, then deletes the old records. `MAIL_TO` gets a "nickname changed" email instead of "new nickname", and it never needs vetting. The nickname Stan is emptied but kept for the phone, or anyone could take the Admin tab. `find: true` lists other nicknames the phone still owns. For three minutes after a move the server answers 503 `settling` when it can only read an older copy.
- `POST /pic` (v200) keeps a nickname's profile picture: a short code of letters and digits that the app turns into a drawing, or an empty text for none. Anything else is refused. It is public, next to the results and game scores.
- `DELETE /me` (Delete my account in the app, v204) makes the phone's nickname, and any other nickname the same phone still owns, inactive for 30 days. Nothing of it is shown, nobody else can take it, and it can't open the plan or the Admin tab. Each record gets `off` and `until`, and each KV key an expiry date, so Cloudflare erases everything by itself: no Cron Trigger is needed. `MAIL_TO` gets one email with the date. The same phone brings it back with `POST /reserve` and `back: true`, another phone with `POST /claim` and the PIN. A deleted nickname without its own PIN can't be claimed from another phone. Accounts deleted before v204 were erased at once.
- To erase a deleted account before its 30 days are over, delete its keys by hand as below. Don't edit the value of an inactive `u:` key in the dashboard: saving it there can remove its expiry date (the server still treats it as gone after `until`, but the data stays in KV).
- To delete someone's entry by hand (sends no email): Cloudflare dashboard > Workers > KV > RESULTS > delete the keys `u:<nickname lowercase>` and `b:<nickname lowercase>`, `s:<nickname lowercase>`, and any `x:...:<nickname lowercase>` and `m:...:<nickname lowercase>`.
- `POST /admin` (the Admin tab) lists every registered nickname and whether it has saved results. It answers only the phone that owns the nickname Stan, and only when Stan has its own PIN. Whoever holds that nickname sees the list, so keep its password private. If you ever free `u:stan` by hand, claim it again at once.
