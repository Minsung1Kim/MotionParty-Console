import { ArcadeIcon } from './ArcadeIcon';
import { GAME_CARTRIDGES } from '@/lib/games';

export function ConsoleBrand() {
  return (
    <span className="console-brand">
      <span className="brand-mark" aria-hidden="true"><ArcadeIcon name="gamepad" size={24} /></span>
      <span>Motion<span>Party</span></span>
    </span>
  );
}

const games = ['DRIFT_GP', 'BASS_DERBY', 'SUMO_ISLAND', 'BOWLING_CLUB', 'ARCHERY_GROVE', 'TILT_GAUNTLET','SMASH_COURT'];
const shortNames: Record<string, string> = {
  DRIFT_GP: 'Drift', BASS_DERBY: 'Bass', SUMO_ISLAND: 'Sumo',
  SMASH_COURT: 'Tennis', TILT_GAUNTLET: 'Fall Balls', BOWLING_CLUB: 'Bowling', ARCHERY_GROVE: 'Archery', PARTY_TOURNEY: 'Tourney',
};

export function CartridgeTray({ compact = false, onLaunch }: { compact?: boolean; onLaunch: (id: string) => void }) {
  return (
    <nav className={compact ? 'cartridge-tray compact' : 'cartridge-tray'} aria-label="Launch a game">
      {(compact ? games : [...games, 'PARTY_TOURNEY']).map(id => {
        const game = GAME_CARTRIDGES[id];
        return (
          <button type="button" key={id} aria-label={'Launch ' + game.title} onClick={() => onLaunch(id)}>
            <span className="cart-symbol" style={{ backgroundColor: game.themeColor }}><ArcadeIcon name={game.iconName} size={20} /></span>
            <strong>{compact || id === 'PARTY_TOURNEY' ? shortNames[id].toUpperCase() : game.title}</strong>
          </button>
        );
      })}
    </nav>
  );
}
