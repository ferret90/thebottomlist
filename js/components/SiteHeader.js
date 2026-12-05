import { supabase } from "../supabase.js";

export default {
  props: { store: { type: Object, required: true } },
  data: () => ({ listOpen: false, accountOpen: false, moreOpen: false, mobileOpen: false }),
  methods: {
    async signOut() {
      if (!supabase) return;
      const { error } = await supabase.auth.signOut();
      if (error) this.store.authError = error.message;
      this.accountOpen = false;
      this.moreOpen = false;
    },
  },
  template: `
    <header class="site-header">
      <div class="nav-inner">
        <router-link class="brand" to="/" aria-label="The Bottom List home">
          <span class="brand-mark">BL</span>
        </router-link>

        <button class="mobile-menu-button" @click="mobileOpen = !mobileOpen" :aria-expanded="mobileOpen" aria-label="Toggle navigation">☰</button>

        <nav class="primary-nav" :class="{ 'mobile-open': mobileOpen }">
          <div class="nav-dropdown">
            <button class="nav-trigger" @click="listOpen = !listOpen" :aria-expanded="listOpen">
              The List <span class="chevron"></span>
            </button>
            <div v-if="listOpen" class="dropdown-menu">
              <router-link to="/list" @click="listOpen = false; mobileOpen = false">Main List</router-link>
              <router-link to="/challenge-list" @click="listOpen = false; mobileOpen = false">Challenge List</router-link>
            </div>
          </div>
          <router-link class="nav-link" to="/leaderboard" @click="mobileOpen = false">Leaderboard</router-link>
          <router-link class="nav-link" to="/map-packs" @click="mobileOpen = false">Map packs</router-link>
          <router-link class="nav-link" to="/submit" @click="mobileOpen = false">Submit a record</router-link>
        </nav>

        <div class="nav-account">
          <div class="account-wrap">
            <button class="account-button" @click="accountOpen = !accountOpen" :aria-expanded="accountOpen" aria-label="Account menu">
              <span class="avatar-head"></span>
            </button>
            <div v-if="accountOpen" class="dropdown-menu account-menu">
              <template v-if="store.user">
                <div class="account-email">{{ store.user.user_metadata?.username || store.user.email }}</div>
                <router-link to="/profile" @click="accountOpen = false">Profile</router-link>
                <a href="#" @click.prevent="signOut">Sign out</a>
              </template>
              <template v-else>
                <router-link class="auth-menu-link signup-menu-link" to="/signup" @click="accountOpen = false">Sign up</router-link>
                <router-link class="auth-menu-link" to="/login" @click="accountOpen = false">Log in</router-link>
              </template>
            </div>
          </div>
          <div class="account-wrap">
            <button class="more-button" @click="moreOpen = !moreOpen" :aria-expanded="moreOpen">
              More <span class="chevron"></span>
            </button>
            <div v-if="moreOpen" class="dropdown-menu account-menu">
              <router-link to="/profile" @click="moreOpen = false">Profile</router-link>
              <router-link to="/clans" @click="moreOpen = false">Clans</router-link>
              <router-link to="/shop" @click="moreOpen = false">Shop</router-link>
              <a v-if="store.user" href="#" @click.prevent="signOut">Sign out</a>
            </div>
          </div>
        </div>
      </div>
    </header>
  `,
};
