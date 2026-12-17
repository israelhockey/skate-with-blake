# Skate With Blake

Landing page, booking flow and coach board for **Skate With Blake**, private and small-group hockey lessons with Coach Chris Blake at Children's Health StarCenter Multisport Northlake (Northlake, TX).

- **Site:** https://skatewithblake.com/
- **Coach board:** https://skatewithblake.com/coach.html

## Files

| File | What it is |
| --- | --- |
| `index.html` | Public site and booking flow |
| `coach.html` | Coach board: group requests by level into ice times, confirm, send messages |
| `data.js` | Shared data both pages use: lesson types, levels, skills, ice schedule, submit hook |
| `images/` | Photos and the youth cartoon |

## Lessons and pricing

| Type | Players | Price |
| --- | --- | --- |
| Private | 1 | $150 |
| Semi-Private | 2 | $100 per player |
| Small Group | 3 to 4 | $80 per player |

60-minute sessions, ice included, StarCenter Northlake only. Prices live in `LESSON_TYPES` in `data.js`.

## Page order

Hero (Vipers photo), Lesson Options, Adult & Youth Lessons (Selects photo), What We Work On, Book a Lesson, Meet the Coach (quarter-zip photo, plus the HC Tel Aviv photo for playing experience), FAQ. Every photo is shown in full, with no cropping.

## Booking flow (4 steps)

1. **Lesson:** adult or youth, then the lesson type, with the price shown as soon as it's picked. Semi-Private and Small Group ask whether you're bringing friends (names) or want to be matched.
2. **Player:** name, age (youth), playing level, position, shooting hand.
3. **Skills and availability:** up to 3 skills, and every time that works.
4. **Contact:** a parent's name for youth, email, phone, notes, and a review before sending.

## Coach board

Three tabs, with a summary across the top (waiting, draft groups, confirmed, waiting on payment, and the next lesson).

- **Requests:** waiting players sorted by adult/youth and level, plus every ice time.
  - **Auto-group by level** fills ice times in this order: private lessons, then friend groups, then same-level "match me" players (max 4 per group), then lone players into a group one level away. It skips times that clash with Chris's calendar.
  - Manual moves are blocked from mixing adults with youth and from sharing a private lesson's time.
  - **Confirm lesson** writes a message for each family, with Copy, Text and Email buttons.
- **Calendar:** a rolling 7-day view (an agenda list on phones) with confirmed lessons, draft groups, open ice times and Google Calendar events. Clashes are flagged.
  - **Connect Google Calendar** shows his events and adds confirmed lessons to his calendar automatically, updating or removing them when a lesson changes.
  - Without connecting, he can download all confirmed lessons as an `.ics` file, or add lessons one at a time.
- **Lessons:** confirmed lessons with contacts, a paid checkbox for each player, messages and "Add to Google Calendar".

### Google Calendar setup (one time)

1. Go to https://console.cloud.google.com, create a project (e.g. "Skate With Blake") and enable the **Google Calendar API**.
2. **OAuth consent screen:** choose External, add the app name and support email, add the scope `.../auth/calendar.events`, and add Chris's Google account as a test user.
3. **Credentials > Create credentials > OAuth client ID > Web application.** Under Authorized JavaScript origins, add `https://skatewithblake.com`.
4. Paste the client ID into `CONFIG.googleClientId` in `data.js` and push.

No client secret is needed. The sign-in runs in the browser with Google's own popup, and the token stays in memory. While the app is in "testing" mode, only the listed test users can connect, which is fine for Chris. Making it public later requires Google's app verification.

Chris can change prices anytime on the coach page (**Prices** tab). They're saved in Supabase (`site_prices`), and the website loads them on every visit. The numbers in `data.js` are only the fallback.

## Coach board: managing players

- **Add player:** for someone who called or texted. It saves through `coach_add_request()`, with no email.
- **Remove:** on every request card. It deletes the request.
- **Group:** tap Add on several players for the same time. The lesson type follows the head count (1 Private, 2 Semi-Private, 3 to 4 Small Group), and so does the price. Overrides are saved in `board.fmt`. A player's lesson type can also be changed under Details.
- **Change time:** on any lesson, draft or confirmed. A confirmed lesson that's moved opens new-time texts for everyone.
- **Payments:** Venmo, Zelle and cash are set in Prices and payment (`board.pay`). Each player's charge can be edited on the Lessons tab (`board.amt`). Confirmation and reminder texts link to `pay.html`, which has the amount, a Venmo button with the amount filled in, and Zelle with a copy button.

## Updating the site

When `data.js` or `players.js` changes, bump the `?v=` tag on their `<script>` lines in the HTML files. GitHub Pages caches files for about 10 minutes, and a new page with an old `data.js` breaks.

## Player profiles

- **Profiles:** a **Players** tab on the coach board. Every booking gets a profile automatically (same name + phone = same player, `link_requests_to_profiles()`). Chris can also add players by hand.
- **What a profile holds:** notes, videos, goals and 1–5 skill ratings. Each note and video can be shown on or hidden from the player's page.
- **Videos:** short clips are shrunk on Chris's phone to 720p (canvas + MediaRecorder, H.264 where supported) and then uploaded to the public `player-videos` bucket under random paths. Uploads and deletes need a one-time ticket from `coach_upload_ticket()` / `coach_delete_entry()`, which the storage policies check. Free plan: 1 GB total, 50 MB per file.
- **Player page:** `player.html#t=<token>` is each player's private page (`player_page()`), with shared notes and videos only. **Send progress** texts that link.

## Ice times (Northlake Pro Time)

The booking form and coach board use Northlake's real Hockey Pro Time sessions. Every hour, a Supabase cron job (`pg_cron` + `pg_net`) reads the rink's Finnly registration page (activity 31928) and saves the session list in `pro_time`. The site reads it with `get_pro_time()`. Sessions with 0 spots left (6 coaches already booked) show as Full. If Northlake's page ever changes or can't be reached, the last good list stays up and `pro_time.last_error` says why.

## New-booking emails

When a booking is saved, the database (`send_booking_email`, via `pg_net`) emails Chris at the address in `coach_secret.notify_email` through FormSubmit (formsubmit.co). The email starts with an **Open this request** link (his private link plus `&r=<request id>`), which opens that request on the coach board with Text, Call and one-tap Confirm. The address and the coach key live only in the locked `coach_secret` table, never in the site code. If an email ever fails, the booking is still saved and shows on the coach board.

## Backend (Supabase)

Project **Skate With Blake US** (us-east-1), in its own Supabase account. The setup is in `supabase/schema.sql`.

- **Booking form:** calls `submit_lesson_request()`. That's the only thing the public can do. It adds a booking and can't read anything.
- **Coach page:** no sign-in. Chris opens his **private coach link**, which carries a secret key. The page keeps the key on his device and loads and saves through `coach_load()`, `coach_save_board()` and `coach_delete_request()`. The database only stores a SHA-256 hash of the key. Without the key, the coach page shows nothing.
- **Tables** (`lesson_requests`, `board_state`, `coach_keys`) have RLS on and no grants to `anon`/`authenticated`.
- **New link:** to issue a new link (e.g. if it leaks), run this in the SQL editor:
  ```sql
  delete from public.coach_keys;
  with t as (select encode(extensions.gen_random_bytes(24), 'hex') as k),
   ins as (insert into public.coach_keys (key_hash) select encode(extensions.digest(k, 'sha256'), 'hex') from t)
  select k from t;
  ```
  The new link is `https://skatewithblake.com/coach.html#k=<key>`. Also save the new key for the booking emails: `update public.coach_secret set coach_key = '<key>';`
- **Never commit the key.** The publishable key in `data.js` is meant to be public.

## Status

- The Zelle and Venmo handles (`CONFIG.zelle`, `CONFIG.venmo`) and the cancellation policy still need Chris's input.
