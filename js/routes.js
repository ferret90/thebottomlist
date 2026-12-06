import MainList from "./pages/MainList.js";
import ChallengeList from "./pages/ChallengeList.js";
import Placeholder from "./pages/Placeholder.js";
import AuthPage from "./pages/AuthPage.js";
import ProfilePage from "./pages/ProfilePage.js";
import SubmitPage from "./pages/SubmitPage.js";
import AdminPage from "./pages/AdminPage.js";
import LeaderboardPage from "./pages/LeaderboardPage.js";
import MapPacksPage from "./pages/MapPacksPage.js";
import ClansPage from "./pages/ClansPage.js";
import ClanPage from "./pages/ClanPage.js";
import SettingsPage from "./pages/SettingsPage.js";
import AchievementsPage from "./pages/AchievementsPage.js";
import ComparePage from "./pages/ComparePage.js";
import NotificationsPage from "./pages/NotificationsPage.js";

export default [
  { path: "/", component: MainList },
  { path: "/list", redirect: "/" },
  { path: "/challenge-list", component: ChallengeList },
  { path: "/leaderboard", component: LeaderboardPage },
  { path: "/compare", component: ComparePage },
  { path: "/map-packs", component: MapPacksPage },
  { path: "/achievements", component: AchievementsPage },
  { path: "/notifications", component: NotificationsPage },
  { path: "/submit", component: SubmitPage },
  { path: "/admin", component: AdminPage },
  { path: "/profile", component: ProfilePage },
  { path: "/u/:username", component: ProfilePage },
  { path: "/clans", component: ClansPage },
  { path: "/clans/:id", component: ClanPage },
  { path: "/shop", component: Placeholder, props: { title: "Shop", description: "The community shop will be added here." } },
  { path: "/settings", component: SettingsPage },
  { path: "/signup", component: AuthPage, props: { mode: "signup" } },
  { path: "/login", component: AuthPage, props: { mode: "login" } },
  { path: "/set-password", component: AuthPage, props: { mode: "set-password" } },
];
