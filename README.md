# OVERDRIVE

The stall site for the OVERDRIVE Christmas carnival: game menu, snacks, live high scores, prize winners and announcements.

**Live site:** https://haymayia.github.io/OVERDRIVE/

- Nine games: Foosball, Wire Buzz, Hoop Blitz, Cup Tower, Balloon Darts, Bottle Knocker, 10 Second Stop, Spin The Wheel and Riddle Jar. Each has a warm-up round you can play on your phone.
- A snack tray that adds up an order to show at the counter.
- Live scores, winners, stock and announcements through Firebase.
- A hidden Stall Admin: tap the logo 8 times, or add `#admin` to the address.

**To switch on the live parts, follow [SETUP.md](SETUP.md).**

## Files

| File | What it is |
| --- | --- |
| `config.js` | Your Firebase values. The only file you need to edit. |
| `database.rules.json` | Security rules to paste into Firebase |
| `database.seed.json` | Starter games and snacks |
| `index.html`, `styles.css` | The page |
| `app.js` | Menu, scores, admin and Firebase |
| `arcade.js` | The nine warm-up games |
| `effects.js` | Snow, confetti and motion |
| `esp32/` | Score uploader for the Hoop Blitz hardware |

There is no build step. To run it on your computer, start `python3 -m http.server` in this folder and open http://localhost:8000.

## Credits

Based on [OVERDRIVE-Admin/OVERDRIVE](https://github.com/OVERDRIVE-Admin/OVERDRIVE). Fonts: Barlow Condensed and Plus Jakarta Sans (SIL Open Font License). Icons: Lucide (ISC). Confetti: canvas-confetti (ISC).
