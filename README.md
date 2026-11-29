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

## Booking flow

1. **Lesson:** adult or youth (booked separately), then private or small group. Small group means bringing friends (with an option to let Blake fill open spots) or "match me".
2. **Player:** levels depend on adult/youth. Friend details if bringing friends.
3. **Focus:** up to 3 skills.
4. **Times:** players pick every time that works, so Blake has room to group them.
5. **Contact:** a parent's contact for youth, plus the gear and waiver checkboxes.
6. **Review and send.**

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
- **Rates** (`LESSON_TYPES[].price`), the Zelle and Venmo handles (`CONFIG.zelle`, `CONFIG.venmo`) and the cancellation policy still need Chris's input.
