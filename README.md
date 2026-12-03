# Skate With Blake

Landing page, booking flow and coach board for **Skate With Blake**, private and small-group hockey lessons with Coach Chris Blake at Children's Health StarCenter Multisport Northlake (Northlake, TX).

- **Site:** https://israelhockey.github.io/skate-with-blake/
- **Coach board:** https://israelhockey.github.io/skate-with-blake/coach.html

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
| Private | 1 | $140 |
| Semi-Private | 2 | $90 per player |
| Small Group | 3 to 4 | $75 per player |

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
3. **Credentials > Create credentials > OAuth client ID > Web application.** Under Authorized JavaScript origins, add `https://israelhockey.github.io` (plus the custom domain later).
4. Paste the client ID into `CONFIG.googleClientId` in `data.js` and push.

No client secret is needed. The sign-in runs in the browser with Google's own popup, and the token stays in memory. While the app is in "testing" mode, only the listed test users can connect, which is fine for Chris. Making it public later requires Google's app verification.

## Status

Front end only. The backend comes next.

- **Requests and board state live in the browser.** Right now `SWB.submitRequest()` in `data.js` saves to localStorage so the coach board can show them in the same browser. Swap in the API call.
- **The coach board needs a login** before real requests flow into it.
- **The ice schedule is sample data:** `PRO_TIME_WEEKLY` / `getSessions()` in `data.js`.
- The Zelle and Venmo handles (`CONFIG.zelle`, `CONFIG.venmo`) and the cancellation policy still need Chris's input.
