/**
 * LocalSession is the only place that advances the world.
 *
 * A later peer-to-peer host can replace this class without touching
 * rendering or the input sampler:
 *   - peers send a SimInput each tick (see js/input.js)
 *   - the hosting peer owns the GameSim and steps it
 *   - clients draw snapshots and the event ring
 *
 * Bots live inside the sim. Weapon spread uses the sim RNG, so the
 * intended network model is host-authoritative, not lockstep.
 *
 * The renderer never writes plane state. Input never imports the sim.
 */

export class LocalSession {
  constructor(sim) {
    this.sim = sim;
  }

  step(dt, input) {
    this.sim.step(dt, input);
  }
}
