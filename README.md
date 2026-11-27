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

- Waiting requests sorted by adult/youth and level, showing which times each player can make.
- **Auto-group by level** fills ice times in this order: private lessons, then friend groups, then same-level "match me" players (most constrained first, max 4 per group), then lone players into a group one level away.
- Manual changes: put any player in a time, or move them back to waiting. Each group is tagged Same level, Levels one apart, or Mixed. The board blocks mixing adults with youth and sharing a private lesson's time.
- **Confirm lesson** writes a confirmation message for each family, with Copy, Text and Email buttons.

## Status

Front end only. The backend comes next.

- **Requests and board state live in the browser.** Right now `SWB.submitRequest()` in `data.js` saves to localStorage so the coach board can show them in the same browser. Swap in the API call.
- **The coach board needs a login** before real requests flow into it.
- **The ice schedule is sample data:** `PRO_TIME_WEEKLY` / `getSessions()` in `data.js`.
- **Rates** (`LESSON_TYPES[].price`), the Zelle and Venmo handles (`CONFIG.zelle`, `CONFIG.venmo`) and the cancellation policy still need Chris's input.
