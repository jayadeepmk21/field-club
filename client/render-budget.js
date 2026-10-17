/** Adjust only after sustained frame pressure, with a longer recovery window. */
export class RenderBudget {
  constructor() { this.reset(); }

  reset() { this.tier=0; this.elapsedMs=0; this.slowMs=0; this.fastMs=0; }

  sample(frameMs, intervalMs, workMs=frameMs) {
    if (!Number.isFinite(frameMs)||!Number.isFinite(intervalMs)||!Number.isFinite(workMs)||frameMs<=0||intervalMs<=0||workMs<0) return this.tier;
    this.elapsedMs+=intervalMs;
    // Loading and initial shader compilation should not lower a capable device.
    if (this.elapsedMs<2500) return this.tier;
    // Callback cadence can be capped at 30Hz or even 1Hz by the browser. A long
    // gap alone cannot show that rendering is expensive; require measured work.
    const pressure=frameMs>25&&workMs>8;
    if (pressure) { this.slowMs+=intervalMs; this.fastMs=0; }
    else if (frameMs<18.5||workMs<=8) { this.fastMs+=intervalMs; this.slowMs=0; }
    else { this.slowMs=0; this.fastMs=0; }
    if (this.slowMs>=2500&&this.tier<2) { this.tier+=1; this.slowMs=0; this.fastMs=0; }
    else if (this.fastMs>=12000&&this.tier>0) { this.tier-=1; this.slowMs=0; this.fastMs=0; }
    return this.tier;
  }
}
