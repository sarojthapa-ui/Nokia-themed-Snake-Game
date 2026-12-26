# Nokia Snake 3310

A faithful classic Nokia-style monochrome LCD Snake game packaged as a zero-dependency web app.

## Play

Open `index.html` directly in any modern browser — no build step or server required.

## Controls

| Action | Keys | Handset |
|---|---|---|
| Move | Arrow keys, `WASD`, or `2` / `4` / `6` / `8` | D-pad or numeric keypad, or swipe the LCD |
| Start / Pause / Select | `Enter`, `Space`, `P`, or `5` | Left soft key / Call key / `5` |
| Options Menu | `Esc` | Right soft key / End key |
| Toggle Sound | `M` or `#` | `3` or `#` |
| Toggle Backlight | `L` or `*` | `1` or `*` |
| Quick Restart | `R` or `0` | `0` |

## Features

- Classic Nokia 3310 shell with tactile clickable keypad and silver LCD bezel
- Dot-matrix monochrome olive-green LCD rendered via custom `3×5` pixel bitmap font (zero external fonts)
- Levels `1`–`9` with authentic speed curve
- Solid walls (`BOX`) or wrap-around edges (`WRAP`) toggle in the Options menu
- Classic Nokia 1-tick collision grace window, swallowed-food body bulge, blinking bonus critter with countdown bar, and blink-on-death animation
- Synthesized piezo buzzer sound effects using the Web Audio API
- Local high score and settings persistence via `localStorage`
