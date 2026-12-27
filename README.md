# Just in Tomb

A retro 8-bit escape game for the browser. All three stages are built: the core run, four explorers and three difficulties, five temples, and a Daily Dash with a streak.

## Play it on this computer

The game is a plain static site, but browsers will not load it by double-clicking `index.html`. It has to come from a web address. From this folder run:

```powershell
python -m http.server 8642 --bind 127.0.0.1
```

Then open <http://localhost:8642>.

## Play it on a tablet (same Wi-Fi, nothing goes public)

1. On this computer, in this folder, run `python -m http.server 8642` (no `--bind`, so other devices on your Wi-Fi can reach it). Windows may ask to allow Python through the firewall: allow it for private networks.
2. Find this computer's address: run `ipconfig` and look for "IPv4 Address", something like `192.168.1.23`.
3. On the tablet, open `http://192.168.1.23:8642` (use your own numbers).

Stop the server with Ctrl+C when you are done. Nothing is uploaded anywhere.

## What is in the game

- **The run:** one clock (12:00) for six puzzle rooms, the treasure grab, then a sprint and a rock-dodging room.
- **Four explorers,** each with one small perk: Dot (first wrong sum in each number lock is free), Rafi (wrong taps never freeze an eye lock), Quill (first riddle hint of a run is free), Juno (first bonk in the final dash is free).
- **Three difficulties:** Easy, Medium and Hard change the sums, the riddles, how busy the find-it pictures are and how fast the action rooms run. The clock stays the same.
- **Five temples,** opened in order by escaping the one before (on any difficulty):
  1. Temple of the Sun: no twist. Water rises as the clock runs down.
  2. The Jungle Temple: once per puzzle room a monkey steals a number key, a letter tile or a picture. Tap the scene (or press Space) to get it back. Vines take over the walls.
  3. The Ice Temple: the floor is slippery, in the rooms and in the rock room. Frost creeps in.
  4. The Volcano Temple: two lava vents per room fire on a beat; walking through a jet costs 2 seconds. Lava rises.
  5. The Sunken Temple: you swim against a current, and one air bubble per room is worth +2 seconds. The lights go out from the edges.
- **Daily Dash:** three rooms (two puzzle rooms and one action room) on a 2:00 clock. Everyone on the same difficulty gets the same dash each day. Only the first try of the day counts; replays are practice. The streak counts days in a row that the first try escaped. A new dash arrives at local midnight.
- **Best times** are kept for every temple and difficulty, and the win screen has a Share button (the device's share sheet, or the clipboard).
- **Settings:** sound, less motion (auto follows the device), how to play, erase saved progress. The mute button is always on screen.

## Controls

- **Walk:** tap or click where the explorer should go, or use the left and right arrow keys.
- **Puzzles:** tap, click or type. Digits, Backspace and Enter work in number locks. Letters and Backspace work in riddle locks.
- **Monkey (Jungle Temple):** tap the scene or press Space.
- **Sprint room:** tap anywhere, press the JUMP button, or press Space.
- **Rock room:** tap where to run, hold the on-screen arrows, or hold the arrow keys.
- **Pause:** the II button or Escape. The game also pauses itself when the tab loses focus.

## Numbers you can tune

Everything is in [`data/config.js`](data/config.js). The main ones:

| Setting | Now | What it does |
| --- | --- | --- |
| `clockSeconds` | 720 | Length of the run clock (12:00) |
| `steps` | math 4, findit 4, riddle 2 | How many steps each room's lock has |
| `penalties.mathWrong` | 3 | Seconds lost for a wrong math answer |
| `penalties.hint` | 10 | Seconds each hint costs |
| `penalties.actionHit` | 5 | Seconds lost for a fall or a rock hit |
| `finditLockoutMs` | 1000 | How long a wrong find-it tap locks tapping |
| `heroSpeed` | 55 | Walking speed (the room is 160 wide) |
| `explorers` | 4 | Names, perks and the few words shown on the pick screen |
| `perks.shieldSeconds` | 1.2 | How long Juno's free pass keeps her safe |
| `findit.*` | per difficulty | Grid size, clutter, number of targets and changes |
| `riddleDecoys` | 2 / 4 / 6 | Extra letter tiles on Easy / Medium / Hard |
| `action.seconds` | 15 | Length of each action room |
| `action.runner.*` | per difficulty | Run speed, gap sizes, jump strength |
| `action.dodge.*` | per difficulty | Time between rocks, fall time, hero speed |
| `pressure.*` | | When tremors hit, when the flood starts, when the shaking, heartbeat and alarm begin |
| `twists.monkey.delaySeconds` | 1.5 | How soon the monkey strikes after a step appears |
| `twists.ice.*` | | How slowly the hero speeds up and how far they slide |
| `twists.vents.*` | period 2.0, on 0.7, penalty 2 | The lava vents' beat and what a burn costs |
| `twists.swim.*` | current 10, bonus 2 | Strength of the current and what a bubble is worth |
| `daily.*` | 120 s, steps 3 / 3 / 1 | The Daily Dash clock and lock sizes |

Other things you can edit without touching code:

- [`data/riddles.json`](data/riddles.json): 368 riddles. 62 to 64 per difficulty in the main bank, plus 15 per difficulty for each later temple under `temples`.
- [`data/temples.json`](data/temples.json): each temple's name, colours, twist, decorations, collapse style and music (tune, key, speed, drive). Add a temple by adding an entry here and riddles for it in `riddles.json`.

## Checks and replaying a run

- Open `http://localhost:8642/tests.html` to run the 18 automated checks. They build 900 runs across all five temples plus 180 daily dashes and test every puzzle in them.
- Every run has a seed, shown on the pause, win and lose screens. Add `?seed=12345` to the address to replay that exact run (pick the same temple and difficulty).
- Add `?debug` for test hooks. Debug play does not auto-pause and keeps its own separate saves, so it never touches real progress. `?debug&unlock` opens every temple, and `?debug&date=2027-03-01` pretends it is that day for the Daily Dash.

## What is saved

Only on the device, in the browser's own storage: best times, which temples are open, the daily result and streak, the last explorer, difficulty and temple picked, sound and motion settings, whether the how-to has been seen, and which riddles have been shown. No accounts, no network requests after the page loads, nothing about the player. The game still works if storage is empty or blocked (it then forgets everything when the page closes). Settings has an Erase button.

## Known limits

- The ice and sunken twists change walking and the rock room, but not the sprint room, so that every gap stays jumpable.
- The Daily Dash uses that day's temple for its look and music, but never its twist.
- The Share text only includes a link once the game is on a public web address.

## Files

- `index.html`, `css/style.css`: the page
- `data/config.js`, `data/temples.json`, `data/riddles.json`: all numbers, temples and riddles
- `js/main.js`: menus, the run, clock, steering, twists, win and lose
- `js/gen.js`: builds every puzzle and action course from a seed
- `js/puzzleui.js`: the three puzzle screens
- `js/action.js`: the sprint and rock rooms
- `js/scene.js`, `js/sprites.js`: all pixel art, drawn in code
- `js/audio.js`: all music and sound, made in code
- `js/store.js`, `js/rng.js`: saving on the device, and seeded random numbers
- `js/tests.js`, `tests.html`: automated checks
- `screenshots/`: pictures from play-testing at phone, tablet and desktop sizes
