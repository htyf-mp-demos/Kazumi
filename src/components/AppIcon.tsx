import Svg, { Circle, Path } from 'react-native-svg';

import { colors } from '@/theme/colors';

export type AppIconName =
  | 'back'
  | 'calendar'
  | 'collection'
  | 'history'
  | 'fullscreen'
  | 'pause'
  | 'play'
  | 'profile'
  | 'forward'
  | 'rewind'
  | 'search'
  | 'sparkles';

type AppIconProps = {
  name: AppIconName;
  size?: number;
  color?: string;
};

export function AppIcon({
  name,
  size = 22,
  color = colors.textSecondary,
}: AppIconProps) {
  const common = {
    fill: 'none',
    stroke: color,
    strokeWidth: 1.9,
    strokeLinecap: 'round' as const,
    strokeLinejoin: 'round' as const,
  };

  return (
    <Svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      accessibilityElementsHidden
    >
      {name === 'back' ? <Path d="M15 18l-6-6 6-6" {...common} /> : null}
      {name === 'search' ? (
        <>
          <Circle cx="10.8" cy="10.8" r="6.3" {...common} />
          <Path d="M15.5 15.5L20 20" {...common} />
        </>
      ) : null}
      {name === 'history' ? (
        <>
          <Path d="M4.2 8.2A8 8 0 1 1 4 15" {...common} />
          <Path d="M4 4v4.5h4.5M12 7.8v4.6l3 1.8" {...common} />
        </>
      ) : null}
      {name === 'sparkles' ? (
        <>
          <Path
            d="M12 3l1.3 3.7L17 8l-3.7 1.3L12 13l-1.3-3.7L7 8l3.7-1.3L12 3z"
            {...common}
          />
          <Path
            d="M18.5 13.5l.7 2.1 2.1.7-2.1.7-.7 2.1-.7-2.1-2.1-.7 2.1-.7.7-2.1zM5.5 14l.8 2.3 2.2.7-2.2.8L5.5 20l-.8-2.2-2.2-.8 2.2-.7.8-2.3z"
            {...common}
          />
        </>
      ) : null}
      {name === 'calendar' ? (
        <>
          <Path
            d="M5 5.5h14a1 1 0 0 1 1 1V20H4V6.5a1 1 0 0 1 1-1zM8 3v5M16 3v5M4 10h16"
            {...common}
          />
          <Path d="M8 14h2M14 14h2M8 17h2" {...common} />
        </>
      ) : null}
      {name === 'collection' ? (
        <>
          <Path d="M5 4h14v16H5zM9 4v16" {...common} />
          <Path d="M13 8h3M13 12h3" {...common} />
        </>
      ) : null}
      {name === 'profile' ? (
        <>
          <Circle cx="12" cy="8" r="3.5" {...common} />
          <Path d="M5.5 20c.7-3.5 3-5.3 6.5-5.3s5.8 1.8 6.5 5.3" {...common} />
        </>
      ) : null}
      {name === 'play' ? <Path d="M8 5.5v13l10-6.5L8 5.5z" {...common} /> : null}
      {name === 'pause' ? (
        <Path d="M8 5v14M16 5v14" {...common} />
      ) : null}
      {name === 'rewind' ? (
        <>
          <Path d="M6 8H3V5M3.5 8A8 8 0 1 1 4 17" {...common} />
          <Path d="M9.5 10v5M13 10h2v5h-2z" {...common} />
        </>
      ) : null}
      {name === 'forward' ? (
        <>
          <Path d="M18 8h3V5M20.5 8A8 8 0 1 0 20 17" {...common} />
          <Path d="M9.5 10v5M13 10h2v5h-2z" {...common} />
        </>
      ) : null}
      {name === 'fullscreen' ? (
        <Path d="M8 4H4v4M16 4h4v4M20 16v4h-4M4 16v4h4" {...common} />
      ) : null}
    </Svg>
  );
}
