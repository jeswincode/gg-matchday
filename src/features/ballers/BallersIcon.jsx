const paths = {
  messages: "M4 4h16v13H9l-5 4zM8 9h8m-8 4h5",
  notifications: "M5 17h14l-1.7-3.5V10a5.3 5.3 0 0 0-10.6 0v3.5zM10 20a2.5 2.5 0 0 0 4 0M12 3v1",
  home: "M3 10 12 3l9 7v10H3z M9 20v-6h6v6",
  appearance: "M12 3a9 9 0 1 0 9 9A8 8 0 0 1 12 3ZM19 3v4m-2-2h4",
  settings: "M10 3h4l.7 2.6 1.7 1L19 6l2 3.5-1.9 1.8v1.4l1.9 1.8-2 3.5-2.6-.6-1.7 1L14 21h-4l-.7-2.6-1.7-1L5 18l-2-3.5 1.9-1.8v-1.4L3 9.5 5 6l2.6.6 1.7-1L10 3ZM15 12a3 3 0 1 1-6 0 3 3 0 0 1 6 0Z",
  pip: "M6 10h12v9H6zM8 7h8v3m-5-6h2v3m-4 7h1m4 0h1M4 21h16",
  record: "M12 5v14M5 12h14",
  ballot: "M4 13h16v8H4zM4 13l3-3h2m6 0h2l3 3M10 16h4M8 4l7-2 3 8-7 2zM10.5 6.5l2 1.5 2-3",
  search: "M17 10a7 7 0 1 1-14 0 7 7 0 1 1 14 0ZM15 15l6 6",
  leaderboard: "M4 20h16M6 16v-4m6 4V5m6 11V9",
  calendar: "M4 6h16v14H4zM4 10h16M8 3v5m8-5v5m-8 6h2m4 0h2",
  football: "M12 2.5a9.5 9.5 0 1 0 0 19 9.5 9.5 0 0 0 0-19ZM12 8l4 3-1.5 4.5h-5L8 11zM12 8V2.5M16 11l5-2.5M14.5 15.5l3.3 4M9.5 15.5l-3.3 4M8 11 3 8.5",
  boot: "M6 5h5l1.5 6.5 6.5 3Q21 15.4 21 18H3v-4l3-3zM3 18h18M5 18v2m4-2v2m9-2v2M13 12l-2 2m5-1-2 2",
  players: "M15 8a3 3 0 1 1-6 0 3 3 0 0 1 6 0zM6 21v-2a6 6 0 0 1 12 0v2M4 9a3 3 0 0 0 0 5m16-5a3 3 0 0 1 0 5",
  clubs: "M12 22s8-4 8-11V5l-8-3-8 3v6c0 7 8 11 8 11zM8.5 12l2.4 2.4 4.6-4.6",
  trophy: "M7 3h10v7a5 5 0 0 1-10 0zM7 6H3v2a4 4 0 0 0 4 4m10-6h4v2a4 4 0 0 1-4 4m-5 3v5m-4 1h8",
  recap: "M5 3h14v18H5zM8 8h8m-8 4h8m-8 4h5",
  left: "m14 5-7 7 7 7",
  right: "m10 5 7 7-7 7",
  up: "m5 15 7-7 7 7",
  down: "m5 9 7 7 7-7",
  close: "m6 6 12 12M18 6 6 18",
  play: "m8 5 11 7-11 7z",
  pause: "M9 5v14m6-14v14",
  download: "M12 3v11m-4-4 4 4 4-4M5 16v4h14v-4",
  moon: "M20 15a8 8 0 0 1-11-11 8.5 8.5 0 1 0 11 11z",
  sun: "M16 12a4 4 0 1 1-8 0 4 4 0 0 1 8 0zM12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.5 1.5m11 11L19 19m0-14-1.5 1.5m-11 11L5 19",
  profile: "M15.5 7.5a3.5 3.5 0 1 1-7 0 3.5 3.5 0 0 1 7 0zM5 21v-2a5 5 0 0 1 5-5h4a5 5 0 0 1 5 5v2",
  signOut: "M11 4H5v16h6m-1-8h11m-4-4 4 4-4 4",
};

export default function BallersIcon({ name }) {
  return <svg viewBox="0 0 24 24" width="21" height="21" fill="none" stroke="currentColor"
    strokeWidth="1.65" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={paths[name]} /></svg>;
}
