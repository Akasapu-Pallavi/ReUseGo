const iconShapes = {
  recycle: (
    <>
      <path d="m7 7 2-3 3 2" />
      <path d="M9 4h3a3 3 0 0 1 2.6 1.5l1 1.7" />
      <path d="m17 9 3 2-2 3" />
      <path d="m20 11-1.6 2.8a3 3 0 0 1-2.6 1.5h-2" />
      <path d="m10 17-3 2-2-3" />
      <path d="M7 19H5a3 3 0 0 1-2.6-1.5L1.5 16" />
      <path d="m7 7-1.5 2.6A3 3 0 0 0 8.1 14h1.7" />
      <path d="m14 7 1.5 2.6" />
      <path d="m11 17 1.5-2.6" />
    </>
  ),
  leaf: (
    <>
      <path d="M20 4c-8.5 0-14 3.8-14 10a6 6 0 0 0 6 6c6.2 0 8-7.5 8-16Z" />
      <path d="M4 20c2.8-4.1 6-6.8 11-9" />
    </>
  ),
  truck: (
    <>
      <path d="M3 6h11v10H3z" />
      <path d="M14 10h4l3 3v3h-7z" />
      <circle cx="7.5" cy="18" r="1.8" />
      <circle cx="17.5" cy="18" r="1.8" />
    </>
  ),
  wallet: (
    <>
      <path d="M4 6.5h15a2 2 0 0 1 2 2V19H5a3 3 0 0 1-3-3V6a3 3 0 0 1 3-3h13v3" />
      <path d="M15 12h6v4h-6a2 2 0 0 1 0-4Z" />
      <path d="M16.5 14h.01" />
    </>
  ),
  chart: (
    <>
      <path d="M4 19V5" />
      <path d="M4 19h17" />
      <path d="m7 15 4-4 3 2 5-6" />
      <path d="M15 7h4v4" />
    </>
  ),
  shield: (
    <>
      <path d="M12 22s8-4 8-11V5l-8-3-8 3v6c0 7 8 11 8 11Z" />
      <path d="m9 12 2 2 4-4" />
    </>
  ),
  sparkle: (
    <>
      <path d="m12 3 1.6 5.4L19 10l-5.4 1.6L12 17l-1.6-5.4L5 10l5.4-1.6L12 3Z" />
      <path d="m19 15 .8 2.2L22 18l-2.2.8L19 21l-.8-2.2L16 18l2.2-.8L19 15Z" />
    </>
  ),
  bell: (
    <>
      <path d="M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9" />
      <path d="M10 21h4" />
    </>
  ),
  arrowRight: (
    <>
      <path d="M4 12h15" />
      <path d="m13 5 7 7-7 7" />
    </>
  ),
  menu: (
    <>
      <path d="M4 7h16" />
      <path d="M4 12h16" />
      <path d="M4 17h16" />
    </>
  ),
  close: (
    <>
      <path d="m6 6 12 12" />
      <path d="M18 6 6 18" />
    </>
  ),
  clock: (
    <>
      <circle cx="12" cy="12" r="9" />
      <path d="M12 7v5l3 2" />
    </>
  ),
  box: (
    <>
      <path d="m12 3 9 5-9 5-9-5 9-5Z" />
      <path d="M3 8v9l9 5 9-5V8" />
      <path d="M12 13v9" />
    </>
  ),
  users: (
    <>
      <circle cx="9" cy="8" r="3" />
      <path d="M3 20v-1a6 6 0 0 1 12 0v1H3Z" />
      <path d="M16 5.5a3 3 0 0 1 0 5.8" />
      <path d="M18 14a5 5 0 0 1 3 4.5V20h-3" />
    </>
  ),
  pin: (
    <>
      <path d="M20 10c0 5-8 12-8 12S4 15 4 10a8 8 0 1 1 16 0Z" />
      <circle cx="12" cy="10" r="2.5" />
    </>
  ),
  check: (
    <>
      <path d="m5 12 4 4L19 6" />
    </>
  ),
  plastic: (
    <>
      <path d="M9 3h6v3l1 1v13a2 2 0 0 1-2 2h-4a2 2 0 0 1-2-2V7l1-1V3Z" />
      <path d="M9 6h6M8 11h8" />
    </>
  ),
  paper: (
    <>
      <path d="M6 3h8l4 4v14H6z" />
      <path d="M14 3v5h5M9 12h6M9 16h6" />
    </>
  ),
  glass: (
    <>
      <path d="M7 3h10l-1 18H8L7 3Z" />
      <path d="M8 7h8M9 12h6" />
    </>
  ),
  metal: (
    <>
      <path d="M5 6h14l2 14H3L5 6Z" />
      <path d="M4 10h16M9 6V3h6v3" />
    </>
  ),
  device: (
    <>
      <rect x="4" y="4" width="16" height="13" rx="2" />
      <path d="M8 21h8M12 17v4M8 9h8M8 13h5" />
    </>
  ),
  organic: (
    <>
      <path d="M20 4c-8.5 0-14 3.8-14 10a6 6 0 0 0 6 6c6.2 0 8-7.5 8-16Z" />
      <path d="M4 20c2.5-3.6 5.5-6 10-8" />
    </>
  ),
};

export default function EcoIcon({ name, className = 'h-5 w-5' }) {
  return (
    <svg
      aria-hidden="true"
      className={className}
      fill="none"
      stroke="currentColor"
      strokeLinecap="round"
      strokeLinejoin="round"
      strokeWidth="1.7"
      viewBox="0 0 24 24"
    >
      {iconShapes[name] || iconShapes.recycle}
    </svg>
  );
}
