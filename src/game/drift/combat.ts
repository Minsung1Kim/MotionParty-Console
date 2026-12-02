import type { KartPhysicsState } from '../../lib/physics';

export interface CombatState {
  health: number;
  wreckTime: number;
  shieldTime: number;
  cooldown: number;
  shots: number;
  wrecks: number;
  rival: string;
  lastVictim: string;
  payback: boolean;
  eventTime: number;
  defeats: Record<string, number>;
}

export type CombatView = Pick<CombatState, 'health'|'wreckTime'|'shieldTime'|'shots'>;

export function freshCombat(): CombatState {
  return {health:4, wreckTime:0, shieldTime:0, cooldown:0, shots:0, wrecks:0, rival:'',
    lastVictim:'', payback:false, eventTime:0, defeats:{}};
}

export function tickCombat(kart: KartPhysicsState, dt: number) {
  const c = kart.combat;
  c.cooldown = Math.max(0,c.cooldown-dt);
  c.shieldTime = Math.max(0,c.shieldTime-dt);
  c.eventTime = Math.max(0,c.eventTime-dt);
  if (!c.wreckTime) return;
  c.wreckTime = Math.max(0,c.wreckTime-dt);
  if (!c.wreckTime) {
    c.health=4;
    c.shieldTime=2;
  }
}

/** Arcade hit test in track coordinates. Pick the first opponent inside the hood's aim cone. */
export function fireBurst(driver: KartPhysicsState, field: KartPhysicsState[]) {
  const c=driver.combat;
  if (driver.finished || driver.isRecovering || c.wreckTime || c.cooldown) return false;
  let target: KartPhysicsState | undefined;
  let nearest=23;
  const x=Math.sin(driver.heading), z=Math.cos(driver.heading);
  for (const other of field) {
    if (other===driver || other.finished || other.isRecovering || other.combat.wreckTime || other.combat.shieldTime) continue;
    const dx=other.x-driver.x, dz=other.z-driver.z;
    const ahead=dx*x+dz*z;
    if (ahead<=0 || ahead>=nearest || Math.abs(driver.y-other.y)>2.5) continue;
    if (Math.abs(dx*z-dz*x)>1.2+ahead*.08) continue;
    nearest=ahead;
    target=other;
  }
  if (driver.isBot && !target) return false;
  c.shots++;
  c.cooldown=driver.isBot ? .6 : .23;
  if (!target) return true;
  if (--target.combat.health===0) {
    target.speed=0;
    target.boostTimer=0;
    target.isDrifting=false;
    target.combat.wreckTime=2;
    target.combat.rival=driver.id;
    c.wrecks++;
    c.lastVictim=target.id;
    c.payback=c.rival===target.id;
    if(c.payback)c.rival='';
    c.eventTime=2;
    c.defeats[target.id]=(c.defeats[target.id]??0)+1;
  }
  return true;
}
