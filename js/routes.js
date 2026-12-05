import MainList from "./pages/MainList.js";
import Placeholder from "./pages/Placeholder.js";
import AuthPage from "./pages/AuthPage.js";
import ProfilePage from "./pages/ProfilePage.js";
import SubmitPage from "./pages/SubmitPage.js";
import AdminPage from "./pages/AdminPage.js";

export default [
  { path: "/", component: MainList },
  { path: "/list", redirect: "/" },
  { path: "/challenge-list", component: Placeholder, props: { title: "Challenge List", description: "A separate home for challenge levels and rankings." } },
  { path: "/leaderboard", component: Placeholder, props: { title: "Leaderboard", description: "Player rankings and statistics will live here." } },
  { path: "/map-packs", component: Placeholder, props: { title: "Map Packs", description: "Explore community map packs." } },
  { path: "/submit", component: SubmitPage },
  { path: "/admin", component: AdminPage },
  { path: "/profile", component: ProfilePage },
  { path: "/u/:username", component: ProfilePage },
  { path: "/clans", component: Placeholder, props: { title: "Clans", description: "Create and explore clans." } },
  { path: "/shop", component: Placeholder, props: { title: "Shop", description: "The community shop will be added here." } },
  { path: "/signup", component: AuthPage, props: { mode: "signup" } },
  { path: "/login", component: AuthPage, props: { mode: "login" } },
];
