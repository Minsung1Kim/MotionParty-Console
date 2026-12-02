export const AVATAR_STYLES = ['RALLY', 'SURF', 'PILOT', 'SCOUT'] as const;
export const CELEBRATIONS = ['SPIN', 'HOP', 'SWAY'] as const;
export interface PlayerProfile { avatar: number; celebration: typeof CELEBRATIONS[number] }
export function sanitizeProfile(value: unknown): PlayerProfile {
  const p = value as Partial<PlayerProfile> | null;
  return {avatar: Number.isInteger(p?.avatar) && p!.avatar! >= 0 && p!.avatar! < 4 ? p!.avatar! : 0,
    celebration: CELEBRATIONS.includes(p?.celebration as PlayerProfile['celebration']) ? p!.celebration! : 'SPIN'};
}
