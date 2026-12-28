# Para Cricket (পাড়া ক্রিকেট)

Street cricket on a Dhaka lane. Chase the target in 12 balls without losing four wickets.

    npm install
    npm run dev      # play at the address it prints
    npm test         # rules and physics tests
    npm run build    # makes dist/, which any static host can serve

| File | What it does |
|---|---|
| `src/match.js` | Score, strike, wickets, win or lose |
| `src/physics.js` | Deliveries, shot timing and power, fielding. Difficulty lives here |
| `src/street.js` | Street layout: buildings, windows, obstacles |
| `src/world.js` | Draws the street |
| `src/people.js` | Draws and animates people |
| `src/sound.js` | Sound effects |
| `src/main.js` | Match flow, controls, camera, menus |

For testing, `?auto` plays by itself. Add `&speed=8`, `&aim=0.05`, `&loft=0.8` or `&error=0` to control it.
