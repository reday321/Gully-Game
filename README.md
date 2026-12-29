# Para Cricket (পাড়া ক্রিকেট)

Street cricket on a Dhaka lane. Chase the target in 12 balls without losing four wickets.

**Para League:** play the other four paras, then the top two meet in the final. Each rival plays its own way: Mirpur bowl fast, Old Dhaka spin, Dhanmondi field sharply, Uttara set big targets, Agrabad bowl slower balls. The matches run through an afternoon, a sunset, rain, another afternoon, and a final under the street lamps. They are at home and away in turn, with the final on neutral ground. Leaving a league match counts as a defeat. **Quick match** is a single chase.

Each para has its own ground, except Agrabad, who play at Dhanmondi for now. A quick match is on yours:

| Para | Ground | Its own rule |
|---|---|---|
| Mirpur | A narrow street with the metro overhead | Hitting a moving train is 8 |
| Old Dhaka | A rooftop | The roofs at the sides are 6, the front wall is 4, over the edge is out |
| Dhanmondi | The bank of the lake | In the water is out, on the boat is 8 |
| Uttara | An open field with kash on both sides | A ball lost in the kash is run for (up to 4); only the far line gives 4 or 6 |

A quick match starts with a choice of hour. **Evening:** a mother calls one batter home unless he hits a four or a six within 2 balls. **Rain:** the ball skids, ground shots stop short and catches slip. **Night:** the power goes out for 3 balls and fielders drop more.

**Chacha** from the tea stall is the umpire. Once a match, a batter who is out can ask him for one more ball, and his mood decides. Between balls, at most once an over, something may come by: traffic, Dadu, a dog, a cut kite. A tap skips signals, replays and these scenes.

    npm install
    npm run dev      # play at the address it prints
    npm test         # rules and physics tests
    npm run build    # makes dist/, which any static host can serve

| File | What it does |
|---|---|
| `src/match.js` | Score, strike, wickets, win or lose |
| `src/league.js` | The five paras and their styles, league fixtures, table, final |
| `src/physics.js` | Deliveries, shot timing and power, fielding. Difficulty lives here |
| `src/street.js` | Layout of the four grounds: buildings, windows, obstacles, fielders |
| `src/life.js` | People walking by, traffic, Dadu, the dog, birds and the kite |
| `src/kash.js`, `src/trees.js` | The kash grass, and the trees |
| `src/world.js` | Draws the grounds, the rooftop crowd, and the sky: hour, lamps, rain |
| `src/people.js` | Draws and animates people, the umpire included |
| `src/sound.js` | Sound effects, rain, and the dhol and flute music |
| `src/main.js` | Match flow, controls, camera, replays, commentary, menus |

For testing, `?auto` plays the league by itself, pressing the first button on every menu. Add `&quick` for quick matches, `&hold` to press the menus yourself, and `&speed=8`, `&aim=0.05`, `&loft=0.8` or `&error=0` to control the batting.
