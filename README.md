# Para Cricket (পাড়া ক্রিকেট)

Street cricket on a Dhaka lane. Chase the target in 12 balls without losing four wickets.

**Para League:** play the other three paras, then the top two meet in the final. Each rival plays its own way: Mirpur bowl fast, Old Dhaka spin, Dhanmondi field sharply, Uttara set big targets. The matches run through an afternoon, a sunset, rain, and a final under the street lamps. Leaving a league match counts as a defeat. **Quick match** is a single chase.

Each para has its own street, and you play on yours: the metro line and stadium lights in Mirpur, the pink palace and kites in Old Dhaka, the lake in Dhanmondi, and the towers and planes of Uttara.

    npm install
    npm run dev      # play at the address it prints
    npm test         # rules and physics tests
    npm run build    # makes dist/, which any static host can serve

| File | What it does |
|---|---|
| `src/match.js` | Score, strike, wickets, win or lose |
| `src/league.js` | The four paras and their styles, league fixtures, table, final |
| `src/physics.js` | Deliveries, shot timing and power, fielding. Difficulty lives here |
| `src/street.js` | Layout of the four streets: buildings, windows, obstacles |
| `src/world.js` | Draws the street, the rooftop crowd, and the sky: hour, lamps, rain |
| `src/people.js` | Draws and animates people |
| `src/sound.js` | Sound effects, rain, and the dhol and flute music |
| `src/main.js` | Match flow, controls, camera, replays, commentary, menus |

For testing, `?auto` plays the league by itself, pressing the first button on every menu. Add `&quick` for quick matches, `&hold` to press the menus yourself, and `&speed=8`, `&aim=0.05`, `&loft=0.8` or `&error=0` to control the batting.
