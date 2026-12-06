import { supabase } from "../supabase.js";

export default {
  data: () => ({
    loading: true,
    error: "",
    notice: "",
    userClan: null,
    clans: [],
    memberCounts: {},
    clanLeaderboard: [],
    inviteCode: "",
    creating: false,
    joining: false,
    form: { name: "", tag: "", description: "", isPublic: true },
  }),
  computed: {
    signedIn() { return Boolean(this.$root.store?.user); },
  },
  async mounted() { await this.loadClans(); },
  methods: {
    async loadClans() {
      if (!supabase) {
        this.error = "Clans are unavailable because the account system is not connected.";
        this.loading = false;
        return;
      }
      this.loading = true;
      this.error = "";
      try {
        const user = this.$root.store?.user;
        if (user) {
          const { data: membership, error: membershipError } = await supabase
            .from("clan_members").select("clan_id, role").eq("user_id", user.id).maybeSingle();
          if (membershipError) throw membershipError;
          if (membership) {
            const { data: clan, error: clanError } = await supabase
              .from("clans").select("*").eq("id", membership.clan_id).single();
            if (clanError) throw clanError;
            this.userClan = { ...clan, role: membership.role };
          } else {
            this.userClan = null;
          }
        } else {
          this.userClan = null;
        }
        const { data, error } = await supabase.from("clans")
          .select("id, name, tag, description, is_public, created_at")
          .eq("is_public", true).order("created_at", { ascending: false });
        if (error) throw error;
        this.clans = data || [];
        this.memberCounts = {};
        if (this.clans.length) {
          const { data: members, error: memberError } = await supabase
            .from("clan_members").select("clan_id").in("clan_id", this.clans.map(clan => clan.id));
          if (memberError) throw memberError;
          for (const member of members || []) {
            this.memberCounts[member.clan_id] = (this.memberCounts[member.clan_id] || 0) + 1;
          }
        }
        await this.loadClanLeaderboard();
      } catch (error) {
        this.error = error?.message || "Could not load clans.";
      } finally {
        this.loading = false;
      }
    },
    async loadClanLeaderboard() {
      const [clansResult, membersResult, profilesResult, mainResult, challengeResult, packsResult] = await Promise.all([
        supabase.from("clans").select("id, name, tag, is_public"),
        supabase.from("clan_members").select("clan_id, user_id"),
        supabase.from("profiles").select("id, username"),
        supabase.from("levels").select("id, position, records, verifier").order("position", { ascending: true }),
        supabase.from("challenge_levels").select("id, position, records, verifier").order("position", { ascending: true }),
        supabase.from("map_packs").select("list_type, level_ids, bonus_points"),
      ]);
      for (const result of [clansResult, membersResult, profilesResult, mainResult, challengeResult, packsResult]) {
        if (result.error) throw result.error;
      }

      const scores = new Map();
      const progressByList = { main: new Map(), challenge: new Map() };
      const addPoints = (username, points) => scores.set(username, (scores.get(username) || 0) + points);
      const scoreList = (levels, listType) => {
        const ordered = [...(levels || [])].sort((a, b) => Number(a.position) - Number(b.position));
        ordered.forEach((level, index) => {
          const base = ordered.length <= 1 ? 500 : Math.round(500 - (490 * index) / (ordered.length - 1));
          const best = new Map();
          for (const record of Array.isArray(level.records) ? level.records : []) {
            const username = (record.user || "").trim().toLowerCase();
            const percent = Math.max(0, Math.min(100, Number(record.percent) || 0));
            if (!username || percent <= 0) continue;
            if (!progressByList[listType].has(username)) progressByList[listType].set(username, new Map());
            const progress = progressByList[listType].get(username);
            progress.set(Number(level.id), Math.max(progress.get(Number(level.id)) || 0, percent));
            best.set(username, Math.max(best.get(username) || 0, percent));
          }
          for (const [username, percent] of best) addPoints(username, Math.round(base * percent / 100));
          const verifier = (level.verifier || "").trim().toLowerCase();
          if (verifier) addPoints(verifier, base);
        });
      };
      scoreList(mainResult.data, "main");
      scoreList(challengeResult.data, "challenge");

      for (const pack of packsResult.data || []) {
        const listProgress = progressByList[pack.list_type];
        const required = (pack.level_ids || []).map(Number);
        if (!listProgress || !required.length) continue;
        for (const [username, progress] of listProgress) {
          if (required.every(id => (progress.get(id) || 0) >= 100)) {
            addPoints(username, Number(pack.bonus_points || 0));
          }
        }
      }

      const usernameById = new Map((profilesResult.data || [])
        .filter(profile => profile.username)
        .map(profile => [profile.id, profile.username.toLowerCase()]));
      const clanById = new Map((clansResult.data || []).map(clan => [clan.id, {
        ...clan, points: 0, memberCount: 0,
      }]));
      for (const member of membersResult.data || []) {
        const clan = clanById.get(member.clan_id);
        if (!clan) continue;
        clan.memberCount += 1;
        const username = usernameById.get(member.user_id);
        if (username) clan.points += scores.get(username) || 0;
      }
      this.clanLeaderboard = [...clanById.values()]
        .sort((a, b) => b.points - a.points || a.name.localeCompare(b.name))
        .map((clan, index) => ({ ...clan, rank: index + 1 }));
    },
    async createClan() {
      if (!this.signedIn) return;
      this.creating = true;
      this.error = "";
      this.notice = "";
      try {
        const { data, error } = await supabase.rpc("create_clan", {
          clan_name: this.form.name,
          clan_tag: this.form.tag,
          clan_description: this.form.description,
          clan_is_public: this.form.isPublic,
        });
        if (error) throw error;
        await this.$router.push("/clans/" + data);
      } catch (error) {
        this.error = error?.message || "Could not create your clan.";
      } finally {
        this.creating = false;
      }
    },
    async joinPublic(clan) {
      if (!this.signedIn) return;
      this.joining = true;
      this.error = "";
      try {
        const { error } = await supabase.rpc("join_public_clan", { target_clan_id: clan.id });
        if (error) throw error;
        await this.$router.push("/clans/" + clan.id);
      } catch (error) {
        this.error = error?.message || "Could not join this clan.";
      } finally {
        this.joining = false;
      }
    },
    async joinInvite() {
      if (!this.signedIn || !this.inviteCode.trim()) return;
      this.joining = true;
      this.error = "";
      try {
        const { data, error } = await supabase.rpc("join_clan_invite", { invite_code: this.inviteCode.trim() });
        if (error) throw error;
        await this.$router.push("/clans/" + data);
      } catch (error) {
        this.error = error?.message || "Could not use that invite code.";
      } finally {
        this.joining = false;
      }
    },
  },
  template: `
    <main class="site-main clans-page">
      <header class="clans-heading">
        <span class="eyebrow">The Bottom List community</span>
        <h1 class="page-heading">Clans</h1>
        <p>Team up with other players, combine your list points, and climb the clan leaderboard.</p>
      </header>

      <div v-if="error" class="clan-message clan-error" role="alert">{{ error }}</div>
      <div v-if="notice" class="clan-message clan-success" role="status">{{ notice }}</div>
      <div v-if="loading" class="clan-state">Loading clans…</div>

      <template v-else>
        <section v-if="userClan" class="clan-current-card">
          <div class="clan-current-copy">
            <span class="eyebrow">Your clan</span>
            <h2><span class="clan-tag">[{{ userClan.tag }}]</span> {{ userClan.name }}</h2>
            <p>{{ userClan.description || "Your clan is ready to make its mark." }}</p>
            <small>{{ userClan.is_public ? "Public clan" : "Invite-only clan" }} · {{ userClan.role === "owner" ? "Owner" : "Member" }}</small>
          </div>
          <router-link class="clan-primary-button" :to="'/clans/' + userClan.id">Open clan</router-link>
        </section>

        <section v-else-if="signedIn" class="clan-create-card">
          <div class="clan-section-heading">
            <div><h2>Create your clan</h2><p>Creating a clan is free. You can only belong to one clan at a time.</p></div>
          </div>
          <form class="clan-form" @submit.prevent="createClan">
            <label>Clan name<input v-model="form.name" maxlength="32" minlength="3" required placeholder="Your clan name"></label>
            <label>Clan tag<input v-model="form.tag" maxlength="6" minlength="2" required placeholder="TAG" @input="form.tag = form.tag.toUpperCase().replace(/[^A-Z0-9]/g, '')"><small>2–6 letters or numbers. This appears before member names.</small></label>
            <label class="clan-full-field">Description<textarea v-model="form.description" maxlength="240" rows="2" placeholder="What is your clan about?"></textarea></label>
            <label class="clan-visibility clan-full-field"><input v-model="form.isPublic" type="checkbox"> Public clan — anyone can join. Turn this off to require an invite code.</label>
            <button class="clan-primary-button" type="submit" :disabled="creating">{{ creating ? "Creating…" : "Create clan" }}</button>
          </form>
          <div class="clan-invite-join">
            <div><h3>Have an invite code?</h3><p>Enter a code from a clan owner to join an invite-only clan.</p></div>
            <div class="clan-invite-entry"><input v-model="inviteCode" maxlength="32" placeholder="Invite code"><button class="clan-secondary-button" :disabled="joining || !inviteCode.trim()" @click="joinInvite">{{ joining ? "Joining…" : "Join with code" }}</button></div>
          </div>
        </section>

        <section v-else class="clan-create-card clan-login-prompt">
          <h2>Join the community</h2><p>Log in to create a clan, join a public clan, or use an invite code.</p>
          <router-link class="clan-primary-button" to="/login">Log in</router-link>
        </section>

        <section class="clan-leaderboard">
          <div class="clan-section-heading"><div><h2>Clan leaderboard</h2><p>Combined points from every member's Main List and Challenge List scores.</p></div><span>{{ clanLeaderboard.length }} {{ clanLeaderboard.length === 1 ? "clan" : "clans" }}</span></div>
          <div v-if="!clanLeaderboard.length" class="clan-state">No clans to rank yet.</div>
          <div v-else class="clan-leaderboard-table">
            <div class="clan-leaderboard-row clan-leaderboard-head"><span>Rank</span><span>Clan</span><span>Members</span><span>Points</span></div>
            <router-link v-for="clan in clanLeaderboard" :key="clan.id" :to="'/clans/' + clan.id" class="clan-leaderboard-row">
              <strong class="clan-leaderboard-rank">#{{ clan.rank }}</strong>
              <span class="clan-leaderboard-name"><strong><span class="clan-tag">[{{ clan.tag }}]</span> {{ clan.name }}</strong><small>{{ clan.is_public ? "Public clan" : "Invite-only clan" }}</small></span>
              <span>{{ clan.memberCount }}</span>
              <strong class="clan-leaderboard-points">{{ clan.points.toLocaleString() }}</strong>
            </router-link>
          </div>
        </section>

        <section class="clan-directory">
          <div class="clan-section-heading"><div><h2>Public clans</h2><p>Browse clans that are open to everyone.</p></div><span>{{ clans.length }} {{ clans.length === 1 ? "clan" : "clans" }}</span></div>
          <div v-if="!clans.length" class="clan-state">No public clans have been created yet.</div>
          <div v-else class="clan-directory-grid">
            <article v-for="clan in clans" :key="clan.id" class="clan-directory-card">
              <div class="clan-directory-tag">[{{ clan.tag }}]</div>
              <h3>{{ clan.name }}</h3>
              <p>{{ clan.description || "No description yet." }}</p>
              <div class="clan-directory-bottom"><span>{{ memberCounts[clan.id] || 0 }} members</span>
                <button v-if="signedIn && !userClan" class="clan-secondary-button" :disabled="joining" @click="joinPublic(clan)">Join clan</button>
                <router-link v-else class="clan-text-link" :to="'/clans/' + clan.id">View clan</router-link>
              </div>
            </article>
          </div>
        </section>
      </template>
    </main>
  `,
};
