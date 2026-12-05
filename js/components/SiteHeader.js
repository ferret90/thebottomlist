export default {
  props: { store: { type: Object, required: true } },
  data: () => ({ listOpen: false, accountOpen: false, mobileOpen: false }),
  template: `
    <header class="site-header">
      <div class="nav-inner">
        <router-link class="brand" to="/" aria-label="The Bottom List home">
          <span class="brand-mark">BL</span>
          <span class="brand-name">The Bottom List</span>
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
          <div class="currency" title="Your current B balance">
            <span class="currency-icon">B</span><span>{{ store.currency }}</span>
          </div>
          <div class="account-wrap">
            <button class="account-button" @click="accountOpen = !accountOpen" :aria-expanded="accountOpen" aria-label="Account menu">
              <span class="avatar-head"></span>
            </button>
            <div v-if="accountOpen" class="dropdown-menu account-menu">
              <router-link to="/profile" @click="accountOpen = false">Profile</router-link>
              <router-link to="/clans" @click="accountOpen = false">Clans</router-link>
              <router-link to="/shop" @click="accountOpen = false">Shop</router-link>
              <a href="#" @click.prevent="accountOpen = false">Sign out</a>
            </div>
          </div>
        </div>
      </div>
    </header>
  `,
};