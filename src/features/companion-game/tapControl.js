export class TapControl {
  constructor() { this.cancel(); }
  press(x, width, time, id) { this.id = id; this.side = x < width / 2 ? -1 : 1; this.until = time + .16; }
  move(x, width, id) { if (this.id === id) this.side = x < width / 2 ? -1 : 1; }
  release(time, id) {
    if (this.id === id) { this.id = null; this.until = Math.max(time, this.until); }
  }
  cancel() { this.id = null; this.side = 0; this.until = 0; }
  input(time) { return this.id !== null || time < this.until ? this.side : 0; }
}
