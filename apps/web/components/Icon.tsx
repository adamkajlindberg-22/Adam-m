/** Drawn on one 24 px grid with one line weight, to match the thin rules on the pages. */
const paths = {
  key: "M8.5 15.5a4.5 4.5 0 1 1 3.9-6.7H21v3.2h-2.4v2.6h-3v-2.6h-3.2a4.5 4.5 0 0 1-3.9 3.5ZM8 11h.01",
  heart: "M12 20S4 15.2 4 9.4A4.4 4.4 0 0 1 12 7a4.4 4.4 0 0 1 8 2.4C20 15.2 12 20 12 20Z",
  menu: "M4 8h16M4 16h16",
  close: "M6 6l12 12M18 6L6 18",
  left: "M15 5l-7 7 7 7",
  right: "M9 5l7 7-7 7",
  plan: "M4 4h16v16H4zM4 12h7M11 4v5M11 15v5M15 12h5",
  link: "M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1",
  phone: "M6 4h3l1.5 4.5L8.300 10a11 11 0 0 0 5.700 5.700l1.500-2.200L20 15v3a2 2 0 0 1-2 2C10.800 20 4 13.200 4 6a2 2 0 0 1 2-2Z",
  mail: "M4 6h16v12H4zM4 7l8 6 8-6",
  expand: "M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5",
} as const;

export function Icon({ name, filled }: { name: keyof typeof paths; filled?: boolean }) {
  return (
    <svg viewBox="0 0 24 24" width="24" height="24" fill={filled ? "currentColor" : "none"} stroke="currentColor" strokeWidth="1.4" strokeLinecap="square" strokeLinejoin="round" aria-hidden="true">
      <path d={paths[name]} />
    </svg>
  );
}
