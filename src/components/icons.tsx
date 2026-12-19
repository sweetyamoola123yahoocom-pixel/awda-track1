import Svg, { Circle, Path } from 'react-native-svg';

type IconProps = { size?: number; color: string };

export function GearIcon({ size = 24, color }: IconProps) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Path
        d="M10.3 2.6h3.4l.5 2.4c.6.2 1.2.5 1.7.9l2.3-.8 1.7 2.9-1.8 1.6c.1.6.1 1.3 0 1.9l1.8 1.6-1.7 2.9-2.3-.8c-.5.4-1.1.7-1.7.9l-.5 2.4h-3.4l-.5-2.4c-.6-.2-1.2-.5-1.7-.9l-2.3.8-1.7-2.9 1.8-1.6a6 6 0 0 1 0-1.9L4.1 8l1.7-2.9 2.3.8c.5-.4 1.1-.7 1.7-.9l.5-2.4Z"
        stroke={color}
        strokeWidth={2}
        strokeLinejoin="round"
      />
      <Circle cx={12} cy={12} r={3} stroke={color} strokeWidth={2} />
    </Svg>
  );
}

export function LocateIcon({ size = 24, color }: IconProps) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Circle cx={12} cy={12} r={6.5} stroke={color} strokeWidth={2.4} />
      <Circle cx={12} cy={12} r={2.4} fill={color} />
      <Path d="M12 1.5V5M12 19v3.5M1.5 12H5M19 12h3.5" stroke={color} strokeWidth={2.4} strokeLinecap="round" />
    </Svg>
  );
}

export function StarIcon({ size = 24, color }: IconProps) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24">
      <Path
        d="M12 2.5l2.9 6 6.6.8-4.9 4.5 1.3 6.6L12 17.1l-5.9 3.3 1.3-6.6L2.5 9.3l6.6-.8z"
        fill={color}
        strokeLinejoin="round"
      />
    </Svg>
  );
}

export function CheckIcon({ size = 24, color }: IconProps) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Path d="M5 12.5l4.5 4.5L19 7.5" stroke={color} strokeWidth={3.2} strokeLinecap="round" strokeLinejoin="round" />
    </Svg>
  );
}

export function PawIcon({ size = 24, color }: IconProps) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill={color}>
      <Path d="M12 12.5c-3.2 0-6 3.4-6 5.9 0 1.7 1.3 2.6 2.9 2.6 1.2 0 2-.6 3.1-.6s1.9.6 3.1.6c1.6 0 2.9-.9 2.9-2.6 0-2.5-2.8-5.9-6-5.9z" />
      <Circle cx={5} cy={10} r={2.3} />
      <Circle cx={9} cy={5.8} r={2.4} />
      <Circle cx={15} cy={5.8} r={2.4} />
      <Circle cx={19} cy={10} r={2.3} />
    </Svg>
  );
}

export function CompassIcon({ size = 24, color }: IconProps) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Circle cx={12} cy={12} r={9.5} stroke={color} strokeWidth={2.4} />
      <Path d="M15.8 8.2l-2.2 5.4-5.4 2.2 2.2-5.4z" fill={color} />
    </Svg>
  );
}

export function CloseIcon({ size = 24, color }: IconProps) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Path d="M6 6l12 12M18 6L6 18" stroke={color} strokeWidth={3} strokeLinecap="round" />
    </Svg>
  );
}

/** Points "back": left in English, right in Arabic. */
export function BackIcon({ size = 24, color, rtl }: IconProps & { rtl: boolean }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none" style={{ transform: [{ scaleX: rtl ? -1 : 1 }] }}>
      <Path d="M15 5l-7 7 7 7" stroke={color} strokeWidth={3} strokeLinecap="round" strokeLinejoin="round" />
    </Svg>
  );
}
