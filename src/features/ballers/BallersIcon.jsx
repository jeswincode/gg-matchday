const paths = {
  home: "M3 10 12 3l9 7v10H3z M9 20v-6h6v6",
  record: "M12 5v14M5 12h14",
  leaderboard: "M4 20h16M6 16v-4m6 4V5m6 11V9",
  calendar: "M4 6h16v14H4zM4 10h16M8 3v5m8-5v5m-8 6h2m4 0h2",
  players: "M15 8a3 3 0 1 1-6 0 3 3 0 0 1 6 0zM6 21v-2a6 6 0 0 1 12 0v2M4 9a3 3 0 0 0 0 5m16-5a3 3 0 0 1 0 5",
  clubs: "M12 22s8-4 8-11V5l-8-3-8 3v6c0 7 8 11 8 11zM8.5 12l2.4 2.4 4.6-4.6",
  trophy: "M7 3h10v7a5 5 0 0 1-10 0zM7 6H3v2a4 4 0 0 0 4 4m10-6h4v2a4 4 0 0 1-4 4m-5 3v5m-4 1h8",
  recap: "M5 3h14v18H5zM8 8h8m-8 4h8m-8 4h5",
};

export default function BallersIcon({ name }) {
  return <svg viewBox="0 0 24 24" width="21" height="21" fill="none" stroke="currentColor"
    strokeWidth="1.65" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={paths[name]} /></svg>;
}
