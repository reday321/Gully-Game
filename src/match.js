// Scorecard for one chase: twelve balls, five batters. No graphics in here.
export const BALLS = 12;
export const WICKETS = 4; // five a side, so the fifth batter has no partner

export class Innings {
  constructor(names, target) {
    this.target = target;
    this.runs = 0;
    this.out = 0;
    this.home = 0; // called in by their mothers: not out, but not batting any more either
    this.balls = 0;
    this.log = [];
    this.bat = names.map(name => ({ name, runs: 0, balls: 0, fours: 0, sixes: 0, how: '' }));
    this.striker = 0;
    this.partner = 1;
    this.next = 2;
  }
  get ballsLeft() { return BALLS - this.balls; }
  get need() { return Math.max(0, this.target - this.runs); }
  get state() {
    if (this.runs >= this.target) return 'won';
    if (this.out + this.home >= WICKETS || this.ballsLeft === 0) return this.runs === this.target - 1 ? 'tie' : 'lost';
    return 'play';
  }
  // result: { runs, wicket?: 'bowled' | 'caught' | 'window' | 'water' | 'street', boundary?: true }
  add(result) {
    if (this.state !== 'play') throw new Error('The innings is over');
    const b = this.bat[this.striker];
    this.balls++;
    b.balls++;
    if (result.wicket) {
      b.how = result.wicket;
      this.out++;
      this.log.push('W');
      if (this.next < this.bat.length) this.striker = this.next++;
    } else {
      this.runs += result.runs;
      b.runs += result.runs;
      if (result.boundary && result.runs === 4) b.fours++;
      if (result.boundary && result.runs >= 6) b.sixes++;
      this.log.push(String(result.runs));
      if (!result.boundary && result.runs % 2) this.swap();
    }
    if (this.balls % 6 === 0) this.swap();
    return this.state;
  }
  // Whether batter i can be called home: there has to be somebody left to come in.
  canRetire(i) { return this.state === 'play' && this.next < this.bat.length && this.out + this.home < WICKETS - 1 && (i === this.striker || i === this.partner); }
  retire(i) {
    this.bat[i].how = 'home';
    this.home++;
    const next = this.next++;
    if (this.striker === i) this.striker = next; else this.partner = next;
  }
  swap() { [this.striker, this.partner] = [this.partner, this.striker]; }
}
