import React from 'react';
import Svg, { Path } from 'react-native-svg';
import { StyleProp, ViewStyle } from 'react-native';

export type TablerIconName =
  | 'address-book' | 'adjustments' | 'arrow-down-left' | 'arrow-left' | 'arrow-left-right' | 'arrow-up-right' | 'arrows-split' | 'bell' | 'bolt' | 'building-bank'
  | 'calendar-event' | 'car' | 'chart-pie' | 'check' | 'chevron-left' | 'chevron-right'
  | 'coin' | 'device-gamepad-2' | 'device-mobile' | 'filter' | 'home' | 'language' | 'moneybag' | 'pizza'
  | 'pig-money' | 'plus' | 'receipt' | 'search' | 'shield-check' | 'tag' | 'tools-kitchen-2' | 'train' | 'user' | 'users' | 'wallet' | 'x';

const paths: Record<TablerIconName, string[]> = {
  'address-book': [
    'M20 6v12a2 2 0 0 1 -2 2h-10a2 2 0 0 1 -2 -2v-12a2 2 0 0 1 2 -2h10a2 2 0 0 1 2 2',
    'M11 10a2 2 0 1 0 4 0a2 2 0 0 0 -4 0',
    'M10 16h6',
    'M4 8h3',
    'M4 12h3',
    'M4 16h3',
  ],
  adjustments: [
    'M4 10a2 2 0 1 0 4 0a2 2 0 0 0 -4 0', 'M6 4v4', 'M6 12v8',
    'M10 16a2 2 0 1 0 4 0a2 2 0 0 0 -4 0', 'M12 4v10', 'M12 18v2',
    'M16 7a2 2 0 1 0 4 0a2 2 0 0 0 -4 0', 'M18 4v1', 'M18 9v11',
  ],
  'arrow-left': ['M5 12l14 0', 'M5 12l6 6', 'M5 12l6 -6'],
  'arrow-down-left': ['M17 7l-10 10', 'M7 7v10h10'],
  'arrow-left-right': [
    'M17 3l4 4l-4 4', 'M3 7h18', 'M7 13l-4 4l4 4', 'M21 17H3',
  ],
  'arrow-up-right': ['M7 7h10v10', 'M7 17L17 7'],
  'arrows-split': [
    'M21 17h-8l-3.5 -5h-6.5',
    'M21 7h-8l-3.5 5',
    'M18 10l3 -3l-3 -3',
    'M18 20l3 -3l-3 -3',
  ],
  bell: [
    'M10 5a2 2 0 1 1 4 0a7 7 0 0 1 4 6v3a4 4 0 0 0 2 3h-16a4 4 0 0 0 2 -3v-3a7 7 0 0 1 4 -6',
    'M9 17v1a3 3 0 0 0 6 0v-1',
  ],
  bolt: ['M13 3l0 7l6 0l-8 11l0 -7l-6 0l8 -11'],
  'building-bank': [
    'M3 21l18 0', 'M3 10l18 0', 'M5 6l7 -3l7 3', 'M4 10l0 11', 'M20 10l0 11',
    'M8 14l0 3', 'M12 14l0 3', 'M16 14l0 3',
  ],
  'calendar-event': [
    'M4 7a2 2 0 0 1 2 -2h12a2 2 0 0 1 2 2v12a2 2 0 0 1 -2 2h-12a2 2 0 0 1 -2 -2l0 -12',
    'M16 3l0 4', 'M8 3l0 4', 'M4 11l16 0', 'M8 15h2v2h-2l0 -2',
  ],
  car: [
    'M5 17a2 2 0 1 0 4 0a2 2 0 1 0 -4 0', 'M15 17a2 2 0 1 0 4 0a2 2 0 1 0 -4 0',
    'M5 17h-2v-6l2 -5h9l4 5h1a2 2 0 0 1 2 2v4h-2m-4 0h-6m-6 -6h15m-6 0v-5',
  ],
  'chart-pie': [
    'M10 3.2a9 9 0 1 0 10.8 10.8a1 1 0 0 0 -1 -1h-6.8a2 2 0 0 1 -2 -2v-7a.9 .9 0 0 0 -1 -.8',
    'M15 3.5a9 9 0 0 1 5.5 5.5h-4.5a1 1 0 0 1 -1 -1v-4.5',
  ],
  check: ['M5 12l5 5l10 -10'],
  'chevron-left': ['M15 6l-6 6l6 6'],
  'chevron-right': ['M9 6l6 6l-6 6'],
  coin: [
    'M3 12a9 9 0 1 0 18 0a9 9 0 1 0 -18 0',
    'M14.8 9a2 2 0 0 0 -1.8 -1h-2a2 2 0 1 0 0 4h2a2 2 0 1 1 0 4h-2a2 2 0 0 1 -1.8 -1',
    'M12 7v10',
  ],
  'device-gamepad-2': [
    'M12 5h3.5a5 5 0 0 1 0 10h-5.5l-4.015 4.227a2.3 2.3 0 0 1 -3.923 -2.035l1.634 -8.173a5 5 0 0 1 4.904 -4.019h3.4',
    'M14 15l4.07 4.284a2.3 2.3 0 0 0 3.925 -2.023l-1.6 -8.232',
    'M8 9v2', 'M7 10h2', 'M14 10h2',
  ],
  'device-mobile': [
    'M6 5a2 2 0 0 1 2 -2h8a2 2 0 0 1 2 2v14a2 2 0 0 1 -2 2h-8a2 2 0 0 1 -2 -2v-14',
    'M11 4h2',
    'M12 17v.01',
  ],
  filter: ['M4 4h16v2.172a2 2 0 0 1 -.586 1.414l-4.414 4.414v7l-6 2v-8.5l-4.48 -4.928a2 2 0 0 1 -.52 -1.345v-2.227'],
  home: [
    'M5 12l-2 0l9 -9l9 9l-2 0', 'M5 12v7a2 2 0 0 0 2 2h10a2 2 0 0 0 2 -2v-7',
    'M9 21v-6a2 2 0 0 1 2 -2h2a2 2 0 0 1 2 2v6',
  ],
  language: [
    'M9 6.371c0 4.418 -2.239 6.629 -5 6.629', 'M4 6.371h7', 'M5 9c0 2.144 2.252 3.908 6 4',
    'M12 20l4 -9l4 9', 'M19.1 18h-6.2', 'M6.694 3l.793 .582',
  ],
  moneybag: [
    'M9.5 3h5a1.5 1.5 0 0 1 1.5 1.5a3.5 3.5 0 0 1 -3.5 3.5h-1a3.5 3.5 0 0 1 -3.5 -3.5a1.5 1.5 0 0 1 1.5 -1.5',
    'M4 17v-1a8 8 0 1 1 16 0v1a4 4 0 0 1 -4 4h-8a4 4 0 0 1 -4 -4',
  ],
  pizza: [
    'M12 21.5c-3.04 0-5.952-.714-8.5-1.983L12 3l8.5 16.517A19.1 19.1 0 0 1 12 21.5',
    'M5.38 15.866a14.94 14.94 0 0 0 6.815 1.634a14.94 14.94 0 0 0 6.502-1.479',
    'M13 11.01V11m-2 3v-.01',
  ],
  'pig-money': [
    'M15 11v.01', 'M5.173 8.378a3 3 0 1 1 4.656 -1.377',
    'M16 4v3.803a6.019 6.019 0 0 1 2.658 3.197h1.341a1 1 0 0 1 1 1v2a1 1 0 0 1 -1 1h-1.342c-.336 .95 -.907 1.8 -1.658 2.473v2.027a1.5 1.5 0 0 1 -3 0v-.583a6.04 6.04 0 0 1 -1 .083h-4a6.04 6.04 0 0 1 -1 -.083v.583a1.5 1.5 0 0 1 -3 0v-2l0 -.027a6 6 0 0 1 4 -10.473h2.5l4.5 -3',
  ],
  plus: ['M12 5l0 14', 'M5 12l14 0'],
  receipt: ['M5 21v-16a2 2 0 0 1 2 -2h10a2 2 0 0 1 2 2v16l-3 -2l-2 2l-2 -2l-2 2l-2 -2l-3 2m4 -14h6m-6 4h6m-2 4h2'],
  search: ['M3 10a7 7 0 1 0 14 0a7 7 0 1 0 -14 0', 'M21 21l-6 -6'],
  'shield-check': [
    'M11.46 20.846a12 12 0 0 1 -7.96 -14.846a12 12 0 0 0 8.5 -3a12 12 0 0 0 8.5 3a12 12 0 0 1 -.09 7.06',
    'M15 19l2 2l4 -4',
  ],
  tag: [
    'M7.5 7.5a1 1 0 1 0 2 0a1 1 0 1 0 -2 0',
    'M3 6v5.172a2 2 0 0 0 .586 1.414l7.71 7.71a2.41 2.41 0 0 0 3.408 0l5.592 -5.592a2.41 2.41 0 0 0 0 -3.408l-7.71 -7.71a2 2 0 0 0 -1.414 -.586h-5.172a2 2 0 0 0 -2 2',
  ],
  'tools-kitchen-2': ['M19 3v12h-5c-.023 -3.681 .184 -7.406 5 -12m0 12v6h-1v-3m-10 -14v17m-3 -17v3a3 3 0 1 0 6 0v-3'],
  train: ['M21 13c0 -3.87 -3.37 -7 -10 -7h-8', 'M3 15h16a2 2 0 0 0 2 -2', 'M3 6v5h17.5', 'M3 11v4', 'M8 11v-5', 'M13 11v-4.5', 'M3 19h18'],
  user: ['M8 7a4 4 0 1 0 8 0a4 4 0 0 0 -8 0', 'M6 21v-2a4 4 0 0 1 4 -4h4a4 4 0 0 1 4 4v2'],
  users: [
    'M5 7a4 4 0 1 0 8 0a4 4 0 0 0 -8 0',
    'M3 21v-2a4 4 0 0 1 4 -4h4a4 4 0 0 1 4 4v2',
    'M16 3.13a4 4 0 0 1 0 7.75',
    'M21 21v-2a4 4 0 0 0 -3 -3.85',
  ],
  wallet: ['M17 8v-3a1 1 0 0 0 -1 -1h-10a2 2 0 0 0 0 4h12a1 1 0 0 1 1 1v3m0 4v3a1 1 0 0 1 -1 1h-12a2 2 0 0 1 -2 -2v-12', 'M20 12v4h-4a2 2 0 0 1 0 -4h4'],
  x: ['M18 6l-12 12', 'M6 6l12 12'],
};

/** Returns whether a value is a supported `TablerIconName`. */
export function isTablerIconName(name: unknown): name is TablerIconName {
  return typeof name === 'string' && Object.prototype.hasOwnProperty.call(paths, name);
}

export function TablerIcon({
  name,
  size = 24,
  color = '#ffffff',
  stroke = 2,
  fill = 'none',
  style,
}: {
  name: TablerIconName;
  size?: number;
  color?: string;
  stroke?: number;
  fill?: string;
  style?: StyleProp<ViewStyle>;
}) {
  const resolvedName: TablerIconName = isTablerIconName(name) ? name : 'receipt';
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill={fill} style={style}>
      {paths[resolvedName].map((d, index) => (
        <Path
          key={`${resolvedName}-${index}`}
          d={d}
          fill={fill}
          stroke={color}
          strokeWidth={stroke}
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      ))}
    </Svg>
  );
}
