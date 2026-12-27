// Render the actual grouped fallback independently of the sign-in gate.
import { createRoot } from "react-dom/client";
import GroupedJournal from "../../../src/features/matchday/GroupedJournal";
import { foundingBrand } from "../../../src/features/communities/WorkspaceBrand";
import "../../../src/index.css";

createRoot(document.getElementById("root")).render(
  <GroupedJournal title="Hall of Fame" tab="honours" brand={foundingBrand} theme="dark" />
);
