import routes from "./routes.js";
import SiteHeader from "./components/SiteHeader.js";

const store = Vue.reactive({
  currency: 0,
  user: null,
});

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