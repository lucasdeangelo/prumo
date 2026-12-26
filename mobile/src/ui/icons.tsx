// Icons from the design system ("04 Fundamentos · Ícones · traço 1.6 · 24px"), same paths as the web.
import { memo } from "react";
import Svg, { Circle, Path, Rect } from "react-native-svg";

import { colors } from "./theme";

type IconProps = { size?: number; color?: string; strokeWidth?: number };

function make(children: React.ReactNode) {
  return memo(function Icon({ size = 24, color = colors.foreground, strokeWidth = 1.6 }: IconProps) {
    return (
      <Svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth={strokeWidth} strokeLinecap="round" strokeLinejoin="round">
        {children}
      </Svg>
    );
  });
}

export const HomeIcon = make(<Path d="M4 11l8-6 8 6v8a1 1 0 0 1-1 1h-4v-6H9v6H5a1 1 0 0 1-1-1z" />);
export const CalendarIcon = make(<><Rect x="4" y="5" width="16" height="15" rx="2.5" /><Path d="M4 10h16M9 3v4M15 3v4" /></>);
export const CardIcon = make(<><Rect x="3" y="5" width="18" height="14" rx="2.5" /><Path d="M3 10h18M7 15h4" /></>);
export const RepeatIcon = make(<><Path d="M17 3l3 3-3 3" /><Path d="M4 12v-2a4 4 0 0 1 4-4h12" /><Path d="M7 21l-3-3 3-3" /><Path d="M20 12v2a4 4 0 0 1-4 4H4" /></>);
export const SlidersIcon = make(<><Path d="M4 7h10M18 7h2M4 17h4M12 17h8" /><Circle cx="16" cy="7" r="2" /><Circle cx="10" cy="17" r="2" /></>);
export const FlagIcon = make(<><Path d="M5 21V4" /><Path d="M5 4h12l-2.5 4L17 12H5" /></>);
export const PlaneIcon = make(<Path d="M3 14l7-2 4-8 2 1-2 7 6 1 1 2-7 1-3 5-2-1 1-4-6 1z" />);
export const PartyIcon = make(<><Path d="M4 20l5-14 9 9z" /><Path d="M14 4v2M19 9h2M17 6l1.5-1.5" /></>);
export const RouteIcon = make(<><Circle cx="6" cy="18" r="2" /><Circle cx="18" cy="6" r="2" /><Path d="M8 18h6a3 3 0 0 0 0-6h-4a3 3 0 0 1 0-6h6" /></>);
export const PinIcon = make(<><Path d="M12 21s7-6.2 7-11.5A7 7 0 0 0 5 9.5C5 14.8 12 21 12 21z" /><Circle cx="12" cy="9.5" r="2.5" /></>);
export const ClipIcon = make(<Path d="M20 11l-8.5 8.5a5 5 0 0 1-7-7L13 4a3.5 3.5 0 0 1 5 5l-8.5 8.5a2 2 0 0 1-3-3L14 7" />);
export const CameraIcon = make(<><Path d="M4 8h3l2-3h6l2 3h3v11H4z" /><Circle cx="12" cy="13" r="3.5" /></>);
export const PeopleIcon = make(<><Circle cx="9" cy="9" r="3.5" /><Circle cx="16" cy="10" r="2.8" /><Path d="M3 19c.8-3 3.2-4.5 6-4.5s5.2 1.5 6 4.5" /><Path d="M15 14.6c2.6-.2 4.6 1.2 5.5 3.9" /></>);
export const PencilIcon = make(<><Path d="M4 20l1-4L16.5 4.5a2.1 2.1 0 0 1 3 3L8 19z" /><Path d="M14.5 6.5l3 3" /></>);
export const PlusIcon = make(<Path d="M12 5v14M5 12h14" />);
export const BagIcon = make(<><Path d="M5 8h14l-1.2 11.1a1 1 0 0 1-1 .9H7.2a1 1 0 0 1-1-.9z" /><Path d="M9 10V7a3 3 0 0 1 6 0v3" /></>);
export const ListIcon = make(<><Path d="M9 6h11M9 12h11M9 18h11" /><Circle cx="4.5" cy="6" r="1" /><Circle cx="4.5" cy="12" r="1" /><Circle cx="4.5" cy="18" r="1" /></>);
export const TrendIcon = make(<><Path d="M3 17l6-6 4 4 8-8" /><Path d="M15 7h6v6" /></>);
export const TargetIcon = make(<><Circle cx="12" cy="12" r="8" /><Circle cx="12" cy="12" r="3.5" /></>);
export const LinkIcon = make(<><Path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1" /><Path d="M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1" /></>);
export const GearIcon = make(<><Circle cx="12" cy="12" r="3" /><Path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z" /></>);
export const WalletIcon = make(<><Rect x="3" y="6" width="18" height="13" rx="2.5" /><Path d="M3 10h18" /><Circle cx="16.5" cy="14.5" r="1" /></>);
export const BankIcon = make(<Path d="M3 10l9-6 9 6M5 10v8M9.5 10v8M14.5 10v8M19 10v8M3 20h18" />);
export const ChatIcon = make(<Path d="M4 19l1.3-3.9A8 8 0 1 1 8.9 18.7z" />);
export const TagIcon = make(<><Path d="M3 12V4h8l9 9-8 8z" /><Circle cx="7.5" cy="8.5" r="1.2" /></>);
export const UploadIcon = make(<><Path d="M12 16V4M7 9l5-5 5 5" /><Path d="M4 16v3a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-3" /></>);
export const FileIcon = make(<><Path d="M14 3H6a1 1 0 0 0-1 1v16a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1V8z" /><Path d="M14 3v5h5M9 13h6M9 17h4" /></>);
export const DownloadIcon = make(<Path d="M12 4v11M7 10l5 5 5-5M5 20h14" />);
export const SparkIcon = make(<Path d="M12 4l1.6 4.4L18 10l-4.4 1.6L12 16l-1.6-4.4L6 10l4.4-1.6z" />);
export const ChevronRightIcon = make(<Path d="M9 5l7 7-7 7" />);
export const ChevronLeftIcon = make(<Path d="M15 5l-7 7 7 7" />);
export const SignOutIcon = make(<Path d="M15 4h4v16h-4M10 8l-4 4 4 4M6 12h10" />);
export const XIcon = make(<Path d="M6 6l12 12M18 6L6 18" />);
export const TrashIcon = make(<Path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3" />);
export const MessageIcon = make(<Path d="M21 11.5a8.4 8.4 0 0 1-12.4 7.4L3 21l2.1-5.6A8.4 8.4 0 1 1 21 11.5z" />);
export const CheckIcon = make(<Path d="M5 12l5 5 9-10" />);

/** Visibility badge icons (12px, stroke 2). */
export const LockIcon = make(<><Rect x="5" y="11" width="14" height="9" rx="2" /><Path d="M8 11V8a4 4 0 0 1 8 0v3" /></>);
export const TotalsIcon = make(<Path d="M5 12h14M5 7h14M5 17h8" />);
export const GiftIcon = make(<><Rect x="4" y="9" width="16" height="11" rx="1.5" /><Path d="M12 9v11M4 13h16M12 9c-2-4-6-3-5 0M12 9c2-4 6-3 5 0" /></>);
export const EyeIcon = make(<><Path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z" /><Circle cx="12" cy="12" r="3" /></>);
export const EyeOffIcon = make(<><Path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z" /><Circle cx="12" cy="12" r="3" /><Path d="M4 4l16 16" /></>);

/** The Prumo symbol ("F · Rumo corrigido"): a path that wavers and ends straight, pointing up. */
export const PRUMO_PATH = "M20 60c0-12 24-12 24-24 0-8-12-6-12-16V8";
export const PRUMO_HEAD = "M24 15l8-8 8 8";

export function PrumoSymbol({ height = 32, color = colors.primary, strokeWidth = 4.5 }: { height?: number; color?: string; strokeWidth?: number }) {
  return (
    <Svg width={height} height={height} viewBox="0 0 64 64" fill="none">
      <Path d={PRUMO_PATH} stroke={color} strokeWidth={strokeWidth} strokeLinecap="round" strokeLinejoin="round" />
      <Path d={PRUMO_HEAD} stroke={color} strokeWidth={strokeWidth} strokeLinecap="round" strokeLinejoin="round" />
    </Svg>
  );
}
