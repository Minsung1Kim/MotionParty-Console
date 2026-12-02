export const FISHING_WATER = Object.freeze({
  minX: -21,
  maxX: 21,
  minZ: 0,
  maxZ: 38,
  surfaceY: -0.35,
});
export const CAST_MIN = 4,
  CAST_MAX = 34,
  CHARGE_SPEED = 14;
export const clamp = (value: number, min: number, max: number) =>
  Math.max(min, Math.min(max, Number.isFinite(value) ? value : min));
// Aim moves laterally; distance is measured from the pier along the casting lane.
export function castLanding(
  pierX: number,
  pierZ: number,
  aim: number,
  power: number,
) {
  const distance = CAST_MIN + clamp(power, 0, 1) * (CAST_MAX - CAST_MIN);
  return {
    x: clamp(pierX + clamp(aim / 0.6, -1, 1) * 18, -19, 19),
    z: clamp(pierZ + distance, 3, 35),
    distance,
  };
}
export const HABITATS = [
  {
    id: "reeds",
    name: "DOCKSIDE REEDS",
    minZ: 4,
    maxZ: 10,
    minX: -19,
    maxX: 19,
    color: "#71C98D",
  },
  {
    id: "cover",
    name: "BOULDER COVE",
    minZ: 12,
    maxZ: 22,
    minX: -19,
    maxX: 0,
    color: "#34B9B7",
  },
  {
    id: "lilies",
    name: "LILY POCKETS",
    minZ: 14,
    maxZ: 24,
    minX: 0,
    maxX: 19,
    color: "#16A888",
  },
  {
    id: "deep",
    name: "AZURE TRENCH",
    minZ: 25,
    maxZ: 34,
    minX: -19,
    maxX: 19,
    color: "#1678AB",
  },
] as const;
