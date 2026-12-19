import type { CSSProperties } from 'react'

// One outline icon set for the whole app: 24x24 grid, 2px rounded strokes, inherits the text colour.
const ICONS = {
  vault: 'M5 3h14a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2zM7 19v2M17 19v2M16 11a4 4 0 1 1-8 0 4 4 0 0 1 8 0zM12 7v2M12 13v2M8 11h2M14 11h2',
  sparkles: 'M12 3l1.9 5.6a2 2 0 0 0 1.3 1.3L21 12l-5.8 2.1a2 2 0 0 0-1.3 1.3L12 21l-1.9-5.6a2 2 0 0 0-1.3-1.3L3 12l5.8-2.1a2 2 0 0 0 1.3-1.3zM19 3v4M17 5h4',
  code: 'M8 7l-5 5 5 5M16 7l5 5-5 5M14 4l-4 16',
  crown: 'M3 7l4.5 4L12 4l4.5 7L21 7l-2 11H5zM5 21h14',
  bulb: 'M9 18h6M10 21h4M8.5 14.5A6 6 0 1 1 15.5 14.500c-.6.5-1 1.200-1 2v.5h-5v-.5c0-.8-.4-1.500-1-2z',
  copy: 'M10 9h9a1 1 0 0 1 1 1v10a1 1 0 0 1-1 1h-9a1 1 0 0 1-1-1V10a1 1 0 0 1 1-1zM5 15H4a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1h10a1 1 0 0 1 1 1v1',
  check: 'M4 12.500l5 5L20 6.500',
  lock: 'M6 11h12a1 1 0 0 1 1 1v8a1 1 0 0 1-1 1H6a1 1 0 0 1-1-1v-8a1 1 0 0 1 1-1zM8 11V7a4 4 0 0 1 8 0v4M12 15v2',
  shield: 'M12 3l8 3v5c0 5-3.400 8.500-8 10-4.600-1.500-8-5-8-10V6zM8.500 12l2.500 2.500 4.500-5',
  cloud: 'M7 19a5 5 0 0 1-.6-9.960A6.500 6.500 0 0 1 18.800 10.600 4.300 4.300 0 0 1 17.500 19z',
  offline: 'M3 3l18 18M6.500 9A5 5 0 0 0 7 19h10.500M10 5.400A6.500 6.500 0 0 1 18.800 10.600 4.300 4.300 0 0 1 20.800 17',
  search: 'M18 11a7 7 0 1 1-14 0 7 7 0 0 1 14 0zM16 16l5 5',
  zap: 'M13 2L4 14h7l-1 8 9-12h-7z',
  key: 'M12 15.500a4.500 4.500 0 1 1-9 0 4.500 4.500 0 0 1 9 0zM10.700 12.300L20 3M16 7l3 3',
  target: 'M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0zM17 12a5 5 0 1 1-10 0 5 5 0 0 1 10 0zM12 12h.01',
  warning: 'M12 4l9.500 16h-19zM12 10v4M12 17h.01',
  info: 'M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0zM12 11v5M12 8h.01',
  drive: 'M3 14h18M5.500 5h13L21 14v4a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1v-4zM7 16.500h.01M11 16.500h.01',
  box: 'M12 3l8.500 4.500v9L12 21l-8.500-4.500v-9zM3.500 7.500L12 12l8.500-4.500M12 12v9',
  eye: 'M2 12c2-4.500 5.700-7 10-7s8 2.500 10 7c-2 4.500-5.700 7-10 7s-8-2.500-10-7zM15 12a3 3 0 1 1-6 0 3 3 0 0 1 6 0z',
  eyeOff: 'M3 3l18 18M10 5.200c.7-.1 1.300-.2 2-.2 4.300 0 8 2.500 10 7a14 14 0 0 1-2.700 3.900M6.500 6.700A13 13 0 0 0 2 12c2 4.500 5.700 7 10 7 1.900 0 3.600-.5 5.100-1.300M10 10a3 3 0 0 0 4.100 4.100',
  chevron: 'M6 9l6 6 6-6',
  edit: 'M4 20l1-4.500L16.500 4a2.100 2.100 0 0 1 3 3L8.500 19zM14.500 6l3.500 3.500',
  trash: 'M4 7h16M9 7V4h6v3M6 7l1 13a1 1 0 0 0 1 1h8a1 1 0 0 0 1-1l1-13M10 11v6M14 11v6'
} as const

export type IconName = keyof typeof ICONS

function Icon({ name, size = 16, style }: { name: IconName; size?: number; style?: CSSProperties }) {
  return (
    <svg
      className="icon"
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      style={style}
    >
      <path d={ICONS[name]} />
    </svg>
  )
}

export default Icon
