import { supabase } from "../supabase.js";

export default {
  data: () => ({
    profile: null,
    loading: true,
    error: "",
    isOwnProfile: false,
  }),
  computed: {
    routeUsername() {
      return (this.$route.params.username || "").trim().toLowerCase();
    },
    displayName() {
      return this.profile?.username || this.$store?.user?.user_metadata?.username || "Player";
    },
    initials() {
      return (this.profile?.username || "BL").slice(0, 2).toUpperCase();
    },
    joinedDate() {
      if (!this.profile?.created_at) return "—";
      return new Date(this.profile.created_at).toLocaleDateString(undefined, {
        month: "long",
        year: "numeric",
      });
    },
  },
  watch: {
    "$route.fullPath": {
      immediate: true,
      handler() { this.loadProfile(); },
    },
  },
  methods: {
    async loadProfile() {
      this.loading = true;
      this.error = "";
      this.profile = null;
      this.isOwnProfile = !this.routeUsername;

      if (!supabase) {
        this.error = "Profiles are unavailable because the account system is not connected.";
        this.loading = false;
        return;
      }

      try {
        let query = supabase.from("profiles").select("id, username, created_at");
        if (this.routeUsername) {
          query = query.eq("username", this.routeUsername);
        } else {
          const { data: { user }, error: userError } = await supabase.auth.getUser();
          if (userError) throw userError;
          if (!user) {
            this.loading = false;
            return;
          }
          query = query.eq("id", user.id);
        }

        const { data, error } = await query.maybeSingle();
        if (error) throw error;
        this.profile = data;
      } catch (error) {
        this.error = error?.message || "Could not load this profile.";
      } finally {
        this.loading = false;
      }
    },
  },
  template: `
    <main class="site-main profile-page">
      <div v-if="loading" class="profile-state">Loading profile…</div>
      <section v-else-if="error" class="profile-state profile-error" role="alert">{{ error }}</section>
      <section v-else-if="!routeUsername && !$root.store?.user" class="profile-empty">
        <span class="eyebrow">The Bottom List account</span>
        <h1 class="page-heading">Your profile</h1>
        <p>Log in to view your player profile.</p>
        <router-link class="profile-action" to="/login">Log in</router-link>
      </section>
      <section v-else-if="!profile" class="profile-empty">
        <span class="eyebrow">The Bottom List player</span>
        <h1 class="page-heading">{{ routeUsername ? "Player not found" : "Profile not found" }}</h1>
        <p>{{ routeUsername ? "We couldn't find a player with that username." : "Your profile hasn't been created yet. Try signing out and back in." }}</p>
        <router-link v-if="!routeUsername" class="profile-action" to="/">Back to the list</router-link>
      </section>
      <template v-else>
        <div class="profile-cover"></div>
        <section class="profile-card">
          <div class="profile-avatar">{{ initials }}</div>
          <div class="profile-identity">
            <span class="eyebrow">The Bottom List player</span>
            <h1 class="page-heading">{{ profile.username || "Player" }}</h1>
            <p class="profile-handle">@{{ profile.username || "player" }}</p>
          </div>
          <span v-if="isOwnProfile" class="profile-owner-tag">Your profile</span>
        </section>

        <section class="profile-content">
          <div class="profile-info-panel">
            <h2>About</h2>
            <div class="profile-info-row"><span>Username</span><strong>{{ profile.username || "Not set" }}</strong></div>
            <div class="profile-info-row"><span>Joined</span><strong>{{ joinedDate }}</strong></div>
          </div>
          <div class="profile-activity-panel">
            <div class="profile-section-heading"><h2>Activity</h2><span>Coming soon</span></div>
            <div class="profile-activity-empty">
              <strong>No activity to show yet</strong>
              <p>Player records and list activity will appear here as those features are added.</p>
            </div>
          </div>
        </section>
      </template>
    </main>
  `,
};
