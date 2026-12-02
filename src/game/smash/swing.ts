import type { Spin, Swing } from './types';
export const wristSpin = (angle: number): Spin => (angle > 15 ? 'topspin' : angle < -10 ? 'slice' : 'flat');
export type SwingPhase = 'IDLE' | 'BACKSWING_LOAD' | 'FORWARD_STROKE' | 'IMPACT_WINDOW' | 'FOLLOW_THROUGH';
export class RacketSwing {
  phase: SwingPhase = 'IDLE';
  private axis: 'alpha' | 'beta' | 'gamma' = 'beta';
  private sign = 1;
  private since = 0;
  private last = 0;
  private load = 0;
  private peak = 0;
  private impulse = 0;
  sample(
    time: number,
    rates: { alpha: number; beta: number; gamma: number },
    acceleration: number,
    wrist: number,
  ): Swing | undefined {
    if (![time, acceleration, wrist, ...Object.values(rates)].every(Number.isFinite)) return;
    const dt = Math.min(0.08, Math.max(0, (time - this.last) / 1000));
    if (time - this.last > 400 || time - this.since > 1500) this.phase = 'IDLE';
    this.last = time;
    if (this.phase === 'IMPACT_WINDOW') {
      this.phase = 'FOLLOW_THROUGH';
      return;
    }
    if (this.phase === 'FOLLOW_THROUGH') {
      if (time - this.since > 330) this.phase = 'IDLE';
      return;
    }
    if (this.phase === 'IDLE') {
      const axes = ['alpha', 'beta', 'gamma'] as const;
      this.axis = axes.reduce((a, b) => (Math.abs(rates[a]) > Math.abs(rates[b]) ? a : b));
      if (Math.abs(rates[this.axis]) < 38) return;
      this.sign = Math.sign(rates[this.axis]);
      this.since = time;
      this.load = 0;
      this.peak = 0;
      this.impulse = 0;
      this.phase = 'BACKSWING_LOAD';
    }
    const rotation = rates[this.axis] * this.sign;
    if (this.phase === 'BACKSWING_LOAD') {
      this.load += Math.max(0, rotation) * dt;
      if (rotation >= -35 || this.load < 5) return;
      this.phase = 'FORWARD_STROKE';
    }
    this.peak = Math.max(this.peak, -rotation);
    this.impulse += acceleration * dt;
    if (rotation >= 0 || acceleration <= 8) return;
    this.phase = 'IMPACT_WINDOW';
    this.since = time;
    return {
      power: Math.min(1, 0.3 + this.peak / 500 + this.impulse * 0.13),
      stroke: (Math.abs(rates.gamma) > 35 ? rates.gamma : rates[this.axis]) < 0 ? 'forehand' : 'backhand',
      spin: wristSpin(wrist),
    };
  }
}
