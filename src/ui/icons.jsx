// Small inline icons. No icon font: the CSP permits only our own files.
export const Warn = ({ size = 13 }) => (
  <svg width={size} height={size} viewBox="0 0 14 14" aria-hidden="true">
    <path
      d="M7 1.6 13 12.2H1Z"
      fill="#e3b341"
      stroke="#e3b341"
      strokeWidth="1.2"
      strokeLinejoin="round"
    />
    <path
      d="M7 5.4v3.2M7 10.3v.3"
      fill="none"
      stroke="#1f2024"
      strokeWidth="1.5"
      strokeLinecap="round"
    />
  </svg>
)

export const Chevron = ({ left = false }) => (
  <svg width="12" height="12" viewBox="0 0 12 12" aria-hidden="true">
    <path
      d={left ? 'M7.5 2l-4 4 4 4' : 'M4.5 2l4 4-4 4'}
      fill="none"
      stroke="currentColor"
      strokeWidth="1.6"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
  </svg>
)

export const Refresh = () => (
  <svg width="14" height="14" viewBox="0 0 14 14" aria-hidden="true">
    <path
      d="M11.8 7A4.8 4.8 0 1 1 10.4 3.6M11.8 1.6v2.8H9"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.5"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
  </svg>
)

export const Copy = () => (
  <svg width="13" height="13" viewBox="0 0 14 14" aria-hidden="true">
    <rect x="4.5" y="4.5" width="7.5" height="7.5" rx="1" fill="none" stroke="currentColor" />
    <path d="M9.5 2.5H3a.5.5 0 0 0-.5.5v6.5" fill="none" stroke="currentColor" />
  </svg>
)

export const Tri = ({ urgent = false, hollow = false }) => (
  <svg width="12" height="11" viewBox="0 0 12 11" aria-hidden="true">
    <path
      d="M6 1 11 10H1Z"
      fill={hollow ? 'none' : urgent ? '#e3b341' : '#f4f4f5'}
      stroke={hollow ? '#9a9da5' : 'none'}
      strokeDasharray={hollow ? '2 1.5' : undefined}
      strokeLinejoin="round"
    />
  </svg>
)

// The ship marks of the mission kinds, from the canvas board "Kinds".
const SHIP_PATHS = {
  jf: 'M2 6 4.2 3.5H5.5V12.5H4.2L2 10ZM6.6 3.5H9.4V12.5H6.6ZM14 6 11.8 3.5H10.5V12.5H11.8L14 10Z',
  blops: 'M8 1.5 13.5 13.5 8 10.8 2.5 13.5Z',
  deluge: 'M8 2.5 11.8 6.2V13.5H4.2V6.2Z',
}

export const ShipMark = ({ ship }) => (
  <svg
    width="16"
    height="16"
    viewBox="0 0 16 16"
    aria-hidden="true"
    className={`ship-mark ship-${ship}`}
  >
    {ship === 'cyno' ? (
      <path
        d="M8 1.5L10.2 5.8L14.5 8L10.2 10.2L8 14.5L5.8 10.2L1.5 8L5.8 5.8Z"
        fill="currentColor"
        stroke="#17181a"
        strokeWidth="1.2"
        strokeLinejoin="round"
      />
    ) : ship === 'covops' ? (
      <path
        d="M8 4.2 11.6 11.6H4.4Z"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinejoin="round"
      />
    ) : (
      <path d={SHIP_PATHS[ship]} fill="currentColor" />
    )}
  </svg>
)

// Plan: a route with three places. Fly: a ship that points up and right.
export const PlanMark = () => (
  <svg width="18" height="18" viewBox="0 0 18 18" aria-hidden="true">
    <path d="M3.5 13.5 9 5l5.5 6" fill="none" stroke="currentColor" strokeWidth="1.6" />
    <circle cx="3.5" cy="13.5" r="2.2" fill="currentColor" />
    <circle cx="9" cy="5" r="2.2" fill="currentColor" />
    <circle cx="14.5" cy="11" r="2.2" fill="currentColor" />
  </svg>
)

export const FlyMark = () => (
  <svg width="18" height="18" viewBox="0 0 18 18" aria-hidden="true">
    <path d="M15.5 2.5 11 15.5 8.2 9.8 2.5 7Z" fill="currentColor" strokeLinejoin="round" />
  </svg>
)
