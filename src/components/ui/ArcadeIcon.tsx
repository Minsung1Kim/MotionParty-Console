import {
  Target,
  AlertTriangle,
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  Award,
  Bot,
  Camera,
  Car,
  CheckCircle2,
  Compass,
  Crown,
  Eye,
  Fish,
  Flag,
  Flame,
  Gauge,
  House,
  Medal,
  Minus,
  Move,
  Pin,
  Play,
  Plus,
  Radio,
  RotateCcw,
  Settings,
  Shield,
  Smartphone,
  Smile,
  Gamepad2,
  Timer,
  TreePalm,
  Trophy,
  Tv,
  Unplug,
  Volume2,
  VolumeX,
  Waves,
  Wifi,
  Wind,
  X,
  Zap,
  type LucideProps,
} from 'lucide-react';

function BowlingIcon({size=24,...props}:LucideProps){return <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" {...props}><path d="M6 3c0-2 4-2 4 0 0 2-1 3-1 5 0 3 3 5 3 9 0 3-2 5-4 5s-4-2-4-5c0-4 3-6 3-9 0-2-1-3-1-5Z"/><path d="M6 10h4"/><circle cx="18" cy="17" r="5"/><path d="M17 14h.01M20 16h.01M17 17h.01" strokeLinecap="round"/></svg>;}
const icons = {
  'archery':Target,
  'bowling': BowlingIcon,
  'left': ArrowLeft,
  'right': ArrowRight,
  'up': ArrowUp,
  'down': ArrowDown,
  'bot': Bot,
  'camera': Camera,
  'car': Car,
  'crown': Crown,
  'fish': Fish,
  'gas': Gauge,
  'home': House,
  'plaza': TreePalm,
  'recovery': RotateCcw,
  'settings': Settings,
  'shield': Shield,
  'smartphone': Smartphone,
  'trophy': Trophy,
  'warning': AlertTriangle,
  'out': X,
  'wifi': Wifi,
  'wind': Wind,
  'zap': Zap,
  'waves': Waves,
  'line-break': Unplug,
  'tv': Tv,
  'volume-on': Volume2,
  'volume-x': VolumeX,
  'radio': Radio,
  'flag': Flag,
  'play': Play,
  'timer': Timer,
  'medal': Medal,
  'award': Award,
  'compass': Compass,
  'flame': Flame,
  'minus': Minus,
  'plus': Plus,
  'move': Move,
  'pin': Pin,
  'gamepad': Gamepad2,
  'check': CheckCircle2,
  'smile': Smile,
  'eye': Eye,
};

export type ArcadeIconName = keyof typeof icons;
type ArcadeIconProps = Omit<LucideProps, 'name'> & { name: ArcadeIconName };

/** Shared SVG glyphs for every screen; never delegates rendering to emoji fonts. */
export function ArcadeIcon({ name, size = '1em', className = '', ...props }: ArcadeIconProps) {
  const Icon = icons[name];
  return (
    <Icon
      size={size}
      strokeWidth={2.75}
      className={`inline-block shrink-0 align-[-0.125em] ${className}`}
      {...props}
      aria-hidden="true"
      focusable="false"
    />
  );
}
