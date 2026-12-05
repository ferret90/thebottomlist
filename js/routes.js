import MainList from "./pages/MainList.js";
import Placeholder from "./pages/Placeholder.js";

export default [
  { path: "/", component: MainList },
  { path: "/list", redirect: "/" },
  { path: "/challenge-list", component: Placeholder, props: { title: "Challenge List", description: "A separate home for challenge levels and rankings." } },
  { path: "/leaderboard", component: Placeholder, props: { title: "Leaderboard", description: "Player rankings and statistics will live here." } },
  { path: "/map-packs", component: Placeholder, props: { title: "Map Packs", description: "Explore community map packs." } },
  { path: "/submit", component: Placeholder, props: { title: "Submit a Record", description: "Record submission forms will be added here." } },
  { path: "/profile", component: Placeholder, props: { title: "Profile", description: "Player profiles will be added here." } },
  { path: "/clans", component: Placeholder, props: { title: "Clans", description: "Create and explore clans." } },
  { path: "/shop", component: Placeholder, props: { title: "Shop", description: "The community shop will be added here." } },
  { path: "/signup", component: Placeholder, props: { title: "Sign up", description: "Account registration will be available here." } },
  { path: "/login", component: Placeholder, props: { title: "Log in", description: "Account login will be available here." } },
];