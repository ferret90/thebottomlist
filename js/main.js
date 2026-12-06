import routes from "./routes.js";
import SiteHeader from "./components/SiteHeader.js";
import { supabase, supabaseConfigured } from "./supabase.js";

try {
  const savedTheme = localStorage.getItem("bottomlist-theme");
  if (["default", "midnight", "purple", "light"].includes(savedTheme)) {
    document.documentElement.dataset.theme = savedTheme;
  }
} catch (_) {}

const store = Vue.reactive({
  currency: 0,
  user: null,
  isAdmin: false,
  avatarUrl: "",
  displayName: "",
  unreadNotifications: 0,
  clanTags: {},
  authReady: !supabaseConfigured,
  supabaseConfigured,
  authError: "",
});

async function loadClanTags() {
  if (!supabase) return;
  const membershipResult = await supabase.from("clan_members").select("user_id, clan_id");
  store.clanTags = {};
  if (membershipResult.error || !membershipResult.data?.length) return;
  const ids = membershipResult.data.map(row => row.user_id);
  const [profilesResult, clansResult] = await Promise.all([
    supabase.from("profiles").select("id, username").in("id", ids),
    supabase.from("clans").select("id, tag"),
  ]);
  if (profilesResult.error || clansResult.error) return;
  const tags = new Map((clansResult.data || []).map(row => [row.id, row.tag]));
  const memberships = new Map(membershipResult.data.map(row => [row.user_id, row.clan_id]));
  for (const profile of profilesResult.data || []) {
    const tag = tags.get(memberships.get(profile.id));
    if (profile.username && tag) store.clanTags[profile.username.toLowerCase()] = tag;
  }
}

async function refreshAdminStatus() {
  await loadClanTags();
  if (!supabase || !store.user) {
    store.isAdmin = false;
    store.avatarUrl = "";
    store.displayName = "";
    store.unreadNotifications = 0;
    return;
  }
  const userId = store.user.id;
  const [{ data: adminData, error: adminError }, { data: profileData }] = await Promise.all([
    supabase.rpc("is_admin"),
    supabase.from("profiles").select("avatar_url, display_name").eq("id", userId).maybeSingle(),
  ]);
  if (store.user?.id !== userId) return;
  store.isAdmin = !adminError && adminData === true;
  store.avatarUrl = profileData?.avatar_url || "";
  store.displayName = profileData?.display_name || "";
  const { count } = await supabase.from("notifications").select("id", { count: "exact", head: true }).is("read_at", null);
  if (store.user?.id === userId) store.unreadNotifications = count || 0;
}

if (supabase) {
  supabase.auth.onAuthStateChange((_event, session) => {
    store.user = session?.user ?? null;
    store.authReady = true;
    store.authError = "";
    Promise.resolve().then(refreshAdminStatus);
  });

  supabase.auth.getSession().then(async ({ data, error }) => {
    if (error) {
      store.authError = error.message;
    } else {
      store.user = data.session?.user ?? null;
      await refreshAdminStatus();
    }
    store.authReady = true;
  });
}

const app = Vue.createApp({
  components: { SiteHeader },
  data: () => ({ store }),
  template: `
    <SiteHeader :store="store" />
    <router-view v-slot="{ Component }"><component :is="Component" :store="store" /></router-view>
    <footer class="site-footer">The Bottom List · Community project</footer>
  `,
});

const router = VueRouter.createRouter({
  history: VueRouter.createWebHashHistory(),
  routes,
});

router.beforeEach(async (to) => {
  const inviteFlow = window.location.hash.includes("type=invite") ||
    new URLSearchParams(window.location.search).get("invite") === "1";
  if (inviteFlow && to.path !== "/set-password") {
    if (supabase) await supabase.auth.getSession();
    window.history.replaceState(null, "", window.location.pathname);
    return "/set-password";
  }
});

app.use(router);
app.mount("#app");
