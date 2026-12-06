import { supabase } from "../supabase.js";

export default {
  data: () => ({
    loading: true,
    error: "",
    notice: "",
    clan: null,
    members: [],
    activeTab: "leaderboard",
    currentUserRole: "",
    inviteCode: "",
    settingsOpen: false,
    saving: false,
    inviteLoading: false,
    settings: { name: "", tag: "", description: "", isPublic: true },
  }),
  computed: {
    clanId() { return this.$route.params.id; },
    isOwner() { return this.currentUserRole === "owner"; },
    totalPoints() { return this.members.reduce((sum, member) => sum + member.points, 0); },
  },
  watch: {
    clanId: { immediate: true, handler() { this.loadClan(); } },
  },
  methods: {
    calculateListScores(levels, packs, listType) {
      const ordered = [...(levels || [])].sort((a, b) => Number(a.position) - Number(b.position));
      const scores = new Map();
      const progress = new Map();
      ordered.forEach((level, index) => {
        const base = ordered.length <= 1 ? 500 : Math.round(500 - (490 * index) / (ordered.length - 1));
        const best = new Map();
        for (const record of Array.isArray(level.records) ? level.records : []) {
          const username = (record.user || "").trim().toLowerCase();
          const percent = Math.max(0, Math.min(100, Number(record.percent) || 0));
          if (!username || percent <= 0) continue;
          if (!progress.has(username)) progress.set(username, new Map());
          const map = progress.get(username);
          map.set(Number(level.id), Math.max(map.get(Number(level.id)) || 0, percent));
          best.set(username, Math.max(best.get(username) || 0, percent));
        }
        for (const [username, percent] of best) scores.set(username, (scores.get(username) || 0) + Math.round(base * percent / 100));
        const verifier = (level.verifier || "").trim().toLowerCase();
        if (verifier) scores.set(verifier, (scores.get(verifier) || 0) + base);
      });
      for (const pack of (packs || []).filter(item => item.list_type === listType)) {
        const ids = (pack.level_ids || []).map(Number);
        if (!ids.length) continue;
        for (const [username, playerProgress] of progress) {
          if (ids.every(id => (playerProgress.get(id) || 0) >= 100)) {
            scores.set(username, (scores.get(username) || 0) + Number(pack.bonus_points || 0));
          }
        }
      }
      return scores;
    },
    async loadClan() {
      this.loading = true;
      this.error = "";
      this.clan = null;
      if (!supabase) { this.error = "Clans are unavailable because the account system is not connected."; this.loading = false; return; }
      try {
        const { data: clan, error: clanError } = await supabase.from("clans").select("*").eq("id", this.clanId).single();
        if (clanError) throw clanError;
        this.clan = clan;
        this.settings = { name: clan.name, tag: clan.tag, description: clan.description || "", isPublic: clan.is_public };
        const [memberResult, mainResult, challengeResult, packResult] = await Promise.all([
          supabase.from("clan_members").select("user_id, role, joined_at").eq("clan_id", clan.id),
          supabase.from("levels").select("id, position, records, verifier").order("position", { ascending: true }),
          supabase.from("challenge_levels").select("id, position, records, verifier").order("position", { ascending: true }),
          supabase.from("map_packs").select("id, list_type, level_ids, bonus_points"),
        ]);
        for (const result of [memberResult, mainResult, challengeResult, packResult]) if (result.error) throw result.error;
        const memberRows = memberResult.data || [];
        const ids = memberRows.map(member => member.user_id);
        let profiles = [];
        if (ids.length) {
          const { data, error } = await supabase.from("profiles").select("id, username, display_name, avatar_url").in("id", ids);
          if (error) throw error;
          profiles = data || [];
        }
        const profileById = new Map(profiles.map(profile => [profile.id, profile]));
        const mainScores = this.calculateListScores(mainResult.data, packResult.data, "main");
        const challengeScores = this.calculateListScores(challengeResult.data, packResult.data, "challenge");
        this.members = memberRows.map(row => {
          const profile = profileById.get(row.user_id) || {};
          const username = (profile.username || "").toLowerCase();
          return {
            userId: row.user_id,
            role: row.role,
            joinedAt: row.joined_at,
            username: profile.username || "player",
            displayName: profile.display_name || profile.username || "Player",
            avatarUrl: profile.avatar_url || "",
            points: (mainScores.get(username) || 0) + (challengeScores.get(username) || 0),
          };
        }).sort((a, b) => b.points - a.points || a.username.localeCompare(b.username));
        const currentId = this.$root.store?.user?.id;
        this.currentUserRole = memberRows.find(member => member.user_id === currentId)?.role || "";
      } catch (error) {
        this.error = error?.message || "Could not load this clan.";
      } finally {
        this.loading = false;
      }
    },
    async saveSettings() {
      this.saving = true; this.error = ""; this.notice = "";
      try {
        const { error } = await supabase.rpc("update_my_clan", {
          new_name: this.settings.name, new_tag: this.settings.tag,
          new_description: this.settings.description, new_is_public: this.settings.isPublic,
        });
        if (error) throw error;
        this.settingsOpen = false;
        this.notice = "Clan settings saved.";
        await this.loadClan();
      } catch (error) { this.error = error?.message || "Could not save clan settings."; }
      finally { this.saving = false; }
    },
    async makeInvite() {
      this.inviteLoading = true; this.error = ""; this.notice = "";
      try {
        const { data, error } = await supabase.rpc("create_clan_invite");
        if (error) throw error;
        this.inviteCode = data;
        this.notice = "Invite code created. Share it with the player you want to invite.";
      } catch (error) { this.error = error?.message || "Could not create an invite."; }
      finally { this.inviteLoading = false; }
    },
    async copyInvite() {
      try { await navigator.clipboard.writeText(this.inviteCode); this.notice = "Invite code copied."; }
      catch { this.notice = "Copy wasn't available here. Select and copy the invite code manually."; }
    },
    async leaveClan() {
      if (!confirm("Leave this clan?")) return;
      const { error } = await supabase.rpc("leave_clan");
      if (error) { this.error = error.message; return; }
      await this.$router.push("/clans");
    },
    async deleteClan() {
      if (!confirm("Delete this clan permanently? All memberships and invite codes will be removed.")) return;
      const { error } = await supabase.rpc("delete_my_clan");
      if (error) { this.error = error.message; return; }
      await this.$router.push("/clans");
    },
  },
  template: `
    <main class="site-main clan-detail-page">
      <div v-if="loading" class="clan-state">Loading clan…</div>
      <div v-else-if="error && !clan" class="clan-state clan-error" role="alert">{{ error }}</div>
      <template v-else-if="clan">
        <router-link class="clan-back-link" to="/clans">← All clans</router-link>
        <header class="clan-detail-heading">
          <div class="clan-detail-mark">[{{ clan.tag }}]</div>
          <div class="clan-detail-title"><span class="eyebrow">{{ clan.is_public ? "Public clan" : "Invite-only clan" }}</span><h1 class="page-heading">{{ clan.name }}</h1><p>{{ clan.description || "This clan hasn't added a description yet." }}</p></div>
          <div class="clan-total-score"><strong>{{ totalPoints.toLocaleString() }}</strong><span>combined points</span></div>
        </header>
        <div v-if="error" class="clan-message clan-error" role="alert">{{ error }}</div>
        <div v-if="notice" class="clan-message clan-success" role="status">{{ notice }}</div>

        <section v-if="isOwner" class="clan-owner-tools">
          <div class="clan-owner-actions">
            <button class="clan-secondary-button" @click="settingsOpen = !settingsOpen">{{ settingsOpen ? "Close settings" : "Clan settings" }}</button>
            <button class="clan-secondary-button" :disabled="inviteLoading" @click="makeInvite">{{ inviteLoading ? "Creating…" : "Create invite code" }}</button>
            <button class="clan-danger-button" @click="deleteClan">Delete clan</button>
          </div>
          <form v-if="settingsOpen" class="clan-form clan-settings-form" @submit.prevent="saveSettings">
            <label>Clan name<input v-model="settings.name" maxlength="32" minlength="3" required></label>
            <label>Clan tag<input v-model="settings.tag" maxlength="6" minlength="2" required @input="settings.tag = settings.tag.toUpperCase().replace(/[^A-Z0-9]/g, '')"><small>2–6 letters or numbers</small></label>
            <label class="clan-full-field">Description<textarea v-model="settings.description" maxlength="240" rows="2"></textarea></label>
            <label class="clan-visibility clan-full-field"><input v-model="settings.isPublic" type="checkbox"> Public — anyone can join</label>
            <button class="clan-primary-button" type="submit" :disabled="saving">{{ saving ? "Saving…" : "Save settings" }}</button>
          </form>
          <div v-if="inviteCode" class="clan-invite-created"><label>New invite code</label><div><input :value="inviteCode" readonly><button class="clan-secondary-button" @click="copyInvite">Copy code</button></div><small>Invite codes can be used up to 20 times and expire after 30 days.</small></div>
        </section>

        <section class="clan-roster-panel">
          <div class="clan-tabs" role="tablist" aria-label="Clan sections">
            <button :class="{ active: activeTab === 'leaderboard' }" :aria-selected="activeTab === 'leaderboard'" @click="activeTab = 'leaderboard'">Clan leaderboard</button>
            <button :class="{ active: activeTab === 'members' }" :aria-selected="activeTab === 'members'" @click="activeTab = 'members'">Members ({{ members.length }})</button>
          </div>
          <div v-if="activeTab === 'leaderboard'" class="clan-member-table">
            <div class="clan-member-row clan-table-head"><span>Rank</span><span>Player</span><span>Points</span></div>
            <router-link v-for="(member, index) in members" :key="member.userId" :to="'/u/' + member.username" class="clan-member-row clan-member-link">
              <span class="clan-member-rank">#{{ index + 1 }}</span>
              <span class="clan-member-identity"><img v-if="member.avatarUrl" :src="member.avatarUrl" alt=""><span v-else class="clan-member-avatar-fallback">{{ member.displayName.slice(0,1).toUpperCase() }}</span><span><strong><span class="clan-name-prefix">[{{ clan.tag }}]</span> {{ member.displayName }}</strong><small>@{{ member.username }}<template v-if="member.role === 'owner'"> · Owner</template></small></span></span>
              <strong class="clan-member-points">{{ member.points.toLocaleString() }} <small>PTS</small></strong>
            </router-link>
            <div v-if="!members.length" class="clan-state">This clan doesn't have any members yet.</div>
          </div>
          <div v-else class="clan-members-list">
            <router-link v-for="member in members" :key="member.userId" :to="'/u/' + member.username" class="clan-member-card">
              <img v-if="member.avatarUrl" :src="member.avatarUrl" alt=""><span v-else class="clan-member-avatar-fallback">{{ member.displayName.slice(0,1).toUpperCase() }}</span>
              <span><strong><span class="clan-name-prefix">[{{ clan.tag }}]</span> {{ member.displayName }}</strong><small>@{{ member.username }} · {{ member.role === "owner" ? "Clan owner" : "Member" }}</small></span>
              <b>{{ member.points.toLocaleString() }} pts</b>
            </router-link>
          </div>
        </section>
        <div v-if="currentUserRole && !isOwner" class="clan-member-actions"><span>You're a member of this clan.</span><button class="clan-danger-button" @click="leaveClan">Leave clan</button></div>
      </template>
    </main>
  `,
};
