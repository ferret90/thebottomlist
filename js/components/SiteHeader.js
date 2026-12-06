import { supabase } from "../supabase.js";

export default {
  props: { store: { type: Object, required: true } },
  data: () => ({ listOpen: false, accountOpen: false, moreOpen: false, mobileOpen: false }),
  methods: {
    async toggleAccount() { this.accountOpen = !this.accountOpen; if (this.accountOpen && this.store.user) await this.loadUnreadCount(); },
    async loadUnreadCount() { if (!supabase || !this.store.user) { this.store.unreadNotifications = 0; return; } const { count, error } = await supabase.from("notifications").select("id", { count: "exact", head: true }).is("read_at", null); if (!error) this.store.unreadNotifications = count || 0; },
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
            <button class="nav-trigger" @click="listOpen = !listOpen" :aria-expanded="listOpen">The List <span class="chevron"></span></button>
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
            <button class="account-button" @click="toggleAccount" :aria-expanded="accountOpen" aria-label="Account menu"><img v-if="store.user && store.avatarUrl" class="account-avatar-image" :src="store.avatarUrl" alt="Your profile picture"><span v-else class="avatar-head"></span></button>
            <div v-if="accountOpen" class="dropdown-menu account-menu">
              <template v-if="store.user">
                <div class="account-email">{{ store.displayName || store.user.user_metadata?.username || store.user.email }}</div>
                <router-link to="/profile" @click="accountOpen = false">Profile</router-link>
                <router-link to="/clans" @click="accountOpen = false">Clans</router-link>
                <router-link to="/shop" @click="accountOpen = false">Shop</router-link>
                <router-link to="/settings" @click="accountOpen = false">Settings</router-link>
                <router-link to="/notifications" class="account-notifications-link" @click="accountOpen = false">Notifications <span v-if="store.unreadNotifications" class="notification-count">{{ store.unreadNotifications > 99 ? "99+" : store.unreadNotifications }}</span></router-link>
                <router-link v-if="store.isAdmin" to="/admin" @click="accountOpen = false">Admin Panel</router-link>
                <a href="#" @click.prevent="signOut">Sign out</a>
              </template>
              <template v-else>
                <router-link class="auth-menu-link signup-menu-link" to="/signup" @click="accountOpen = false">Sign up</router-link>
                <router-link class="auth-menu-link" to="/login" @click="accountOpen = false">Log in</router-link>
              </template>
            </div>
          </div>
        </div>
      </div>
    </header>
  `,
};
