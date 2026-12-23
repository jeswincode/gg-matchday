// Native pixel illustrations: each career record has a distinct award silhouette.
// All colours inherit the active Ballers theme. The adjacent row title describes
// the award, so the decorative SVG does not repeat that accessible label.
const silhouettes = {
  goals: {
    main: "M5 3h9v2h-2v8h4v2h5v2h2v3H3v-7h2z",
    shade: "M5 13h3v4h12v1h3v2H3v-3h2z",
    shine: "M7 5h5v2H7zm7 9h3v2h-3z",
    detail: "M7 8h4v1H7zm0 2h4v1H7z",
  },
  assists: {
    main: "M9 3h3v2h3v2h2v6h-2v2h-3v2h-3v-2H6v-2H4V7h2V5h3zM18 13h2v2h2v5H14v-2h2v-3h2z",
    shade: "M5 10h2v3h4v2h2v2H9v-2H6v-2H4zm11 8h6v2H14v-2z",
    shine: "M9 5h3v2H9zM6 8h2v2H6zm13 7h1v2h-1z",
    detail: "M9 9h4v4H9zm7 8h2v1h-2z",
  },
  wins: {
    main: "M7 3h10v2h4v7h-2v2h-4v4h3v3H6v-3h3v-4H5v-2H3V5h4z",
    shade: "M8 11h8v3h-3v5h5v2H6v-2h5v-5H8z",
    shine: "M8 5h3v5H8zm10 2h1v4h-2V9h1zM5 7h1v4H5z",
    detail: "M11 6h2v2h-2z",
  },
  cleanSheets: {
    main: "M4 3h16v3h2v7h-2v3h-3v3h-3v3h-4v-3H7v-3H4v-3H2V6h2z",
    shade: "M12 5h6v3h2v5h-2v3h-3v2h-3z",
    shine: "M5 5h6v2H5v5H4V8h1z",
    detail: "M7 10h3v3h2v-2h2V9h3v3h-2v3h-3v2h-2v-2H8v-2H7z",
  },
  ggRating: {
    main: "M10 2h4v5h3v2h5v4h-5v3h2v6h-4v-3h-6v3H5v-6h2v-3H2V9h5V7h3z",
    shade: "M12 9h3v4h3v3h1v6h-4v-3h-3z",
    shine: "M11 4h1v5H9v2H5V9h4V7h2z",
    detail: "M11 11h2v3h-2z",
  },
  motm: {
    main: "M5 2h5v5h4V2h5v7h-3v2h2v2h3v5h-3v3h-3v2H9v-2H6v-3H3v-5h3v-2h2V9H5z",
    shade: "M13 12h5v2h2v4h-2v3h-4v2h-3v-3h2z",
    shine: "M7 4h2v4H7zm9 0h2v4h-2zM7 13h3v2H7zm-2 3h2v2H5z",
    detail: "M11 13h2v3h3v2h-3v3h-2v-3H8v-2h3z",
  },
};
export default function CareerRecordTrophy({ record }) {
  const art = silhouettes[record] || silhouettes.wins;
  return <svg className="bl-career-trophy" data-career-trophy={record} viewBox="0 0 24 24"
    shapeRendering="crispEdges" aria-hidden="true" focusable="false">
    <path d={art.main} fill="currentColor" />
    <path d={art.shade} fill="#0b0b14" opacity=".45" />
    <path d={art.shine} fill="#fff" opacity=".8" />
    <path d={art.detail} fill="#0b0b14" opacity=".68" />
  </svg>;
}
