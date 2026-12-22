# Turn Sape?

*"Whose turn is it?"* A shared chore list for a rented house. I share one with 7 classmates, and a poster in the WhatsApp group didn't stop the arguments about the trash.

<img src="screenshots/now.png" width="260" alt="Tonight's name in large letters"> <img src="screenshots/my-turns.png" width="260" alt="My upcoming turns"> <img src="screenshots/timetable.png" width="260" alt="The fair 8 week timetable">

## Why a house would use it

- **Nothing to install and no login:** open the link from WhatsApp, tap your name, and keep it on the home screen if you like
- **One name, one colour:** the whole screen shows who is on tonight
- **A fair draw:** a random 8 week timetable where all 8 people get 7 nights, and each day of the week once
- **Skipping doesn't work:** a missed turn stays yours until you do it
- **Helping pays off:** cover for someone, and they take your next turn
- **Fair excuses:** agree a swap, or mark the days you're away
- **Reminders in WhatsApp**, or in your own phone's calendar
- **A house streak and monthly score**, with a forfeit the house chooses

Add `?demo` to the web address to try an example house.

## How it is made

- `docs/rota.js` decides whose turn it is. It has no screen or internet code, so it can be tested alone
- `docs/sync.js` keeps every phone up to date through Firebase's REST and streaming interface, and keeps changes made offline until they can be sent
- `docs/app.js` draws the screens. Plain JavaScript, with no framework

Run the tests with `node test/rota.test.js`. One of them runs a year with random skips and covers to check that everyone ends up with a similar number of turns.

## Set it up

1. Create a free Firebase project with a Realtime Database
2. Paste `database-rules.json` into the database's Rules tab
3. Put the database address in `docs/config.js`
4. Publish the `docs` folder with GitHub Pages

## Privacy

There are no passwords. Anyone with a house's link can see and change that house, so the link stays in the group. Use first names or nicknames only.

## Credits

Idea by Fadhlin. Built with Claude. The typeface is Bricolage Grotesque, under the SIL Open Font License.
