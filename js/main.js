import routes from "./routes.js";
import SiteHeader from "./components/SiteHeader.js";
import { supabase, supabaseConfigured } from "./supabase.js";

const store = Vue.reactive({
  currency: 0,
  user: null,
  isAdmin: false,
  authReady: !supabaseConfigured,
  supabaseConfigured,
  authError: "",
});

async function refreshAdminStatus() {
  if (!supabase || !store.user) { store.isAdmin = false; return; }
  const { data, error } = await supabase.rpc("is_admin");
  store.isAdmin = !error && data === true;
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
    <router-view />
    <footer class="site-footer">The Bottom List · Community project</footer>
  `,
});

const router = VueRouter.createRouter({
  history: VueRouter.createWebHashHistory(),
  routes,
});

app.use(router);
app.mount("#app");
