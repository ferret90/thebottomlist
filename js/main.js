import routes from "./routes.js";
import SiteHeader from "./components/SiteHeader.js";
import { supabase, supabaseConfigured } from "./supabase.js";

const store = Vue.reactive({
  currency: 0,
  user: null,
  authReady: !supabaseConfigured,
  supabaseConfigured,
  authError: "",
});

if (supabase) {
  supabase.auth.onAuthStateChange((_event, session) => {
    store.user = session?.user ?? null;
    store.authReady = true;
    store.authError = "";
  });

  supabase.auth.getSession().then(({ data, error }) => {
    if (error) {
      store.authError = error.message;
    } else {
      store.user = data.session?.user ?? null;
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
