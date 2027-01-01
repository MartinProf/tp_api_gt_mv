import React from 'react'

const paths = {
  pulse: 'M2 12h5l3-9 4 18 3-9h5',
  surgery:'M10 3v5h4V3M5 3v5a7 7 0 0 0 14 0V3M12 15v1a5 5 0 0 0 10 0v-2M20 12a2 2 0 1 0 4 0 2 2 0 1 0-4 0',
  baby:'M3 9a9.5 9.5 0 0 1 18 0c3 1 3 5 0 6A9.5 9.5 0 0 1 3 15C0 14 0 10 3 9ZM9 11h.1M15 11h.1M9 15q3 3 6 0M12 3c-5 5 5 6 3 2',
  info:'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0M11 11h1v6m-1 0h2M12 7v.3',
  moon:'M21 13A9 9 0 0 1 11 3 9.2 9.2 0 1 0 21 13Z',
  sun:'M17 12a5 5 0 1 1-10 0 5 5 0 0 1 10 0M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.5 1.5M17.5 17.5 19 19M5 19l1.5-1.5M17.5 6.5 19 5',
  heart:'M20.5 5.8a5.4 5.4 0 0 0-7.7 0l-.8.9-.8-.9a5.45 5.45 0 0 0-7.7 7.7L12 22l8.5-8.5a5.4 5.4 0 0 0 0-7.7Z',
  clock:'M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0M12 6v6l4 2',
  refresh:'M21 5v5h-5m-13 9v-5h5M4 9a8.5 8.5 0 0 1 16.7.5M20 15a8.5 8.5 0 0 1-16.7-.5',
  users:'M13 8a4 4 0 1 1-8 0 4 4 0 0 1 8 0M2 21v-2q0-4 5-4h4q5 0 5 4v2M17 4a4 4 0 0 1 0 8m1 3q4 0 4 5v1',
  hospital:'M6 21V4q0-2 2-2h8q2 0 2 2v17M6 9H3v12h18V9h-3M10 8h4m-2-2v4m-2 11v-6h4v6',
  search:'M18 10a8 8 0 1 1-16 0 8 8 0 1 1 16 0M16 16l6 6',
  pin:'M20 10c0 6-8 12-8 12S4 16 4 10a8 8 0 0 1 16 0M15 10a3 3 0 1 1-6 0 3 3 0 0 1 6 0',
  down:'M6 9l6 6 6-6', right:'M9 5l7 7-7 7',
  sliders:'M3 7h8m5 0h5M3 17h4m5 0h9M16 7a2.5 2.5 0 1 1-5 0 2.5 2.5 0 1 1 5 0M12 17a2.5 2.5 0 1 1-5 0 2.5 2.5 0 1 1 5 0',
  locate:'M20 12a8 8 0 1 1-16 0 8 8 0 1 1 16 0M12 1v4m0 14v4M1 12h4m14 0h4M14 12a2 2 0 1 1-4 0 2 2 0 1 1 4 0',
  sort:'M7 20V4m-4 4 4-4 4 4m6-4v16m-4-4 4 4 4-4',
  expand:'M3 9V3h6m6 0h6v6M3 15v6h6m6 0h6v-6',
  plus:'M4 12h16M12 4v16', minus:'M4 12h16', close:'M5 5l14 14M5 19 19 5',
  map:'M2 5l7-3 6 3 7-3v17l-7 3-6-3-7 3ZM9 2v17M15 5v17',
  layers:'M2 8l10-5 10 5-10 5L2 8Zm0 4 10 5 10-5M2 16l10 5 10-5',
  list:'M8 5h13M8 12h13M8 19h13M3 5h.2M3 12h.2M3 19h.2',
  external:'M13 4h7v7m0-7L9 15M9 5H4v15h15v-5',
}
export default function Icon({ name, size = 20, filled, ...props }) {
  return <svg width={size} height={size} viewBox="0 0 24 24" fill={filled ? 'currentColor' : 'none'}
    stroke="currentColor" strokeWidth="1.85" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" {...props}>
    <path d={paths[name]} />
  </svg>
}
