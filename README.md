# Jelly Letters · Keyboard Slice Fun

English | [简体中文](README.zh-CN.md)

A keyboard discovery game for children aged 2–7 that runs in the browser. Press any key and a "letter jelly" pops up from that key's position on the on-screen keyboard while a voice says its name. Sweep the mouse across the jelly to slice it; the pieces can be sliced again and again until they turn into sugar dust. By mashing keys and swiping around, children learn letters, digits, symbols and where each one lives on the keyboard.

![Main menu](docs/images/menu.png)

| In play | Combos, crits and word bubbles |
|---|---|
| ![In play](docs/images/play.png) | ![Slicing](docs/images/slice.png) |

## Getting started

- **Play online**: open <https://yinghuiwang.github.io/KeyboardGame/> in a browser, on a computer, tablet or phone.
- **Install on a phone or tablet**: see [Install on iOS and Android](#install-on-ios-and-android) below.

To run it locally, nothing needs to be installed and no network connection is needed:

- **Play directly**: download the repository and double-click `index.html`. Chrome is recommended; click the fullscreen button in the top-right corner.
- **Single-file build**: run `node tools/build.js` to produce `dist/字母果冻星.html`. Styles, scripts and voice clips are minified and embedded in that one file, so it can be shared on its own. Minification uses esbuild through `npx` (downloaded on first run); pass `--no-minify` to skip it.

There are only two controls. On a computer: press keys, and move the mouse (no clicking). On a touch screen: tap keys on the on-screen keyboard, and drag a finger to slice.

## Install on iOS and Android

The game is a Progressive Web App: added to the Home Screen, it opens full screen like an app and works offline. Opening the online link in a mobile browser shows this guide automatically the first time, and an install button stays in the bottom-left corner of the start screen and main menu.

**iPhone and iPad (Safari)**

1. Open <https://yinghuiwang.github.io/KeyboardGame/> in Safari.
2. Tap the Share button in the toolbar.
3. Scroll down and tap "Add to Home Screen", then tap "Add".

**Android (Chrome)**

1. Open <https://yinghuiwang.github.io/KeyboardGame/> in Chrome.
2. Tap "Install now" in the guide, or open the ⋮ menu and tap "Install app" or "Add to Home screen".
3. Confirm.

In-app browsers such as WeChat cannot install apps; open the link in Safari or Chrome first. Hold the device sideways to play.

### Touch controls

- **Tap a key** on the on-screen keyboard to launch its character; **drag a finger** across a jelly to slice it. Several fingers can slice at once, and one hand can tap keys while the other slices.
- **Shift** is one-shot: tap Shift, then tap a key to launch its shifted symbol.
- **Phones and small tablets** get an enlarged keyboard split into three pages (letters, digits and common symbols, other symbols and function keys); the game flips to the right page by itself when it launches or asks for a character. Larger tablets show the full keyboard.
- A Bluetooth keyboard still works as on a computer.

## Languages

The interface and the voice are available in English and Simplified Chinese. The game starts in the browser's language (Chinese for `zh` locales, English for everything else). Tap the language button on the main menu to switch, or change it in the parent settings; your choice is remembered.

## Gameplay

- **Press to launch**: the character flies out of its own key on the on-screen keyboard, the key lights up, and its name is read aloud.
- **Swipe to slice**: the jelly is cut along the direction of the swipe into two real halves, each keeping its part of the character.
- **Endless slicing**: pieces can be cut again; once small enough they dissolve into sugar dust.
- **Combos**: quick consecutive slices build a combo, and the sound climbs a pentatonic scale; the faster the swipe, the crisper the slice sounds. At combo 5, 8 and 12, or on a crit, a wave of light sweeps across the keyboard. Higher combos multiply the score (×1.2 at 3, ×1.5 at 5, ×2 at 8, ×2.5 at 12); the pieces of one character add to the combo at most 3 times, and further cuts only keep the combo alive.
- **Crits** (shown as "Super!"): slicing three different characters in one swipe, or a fast swipe through a whole character, doubles the score.
- **Misses**: a whole character that falls without a single cut counts as a miss; falling pieces do not. In Easy a miss costs no heart (hearts are only lost to Boomballs), in Normal misses are free for the first 30 seconds, and after that, as in Challenge, a miss costs one heart.
- **All gone!**: slice every piece of a character into sugar dust without letting any piece fall off the screen, and a ring of stars pops with a small bonus.
- **Boomballs**: sleepy spiky balls mixed in with the characters. They cannot be sliced, and touching one costs a heart. They only puff a little smoke, with no fire and no screen flash.
- **Power-ups**: combos and streaks of clean slices randomly release a glowing gift bubble; swipe through it to use it. A missed bubble just floats away.
- **Little events**: from 40 seconds into a round, a short event shows up now and then. Only one runs at a time, and nothing is lost if it is not completed. **Rainbow Time** (Easy, Normal, Hard): one row of keys lights up slowly from left to right; press the key that is lit and its character flies with a rainbow tail and scores ×2 when sliced. **Count to Five** (every mode except Find It): five empty slots appear, each whole character sliced fills one and is counted aloud, and a full row sets off small fireworks.
- **Special slices**: some characters burst in their own way on the first cut. A digit throws out as many big stars as its value (5 gives five stars, 0 gives one hollow ring), an arrow key sprays its juice the way the arrow points, the space bar sprays a wide flat band, and Enter makes a small ripple that dips and bounces back.
- **Shiny jellies**: about one launch in 25 is a shiny jelly with four little stars circling it. Slicing it gives extra juice, twelve gold stars, a higher chime and 20 bonus points. They do not appear in Find It or Spell.
- **Word bubbles**: the first slice of a letter pops up a bubble such as A → 🍎 Apple, and when things are calm the game also says "A, Apple" (once per letter per round). The matching key lights up on every hit.

### Power-ups

| Power-up | Effect |
|---|---|
| ⏳ Slow Motion | Everything moves at half speed for 6 seconds |
| 🔍 Big Jellies | Newly launched characters are larger for 8 seconds |
| ⭐ Double Stars | Double score for 8 seconds |
| 🛡️ Shield | Misses and Boomballs cost no hearts for 8 seconds; each block shows a blue ripple |
| ❤️ Extra Heart | Restores one heart; never drops while hearts are full |
| 🌈 Jelly Rain | Launches six letters in a row; missing them costs nothing |
| 🎆 Fireworks | Slices every whole character on screen at once |

Baby only gets Slow Motion, Big Jellies, Jelly Rain and Fireworks, and Auto gets those plus Double Stars; Find It has no power-ups. A timed power-up's icon pulses shortly before it runs out. Power-ups can be turned off in the parent settings.

## Modes

| Mode | Ages | What it is |
|---|---|---|
| Baby | 2–3 | Very slow, very large characters, no hearts or Boomballs, cannot be lost; launches characters by itself after a short idle period |
| Easy | 4–5 | Slow, 5 hearts, a few Boomballs; missed jellies cost no hearts |
| Normal | 5–6 | Medium speed, 3 hearts, the game occasionally launches characters by itself |
| Hard | 6–7 | Fast, 3 hearts, the game keeps launching characters and speeds up; touching a Boomball ends the round |
| Find It | 3–7 | Hear "Press A", find and press that key, then slice it. Hints arrive step by step (first the key's row glows, then the key blinks) and wrong presses cost nothing; finding the key before it blinks earns a ⭐. 5, 8 or 10 questions per round, depending on the age band |
| Spell | 4–7 | A picture and a row of empty plates appear and the word is read aloud ("cat"). Press its letters one by one; each letter jelly is sliced and half of it lands on its plate. Hints work as in Find It, and a wrong key only says "This is X". When the word is complete the game spells it out ("C, A, T, cat!") and tosses up a big picture jelly to slice as a reward. 5 short words per round (3 for ages 2–3); letters found before the hint blinks earn a ⭐. No timer, nothing to lose |
| Auto | 2–7 | No key presses needed: the game keeps launching and naming characters, and the child just slices. Scored, with eight speed levels: the higher the score, the faster it gets, and it quietly eases off when the child falls behind. No hearts, cannot be lost |

A round lasts 180 seconds in Baby, Easy and Auto.

### Pacing in Auto mode

| Level | Score | Launch interval | On screen | Air time |
|---|---|---|---|---|
| 1 | 0 | 2.8 s | 2 | 5.2 s |
| 2 | 250 | 2.4 s | 2 | 4.6 s |
| 3 | 700 | 2.0 s | 3 | 4.1 s |
| 4 | 1500 | 1.7 s | 3 | 3.7 s |
| 5 | 3000 | 1.4 s | 4 | 3.3 s |
| 6 | 6500 | 1.2 s | 4 | 3.0 s |
| 7 | 10000 | 1.0 s | 5 | 2.7 s |
| 8 | 18000 | 0.85 s | 5 | 2.5 s |

- Levelling up gives a short breather and a "Speed up!" banner.
- Three misses in a row quietly lower the speed by one level (two at most); five hits in a row bring it back. The score is never reduced.
- The rhythm rises and falls: a few single launches, then a quick burst of two or three neighbouring keys, then a short rest. The first 20 seconds are singles only, and the last 15 seconds are a sprint (ages 6–7 only).
- The speed level is capped by age band: level 2 for ages 2–3 (with air time never below 5.1 s), level 4 for ages 4–5, level 8 for ages 6–7.

### Age bands

The first row of the parent settings sets the child's age: 2–3, 4–5 or 6–7. Until it is set, the game guesses from the mode played last (Baby → 2–3, Easy or Find It → 4–5, Normal or Hard → 6–7), and a fresh install starts at 4–5. The age band only changes what **the game itself launches and asks**; keys the child presses are never restricted.

| Age band | Characters the game launches and asks | Top Auto level | Find It questions |
|---|---|---|---|
| 2–3 | Letters, digits, Space, Enter | 2 | 5; the target key blinks from the start and keys outside the pool are dimmed |
| 4–5 | Letters, digits and a few common symbols (! ? + - = . ,) | 4 | 8 |
| 6–7 | Everything | 8 | 10 |

Find It quietly remembers how familiar each character is: a character that was missed comes back two or three questions later and is reviewed first in the next round, and Auto mode and Baby's idle launches pick characters still being learned a little more often. None of this is shown to the child.

## Other features

- **Jelly Book**: a collection of 77 letters, digits, symbols and function keys. Each one lights up once sliced and shows its pronunciation, word and key position.
- **Jellies grow up**: every jelly grows with the number of times it has been sliced: it lights up at 1, opens its eyes and smiles at 3, puts on a little accessory (party hat, bow or flower) at 10 and gets a golden rim at 25. The Jelly Book shows the current form and how many more slices it needs; crossing a step shows a small "Grew up!" note during play. Group tabs earn up to three stars: all found, all dressed up, all golden.
- **Learning progress** (parents only): inside the parent settings, a keyboard heat map shows how familiar each key is in Find It, or how often it has been sliced, and lists the keys that were recently missed. It uses local data only and never appears on the child's screens.
- **Voice**: pre-generated clips in a girl's voice. In English mode everything is read in English; in Chinese mode letters are read by their English names while digits, symbols and prompts are read in Chinese.
- **Parent settings**: the child's age, language, volume, background music, reduced motion, break reminders and more. Entering settings and leaving a round require a long press, so children do not trigger them by accident.
- **Easy on the eyes**: dark background and no full-screen flashing; after a period of accumulated play, a break reminder appears at the end of a round.
- **Next little goal**: the result screen suggests one small goal for the next round (for example "Find 7 9 to light up all the Numbers!"), and each mode card on the main menu shows your best result.
- **Saved progress**: the Jelly Book, high scores and settings are stored locally in the browser.

## Keys

- Letters, digits, symbols, Space, Enter, Backspace, Tab, the arrow keys and F1–F12 all launch their character.
- Holding Shift while pressing a key launches the shifted symbol (such as `!` `@` `#`); tapping Shift alone launches ⇧.
- Command, Control, Option and CapsLock only light up and are read aloud; they launch nothing. While one of them is held, the game does not intercept keys, so browser and system shortcuts keep working.
- Esc pauses.
- Keys are recognised by physical position, so the game works even with a Chinese input method switched on.

A web page cannot block system shortcuts such as Cmd+Q, Cmd+W and Cmd+Tab. For very young children, play in fullscreen with a parent nearby.

## Technical notes

Plain HTML5 Canvas and vanilla JavaScript, with zero dependencies and no build step required. It runs straight from `file://`.

- Everything on screen is drawn in code; the only image files are the app icons in `icons/`.
- Sound effects and background music are synthesised live with Web Audio.
- Speech plays the embedded voice clips first and falls back to the browser's `speechSynthesis` when a clip is missing.
- A loading screen with a progress bar covers the first start: the voice clips (about 1.2 MB) are downloaded in the background with real progress, and the game falls back to the browser's voice if that download fails.
- Slicing is implemented as a character texture plus a convex clipping polygon; each cut splits the polygon in two.

```
index.html          Entry point
css/style.css       Interface styles
js/data.js          Key table, key positions, palette, word list, Spell words, Jelly Book groups
js/voice-data.js    Voice clips (generated; do not edit by hand)
js/audio.js         Sound synthesis, speech, background music
js/i18n.js          Interface strings in English and Chinese
js/config.js        All gameplay numbers: difficulty, scoring, combos, crits, pieces
js/game.js          Engine: launching, slicing, scoring, rules for each mode
js/sprites.js       Jelly texture drawing and cache
js/fx.js            Particles, trail, combo and crit text, bubbles
js/keyboard.js      On-screen keyboard
js/input.js         Keyboard and mouse input
js/ui.js            Menu, HUD, pause, results, Jelly Book, settings
js/main.js          Scaling, state machine, main loop, debug interface
js/store.js         Local save data
js/pwa.js           Service worker registration and the mobile install guide
js/util.js          Math and geometry helpers
sw.js               Service worker: offline cache
manifest.webmanifest  Web app manifest
icons/              App icons
tools/build.js      Builds the single-file version
tools/gen-voice.py  Regenerates the voice clips
docs/               Requirements, design and decision documents
```

### Tuning

Difficulty, speed, scoring, auto-launch frequency and the like all live in `js/config.js`. Edit and refresh the page.

### Debugging

Append `?debug=1` to the URL to show frame rate, object count, swipe speed and the audio state, plus a "Test sound" button for diagnosing silent devices. In the console, `KG.test.start('easy')` starts a round directly (`baby`, `easy`, `normal`, `hard`, `find`, `spell` or `auto`), and `KG.test.state()` returns the current state.

### Regenerating the voice clips

The clips are generated by `tools/gen-voice.py` using [edge-tts](https://github.com/rany2/edge-tts) (Chinese `zh-CN-XiaoyiNeural`, English `en-US-AnaNeural`). It needs a network connection plus python3, node and an ffmpeg built with libmp3lame. Rerun it after adding spoken text or changing the voice; usage is described at the top of the script.

The clips come from Microsoft Edge's read-aloud service and are intended for personal and family use. For public distribution or commercial use, regenerate them with a properly licensed speech service.

## Compatibility

Developed and tested on Chrome (Chromium) on macOS, including touch and mobile viewports through Chromium's device emulation. It has not yet been tested on real phones or tablets, in Safari, or in browsers on Windows.

## Documentation

The design documents are in Chinese only.

- [`docs/00-baseline.md`](docs/00-baseline.md): the originally agreed plan
- [`docs/01-requirements.md`](docs/01-requirements.md): rules, key table, numbers, edge cases and acceptance checklist
- [`docs/02-ui-ux.md`](docs/02-ui-ux.md): theme, colours, layout, motion and sound specifications
- [`docs/03-decisions.md`](docs/03-decisions.md): rulings on design disagreements and module interface contracts

## License

Code and documentation are released under the [MIT License](LICENSE).

The voice clips in `js/voice-data.js` are synthesised by Microsoft Edge's read-aloud service and are not covered by the MIT License; see "Regenerating the voice clips" above for their terms of use.
