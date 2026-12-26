# Kader's birthday film

A one-page birthday countdown to 30 December. It runs as a short film: you relight the candle in an old photo, watch the years go by in candles, and end on a cake whose candles are the live countdown.

- The clock counts to midnight, Riyadh time, and moves on to the next year by itself.
- On 30 December the cake changes to HAPPY BIRTHDAY, with fireworks and confetti all day.
- Tap the two toys. Tap the sky.
- To preview the birthday, add `?now=2026-12-30T10:00:00%2B03:00` to the address.

| File | What it does |
| --- | --- |
| `index.html` | the page, captions and buttons |
| `film.js` | the film, the cake and the countdown (date, captions and colours are near the top of each part) |
| `shaders.js` | how light, flames, wax and frosting are drawn |
| `sound.js` | the music and sounds, made live in the browser |
| `shapes.js` | outlines for the wax letters and the written name |
| `img/` | the photo, the original print and a depth map |

Built with three.js (MIT). Fonts are under the SIL Open Font License.
