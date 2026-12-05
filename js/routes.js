import Home from "./pages/Home.js";
import Placeholder from "./pages/Placeholder.js";

export default [
  { path: "/", component: Home },
  { path: "/list", component: Placeholder, props: { title: "The List", description: "Browse the levels and placements." } },
  { path: "/challenge-list", component: Placeholder, props: { title: "Challenge List", description: "A separate home for challenge levels and rankings." } },
  { path: "/leaderboard", component: Placeholder, props: { title: "Leaderboard", description: "Player rankings and statistics will live here." } },
  { path: "/map-packs", component: Placeholder, props: { title: "Map Packs", description: "Explore community map packs." } },
  { path: "/submit", component: Placeholder, props: { title: "Submit a Record", description: "Record submission forms will be added here." } },
  { path: "/profile", component: Placeholder, props: { title: "Profile", description: "Player profiles will be added here." } },
  { path: "/clans", component: Placeholder, props: { title: "Clans", description: "Create and explore clans." } },
  { path: "/shop", component: Placeholder, props: { title: "Shop", description: "The community shop will be added here." } },
];