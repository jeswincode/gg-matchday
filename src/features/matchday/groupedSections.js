export const rankingsSections = [
  { key: "overall", label: "Top player" },
  { key: "offensive", label: "Best offensive", title: "Best offensive rankings" },
  { key: "defensive", label: "Best defensive", title: "Best defensive rankings" },
  { key: "votes", label: "POTM voting", title: "Player of the Match voting" },
];

export const squadSections = [
  { key: "roster", label: "Players archive" },
  { key: "ratings", label: "Player ratings" },
  { key: "comparison", label: "Compare players" },
];

export const mobileSquadSections = [
  { key: "squad", label: "Starting XI" },
  { key: "comparison", label: "Compare players" },
  { key: "ratings", label: "Player ratings" },
];

export const clubSections = [
  { key: "myClub", label: "My Club" },
  { key: "playerDesk", label: "Earnings" },
  { key: "betting", label: "Betting" },
  { key: "bookings", label: "Club matches" },
  { key: "overview", label: "Overview" },
];

export function workspaceSectionId(tab, key) {
  return `${tab}-${key}`;
}
