export const lessons: Record<string, { title: string; hint: string; kind: string }[]> = {
  DRIFT_GP: [
    {
      title: 'CENTER YOUR WHEEL',
      hint: 'Hold the phone comfortably. Calibrate tilt, or choose touch steering.',
      kind: 'calibrate',
    },
    {
      title: 'FIND THE CORNER',
      hint: 'Tilt left and right, or slide the wheel through both sides.',
      kind: 'steer',
    },
    {
      title: 'GET MOVING',
      hint: 'Hold GAS to accelerate. Auto-gas is also available during racing.',
      kind: 'gas',
    },
    {
      title: 'CHARGE & RELEASE',
      hint: 'Hold DRIFT until charged, then release for a mini-turbo.',
      kind: 'drift',
    },
    {
      title: 'USE YOUR ITEM',
      hint: 'Tap the item button. Items are one-shot; collect another on the circuit.',
      kind: 'item',
    },
  ],
  BASS_DERBY: [
    { title: 'AIM YOUR CAST', hint: 'Tilt or slide to aim to both sides before casting.', kind: 'steer' },
    {
      title: 'CAST INTO THE POND',
      hint: 'Hold to build power, then release to cast. A forward phone flick also works in the derby.',
      kind: 'cast',
    },
    {
      title: 'READ THE BITE',
      hint: 'Wait for BITE before striking. Ripples alone are not a hook.',
      kind: 'bite',
    },
    { title: 'SET THE HOOK', hint: 'Yank upward or tap HOOK while the strike is live.', kind: 'hook' },
    {
      title: 'LAND IT SAFELY',
      hint: 'Reel twice, ease off to lower tension, then reel again. In play, turn the crank or tap REEL.',
      kind: 'reel',
    },
  ],
  SUMO_ISLAND: [
    {
      title: 'LINE UP YOUR KART',
      hint: 'Tilt or slide left and right. Touch arrows always work.',
      kind: 'steer',
    },
    {
      title: 'CONTROL YOUR APPROACH',
      hint: 'Hold BRAKE before the edge. Release to move again.',
      kind: 'brake',
    },
    {
      title: 'BUILD YOUR MOMENTUM',
      hint: 'Hold GAS, line up a rival, and drive into their side. There are no built-in abilities: speed and positioning make the hit.',
      kind: 'gas',
    },
  ],

  TILT_GAUNTLET: [
    {
      title: 'LEVEL THE TRAY',
      hint: 'Hold the phone comfortably and use Level to set neutral. Slide left and right here to practice steering.',
      kind: 'steer',
    },
    {
      title: 'CLEAR AN OBSTACLE',
      hint: 'Tilt forward to roll down the course. Tap HOP to jump while grounded.',
      kind: 'hop',
    },
  ],
  SMASH_COURT: [
    { title: 'START YOUR SERVE', hint: 'Toss the ball, then time your swing as it drops.', kind: 'toss' },
    {
      title: 'RETURN THE BALL',
      hint: 'Swing your phone or tap SWING as the ball reaches your racket.',
      kind: 'swing',
    },
    { title: 'REACH A WIDE SHOT', hint: 'Tap DIVE to stretch for a ball outside your reach.', kind: 'dive' },
  ],
  BOWLING_CLUB: [
    {
      title: 'LINE UP THE BALL',
      hint: 'Move your starting position and aim down the lane. Slide to both sides.',
      kind: 'steer',
    },
    {
      title: 'ROLL DOWN THE LANE',
      hint: 'Hold BOWL during your backswing, then swing forward for automatic release. Practice holding the button here.',
      kind: 'roll',
    },
  ],
  ARCHERY_GROVE: [
    {
      title: 'LINE UP THE TARGET',
      hint: 'In play, calibrate and tilt to aim. Slide both ways here to practice lining up your sight.',
      kind: 'steer',
    },
    {
      title: 'DRAW AND RELEASE',
      hint: 'Hold to draw the bow, steady your aim, then release to shoot.',
      kind: 'draw',
    },
  ],
};
export interface TutorialState {
  gameId: string;
  revision: number;
  players: { id: string; name: string; step: number; ready: boolean }[];
  allReady: boolean;
}
