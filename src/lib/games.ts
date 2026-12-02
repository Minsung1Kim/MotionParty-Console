import type { ArcadeIconName } from '@/components/ui/ArcadeIcon';

export interface GameCartridge {
  id: string;
  victoryLabel: string;
  title: string;
  subtitle: string;
  tagline: string;
  themeColor: string;
  accentColor: string;
  active: boolean; // true = playable, false = coming soon
  iconName: ArcadeIconName;
  minPlayers: number;
  maxPlayers: number;
}

export const GAME_CARTRIDGES: Record<string, GameCartridge> = {
  SMASH_COURT: {
    id:'SMASH_COURT',title:'SMASH COURT',subtitle:'MOTION RACKET TENNIS',victoryLabel:'COURT CHAMPION',
    tagline:'Toss high, swing through the ball and paint the sidelines.',
    themeColor:'#9D00FF',accentColor:'#FFD600',active:true,iconName:'award',minPlayers:1,maxPlayers:4,
  },
  TILT_GAUNTLET: {
    id:'TILT_GAUNTLET',title:'FALL BALLS',subtitle:'BALANCE & ROLL',victoryLabel:'CROWN RUNNER',
    tagline:'Balance across sky bridges, dodge the hammers and roll into the crown.',
    themeColor:'#FFD600',accentColor:'#00C2FF',active:true,iconName:'trophy',minPlayers:1,maxPlayers:8,
  },
  ARCHERY_GROVE: {
    id:'ARCHERY_GROVE',victoryLabel:'GROVE CHAMPION',title:'ARCHERY GROVE',subtitle:'TILT & DRAW ARCHERY',
    tagline:'Take aim together. Nine arrows, three distances, one woodland crown.',
    themeColor:'#B9E879',accentColor:'#00C2FF',active:true,iconName:'archery',minPlayers:1,maxPlayers:8,
  },
  BOWLING_CLUB: {
    id:'BOWLING_CLUB',victoryLabel:'CLUB CHAMPION',title:'BOWLING CLUB',
    subtitle:'MOTION BOWLING',tagline:'Swing, release, and chase the perfect game together.',
    themeColor:'#FF1493',accentColor:'#FFD600',active:true,iconName:'bowling',minPlayers:1,maxPlayers:8,
  },
  DRIFT_GP: {
    id: 'DRIFT_GP', victoryLabel:'CHECKERED FLAG / GRAND PRIX',
    title: 'DRIFT GP',
    subtitle: 'ARCADE KART RACING',
    tagline: 'Charge a mini-turbo, grab an item, and take the flag in three laps.',
    themeColor: '#FF4D00', // Arcade Blaze Orange
    accentColor: '#FFD600', // Trophy Yellow
    active: true,
    iconName: 'car',
    minPlayers: 1,
    maxPlayers: 8,
  },
  BASS_DERBY: {
    id: 'BASS_DERBY', victoryLabel:'PRIZE CATCH / WEIGH-IN',
    title: 'BASS DERBY',
    subtitle: 'MOTION FISHING DERBY',
    tagline: 'Flick your phone like a rod, reel in legendary monsters & steal catches',
    themeColor: '#00C2FF', // Sky Cyan
    accentColor: '#00E676', // Neon Green
    active: true,
    iconName: 'fish',
    minPlayers: 1,
    maxPlayers: 8,
  },
  PARTY_TOURNEY: {
    id: 'PARTY_TOURNEY', victoryLabel:'PARTY CHAMPION',
    title: 'PARTY NIGHT TOURNEY',
    subtitle: '3-GAME GAUNTLET',
    tagline: '3-Round Championship: Drift GP + Bass Derby + Sumo Island',
    themeColor: '#FFD600', // Electric Yellow
    accentColor: '#FF4D00', // Blaze Orange
    active: true,
    iconName: 'trophy',
    minPlayers: 1,
    maxPlayers: 8,
  },
  SUMO_ISLAND: {
    id: 'SUMO_ISLAND', victoryLabel:'LAST KART / ARENA CHAMPION',
    title: 'SUMO ISLAND',
    subtitle: 'VEHICULAR BUMPER DERBY',
    tagline: 'Ram rivals off a shrinking tropical island platform into the ocean',
    themeColor: '#00E676', // Neon Green
    accentColor: '#FF1493', // Hot Pink
    active: true,
    iconName: 'shield',
    minPlayers: 1,
    maxPlayers: 8,
  },
};

export const CARTRIDGE_LIST = Object.values(GAME_CARTRIDGES);

const matureEditions: Record<string,[string,string]> = {
  DRIFT_GP:['Blood Circuit','Drift to aim the roof gun. Wreck a rival and race for payback.'],
  BASS_DERBY:['Bloodwater Derby','Cast into the feeding grounds and follow the blood slick when a monster bites.'],
  SUMO_ISLAND:['Slaughter Ring','Shove the other drivers off the butcher’s block into the crimson tide.'],
  BOWLING_CLUB:['Skull Alley','Roll through a rack of skulls. Watch the pin deck bleed when they fall.'],
  ARCHERY_GROVE:['Deadeye Grove','Put an arrow through the skull target and leave your mark on the rings.'],
  PARTY_TOURNEY:['Last Rites Tour','Race Blood Circuit, fish Bloodwater Derby, and finish in the Slaughter Ring.']
};
export function roomCartridge(id:string,mature:boolean) {
  const game=GAME_CARTRIDGES[id], edition=matureEditions[id];
  return mature && game && edition ? {...game,subtitle:edition[0].toUpperCase(),tagline:edition[1]} : game;
}
