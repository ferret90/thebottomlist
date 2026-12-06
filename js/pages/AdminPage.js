import { supabase } from "../supabase.js";

export default {
  data: () => ({
    checking: true,
    allowed: false,
    loading: false,
    activeTab: "levels",
    levels: [],
    challengeLevels: [],
    mapPacks: [],
    titles: [],
    achievements: [],
    achievementAwards: [],
    activityEvents: [],
    activityFilter: "all",
    achievementForm: { name: "", description: "", icon: "🏆", requirementType: "completions", requirementValue: 1 },
    achievementAwardForm: { userId: "", achievementId: "" },
    titleForm: { name: "" },
    titleAwardForm: { userId: "", titleId: "" },
    titleSaving: false,
    mapPackForm: { name: "", listType: "main", bonusPoints: 100, levelIds: [] },
    editingMapPackId: null,
    challengeSubmissions: [],
    challengeForm: { id: '', position: 1, name: '', author: '', creators: '', verifier: '', verification: '', percentToQualify: 100, password: 'Free to Copy' },
    editingChallengeId: null,
    accounts: [],
    accountForm: { username: "", displayName: "", email: "" },
    accountSaving: false,
    submissions: [],
    error: "",
    notice: "",
    saving: false,
    editingId: null,
    levelForm: { id: "", position: 1, name: "", author: "", creators: "", verifier: "", verification: "", percentToQualify: 100, password: "Free to Copy" },
  }),
  computed: {
    pendingSubmissions() { return this.submissions.filter(item => item.status === "pending"); },
    pendingChallengeSubmissions() { return this.challengeSubmissions.filter(item => item.status === "pending"); },
    allSubmissions() { return [...this.submissions, ...this.challengeSubmissions].sort((a, b) => new Date(b.created_at) - new Date(a.created_at)); },
    pendingAllSubmissions() { return this.allSubmissions.filter(item => item.status === "pending"); },
    accountTitleAwards() { return this.accounts.flatMap(account => (account.awardedTitles || []).map(title => ({ account, title }))); },
    filteredActivityEvents() { return this.activityFilter === "all" ? this.activityEvents : this.activityEvents.filter(item => item.event_type === this.activityFilter); },
  },
  async mounted() {
    await this.checkAccess();
    if (this.allowed) await this.loadAll();
  },
  methods: {
    async checkAccess() {
      this.checking = true;
      if (!supabase) { this.error = "The account system is not connected."; this.checking = false; return; }
      const { data, error } = await supabase.rpc("is_admin");
      if (error) this.error = error.message;
      this.allowed = data === true;
      this.checking = false;
    },
    async loadAll() {
      this.loading = true;
      this.error = "";
      try {
        const [levelsResult, challengeLevelsResult, mapPacksResult, challengeSubmissionsResult, accountsResult, rolesResult, submissionsResult, titlesResult, userTitlesResult, achievementsResult, achievementAwardsResult, activityResult] = await Promise.all([
          supabase.from("levels").select("*").order("position", { ascending: true }),
          supabase.from("challenge_levels").select("*").order("position", { ascending: true }),
          supabase.from("map_packs").select("*").order("created_at", { ascending: false }),
          supabase.from("challenge_record_submissions").select("*").order("created_at", { ascending: false }).limit(200),
          supabase.from("profiles").select("id, username, created_at").order("created_at", { ascending: false }),
          supabase.from("admin_roles").select("user_id"),
          supabase.from("record_submissions").select("*").order("created_at", { ascending: false }).limit(200),
          supabase.from("titles").select("*").order("name", { ascending: true }),
          supabase.from("user_titles").select("user_id, title_id, titles(id, name)"),
          supabase.from("achievements").select("*").order("name", { ascending: true }),
          supabase.from("user_achievements").select("id, user_id, achievement_id, created_at, achievements(id, name, icon)").order("created_at", { ascending: false }),
          supabase.from("activity_events").select("*").order("created_at", { ascending: false }).limit(100),
        ]);
        for (const result of [levelsResult, challengeLevelsResult, mapPacksResult, challengeSubmissionsResult, accountsResult, rolesResult, submissionsResult, titlesResult, userTitlesResult, achievementsResult, achievementAwardsResult, activityResult]) if (result.error) throw result.error;
        this.levels = levelsResult.data || [];
        this.challengeLevels = challengeLevelsResult.data || [];
        this.mapPacks = mapPacksResult.data || [];
        this.titles = titlesResult.data || [];
        this.achievements = achievementsResult.data || [];
        this.activityEvents = activityResult.data || [];
        this.achievementAwards = (achievementAwardsResult.data || []).map(award => ({ ...award, username: (accountsResult.data || []).find(account => account.id === award.user_id)?.username || "Player" }));
        const admins = new Set((rolesResult.data || []).map(role => role.user_id));
        const awardsByUser = new Map();
        for (const award of userTitlesResult.data || []) {
          if (!awardsByUser.has(award.user_id)) awardsByUser.set(award.user_id, []);
          if (award.titles) awardsByUser.get(award.user_id).push(award.titles);
        }
        this.accounts = (accountsResult.data || []).map(account => ({ ...account, isAdmin: admins.has(account.id), awardedTitles: awardsByUser.get(account.id) || [] }));
        const usernames = new Map(this.accounts.map(account => [account.id, account.username || "Player"]));
        this.submissions = (submissionsResult.data || []).map(item => ({ ...item, listType: "Main List", username: usernames.get(item.user_id) || "Player" }));
        this.challengeSubmissions = (challengeSubmissionsResult.data || []).map(item => ({ ...item, listType: "Challenge List", username: usernames.get(item.user_id) || "Player" }));
      } catch (error) {
        this.error = error.message || "Could not load admin data.";
      } finally {
        this.loading = false;
      }
    },
    resetLevelForm() {
      this.editingId = null;
      this.levelForm = { id: "", position: this.levels.length + 1, name: "", author: "", creators: "", verifier: "", verification: "", percentToQualify: 100, password: "Free to Copy" };
    },
    editLevel(level) {
      this.editingId = level.id;
      this.levelForm = {
        id: String(level.id), position: this.levels.findIndex(item => item.id === level.id) + 1, name: level.name, author: level.author || "",
        creators: Array.isArray(level.creators) ? level.creators.join(", ") : "",
        verifier: level.verifier || "", verification: level.verification || "",
        percentToQualify: Number(level.percent_to_qualify || 100), password: level.password || "Free to Copy",
      };
      this.activeTab = "levels";
      window.scrollTo({ top: 0, behavior: "smooth" });
    },
    async saveLevel() {
      this.error = ""; this.notice = "";
      const id = Number(this.levelForm.id);
      const percent = Number(this.levelForm.percentToQualify);
      const requestedPosition = Number(this.levelForm.position);
      if (!Number.isSafeInteger(id) || id <= 0) { this.error = "Enter a valid numeric Geometry Dash level ID."; return; }
      if (!this.levelForm.name.trim()) { this.error = "Level name is required."; return; }
      if (!Number.isInteger(percent) || percent < 1 || percent > 100) { this.error = "Qualifying percent must be between 1 and 100."; return; }
      const isEditing = this.editingId !== null;
      const maxPosition = isEditing ? this.levels.length : this.levels.length + 1;
      if (!Number.isInteger(requestedPosition) || requestedPosition < 1 || requestedPosition > maxPosition) {
        this.error = `Choose a list position between 1 and ${maxPosition}.`; return;
      }
      const creators = this.levelForm.creators.split(",").map(value => value.trim()).filter(Boolean);
      const targetPosition = requestedPosition - 1;
      const payload = {
        id, position: targetPosition, name: this.levelForm.name.trim(), author: this.levelForm.author.trim(),
        creators, verifier: this.levelForm.verifier.trim(), verification: this.levelForm.verification.trim(),
        percent_to_qualify: percent, password: this.levelForm.password.trim() || "Free to Copy",
      };
      this.saving = true;
      try {
        const ordered = [...this.levels].sort((a, b) => a.position - b.position);
        if (isEditing) {
          const oldPosition = ordered.findIndex(level => level.id === this.editingId);
          if (oldPosition < 0) throw new Error("Could not find the level being edited.");
          if (targetPosition < oldPosition) {
            for (const level of ordered.slice(targetPosition, oldPosition)) {
              const { error } = await supabase.from("levels").update({ position: level.position + 1 }).eq("id", level.id);
              if (error) throw error;
            }
          } else if (targetPosition > oldPosition) {
            for (const level of ordered.slice(oldPosition + 1, targetPosition + 1)) {
              const { error } = await supabase.from("levels").update({ position: level.position - 1 }).eq("id", level.id);
              if (error) throw error;
            }
          }
          const { error } = await supabase.from("levels").update(payload).eq("id", this.editingId);
          if (error) throw error;
          this.notice = "Level updated.";
        } else {
          for (const level of ordered.filter(item => item.position >= targetPosition)) {
            const { error } = await supabase.from("levels").update({ position: level.position + 1 }).eq("id", level.id);
            if (error) throw error;
          }
          const { error } = await supabase.from("levels").insert(payload);
          if (error) throw error;
          this.notice = "Level added.";
        }
        this.resetLevelForm();
        await this.loadAll();
      } catch (error) { this.error = error.message || "Could not save this level."; }
      finally { this.saving = false; }
    },
    async deleteLevel(level) {
      if (!window.confirm("Delete " + level.name + "? This cannot be undone.")) return;
      this.error = ""; this.notice = "";
      const { error } = await supabase.from("levels").delete().eq("id", level.id);
      if (error) this.error = error.message;
      else { this.notice = "Level deleted."; await this.loadAll(); }
    },
    resetChallengeForm() { this.editingChallengeId = null; this.challengeForm = { id: '', position: this.challengeLevels.length + 1, name: '', author: '', creators: '', verifier: '', verification: '', percentToQualify: 100, password: 'Free to Copy' }; },
    editChallengeLevel(level) { this.editingChallengeId = level.id; this.challengeForm = { id: String(level.id), position: this.challengeLevels.findIndex(item => item.id === level.id) + 1, name: level.name, author: level.author || '', creators: Array.isArray(level.creators) ? level.creators.join(', ') : '', verifier: level.verifier || '', verification: level.verification || '', percentToQualify: Number(level.percent_to_qualify || 100), password: level.password || 'Free to Copy' }; this.activeTab = 'challenge'; window.scrollTo({ top: 0, behavior: 'smooth' }); },
    async saveChallengeLevel() {
      this.error = ''; this.notice = '';
      const id = Number(this.challengeForm.id), percent = Number(this.challengeForm.percentToQualify), requestedPosition = Number(this.challengeForm.position);
      if (!Number.isSafeInteger(id) || id <= 0) { this.error = 'Enter a valid numeric Geometry Dash challenge ID.'; return; }
      if (!this.challengeForm.name.trim()) { this.error = 'Challenge name is required.'; return; }
      if (!Number.isInteger(percent) || percent < 1 || percent > 100) { this.error = 'Qualifying percent must be between 1 and 100.'; return; }
      const isEditing = this.editingChallengeId !== null, maxPosition = isEditing ? this.challengeLevels.length : this.challengeLevels.length + 1;
      if (!Number.isInteger(requestedPosition) || requestedPosition < 1 || requestedPosition > maxPosition) { this.error = 'Choose a Challenge List position between 1 and ' + maxPosition + '.'; return; }
      const ordered = [...this.challengeLevels].sort((a,b) => a.position - b.position), targetPosition = requestedPosition - 1;
      const creators = this.challengeForm.creators.split(',').map(value => value.trim()).filter(Boolean);
      const payload = { id, position: targetPosition, name: this.challengeForm.name.trim(), author: this.challengeForm.author.trim(), creators, verifier: this.challengeForm.verifier.trim(), verification: this.challengeForm.verification.trim(), percent_to_qualify: percent, password: this.challengeForm.password.trim() || 'Free to Copy' };
      this.saving = true;
      try {
        if (isEditing) {
          const oldPosition = ordered.findIndex(level => level.id === this.editingChallengeId); if (oldPosition < 0) throw new Error('Could not find the challenge being edited.');
          if (targetPosition < oldPosition) { for (const level of ordered.slice(targetPosition, oldPosition)) { const { error } = await supabase.from('challenge_levels').update({ position: level.position + 1 }).eq('id', level.id); if (error) throw error; } }
          else if (targetPosition > oldPosition) { for (const level of ordered.slice(oldPosition + 1, targetPosition + 1)) { const { error } = await supabase.from('challenge_levels').update({ position: level.position - 1 }).eq('id', level.id); if (error) throw error; } }
          const { error } = await supabase.from('challenge_levels').update(payload).eq('id', this.editingChallengeId); if (error) throw error; this.notice = 'Challenge updated.';
        } else {
          for (const level of ordered.filter(item => item.position >= targetPosition)) { const { error } = await supabase.from('challenge_levels').update({ position: level.position + 1 }).eq('id', level.id); if (error) throw error; }
          const { error } = await supabase.from('challenge_levels').insert(payload); if (error) throw error; this.notice = 'Challenge added.';
        }
        this.resetChallengeForm(); await this.loadAll();
      } catch (error) { this.error = error.message || 'Could not save this challenge.'; } finally { this.saving = false; }
    },
    async deleteChallengeLevel(level) { if (!window.confirm('Delete ' + level.name + ' from the Challenge List? This cannot be undone.')) return; this.error = ''; this.notice = ''; const { error } = await supabase.from('challenge_levels').delete().eq('id', level.id); if (error) this.error = error.message; else { this.notice = 'Challenge deleted.'; await this.loadAll(); } },
    async reviewChallengeSubmission(item, decision) { this.error = ''; this.notice = ''; const { error } = await supabase.rpc('review_challenge_record_submission', { submission_id: item.id, decision }); if (error) { this.error = error.message; return; } this.notice = decision === 'approved' ? 'Challenge record approved and added to the Challenge List.' : 'Challenge record rejected.'; await this.loadAll(); },
    async reviewAnySubmission(item, decision) { if (item.listType === "Challenge List") return this.reviewChallengeSubmission(item, decision); return this.reviewSubmission(item, decision); },

    resetMapPackForm() { this.editingMapPackId = null; this.mapPackForm = { name: "", listType: "main", bonusPoints: 100, levelIds: [] }; },
    editMapPack(pack) { this.editingMapPackId = pack.id; this.mapPackForm = { name: pack.name, listType: pack.list_type, bonusPoints: Number(pack.bonus_points), levelIds: (pack.level_ids || []).map(String) }; this.activeTab = "map-packs"; window.scrollTo({ top: 0, behavior: "smooth" }); },
    async saveMapPack() {
      this.error = ""; this.notice = "";
      const name = this.mapPackForm.name.trim();
      const bonusPoints = Number(this.mapPackForm.bonusPoints);
      const levelIds = [...new Set(this.mapPackForm.levelIds.map(Number).filter(Number.isSafeInteger))];
      const sourceLevels = this.mapPackForm.listType === "main" ? this.levels : this.challengeLevels;
      const validIds = new Set(sourceLevels.map(level => Number(level.id)));
      if (!name || name.length > 100) { this.error = "Map pack names must be between 1 and 100 characters."; return; }
      if (!Number.isInteger(bonusPoints) || bonusPoints < 1 || bonusPoints > 100000) { this.error = "Bonus points must be between 1 and 100,000."; return; }
      if (!levelIds.length || levelIds.some(id => !validIds.has(id))) { this.error = "Choose at least one valid level from the selected list."; return; }
      this.saving = true;
      try {
        const payload = { name, list_type: this.mapPackForm.listType, level_ids: levelIds, bonus_points: bonusPoints, updated_at: new Date().toISOString() };
        const query = this.editingMapPackId
          ? supabase.from("map_packs").update(payload).eq("id", this.editingMapPackId)
          : supabase.from("map_packs").insert(payload);
        const { error } = await query;
        if (error) throw error;
        this.notice = this.editingMapPackId ? "Map pack updated." : "Map pack created.";
        this.resetMapPackForm();
        await this.loadAll();
      } catch (error) { this.error = error.message || "Could not save this map pack."; }
      finally { this.saving = false; }
    },
    async deleteMapPack(pack) {
      if (!window.confirm("Delete the map pack \"" + pack.name + "\"?")) return;
      this.error = ""; this.notice = "";
      const { error } = await supabase.from("map_packs").delete().eq("id", pack.id);
      if (error) this.error = error.message;
      else { this.notice = "Map pack deleted."; if (this.editingMapPackId === pack.id) this.resetMapPackForm(); await this.loadAll(); }
    },

    async createAchievement() {
      this.error = ''; this.notice = '';
      const form = this.achievementForm;
      const name = form.name.trim(), description = form.description.trim(), icon = form.icon.trim();
      const requirementValue = Number(form.requirementValue);
      if (!name || name.length > 60 || description.length > 180 || !icon || icon.length > 12) { this.error = 'Check the achievement name, description, and icon lengths.'; return; }
      if (!Number.isInteger(requirementValue) || requirementValue < 1 || requirementValue > 1000000) { this.error = 'Requirement must be a whole number between 1 and 1,000,000.'; return; }
      this.titleSaving = true;
      try {
        const { error } = await supabase.from('achievements').insert({ name, description, icon, requirement_type: form.requirementType, requirement_value: requirementValue, is_active: true });
        if (error) throw error;
        this.achievementForm = { name: '', description: '', icon: '🏆', requirementType: 'completions', requirementValue: 1 };
        this.notice = 'Achievement created.'; await this.loadAll();
      } catch (error) { this.error = error.message || 'Could not create achievement.'; }
      finally { this.titleSaving = false; }
    },
    async awardAchievement() {
      this.error = ''; this.notice = '';
      if (!this.achievementAwardForm.userId || !this.achievementAwardForm.achievementId) { this.error = 'Choose both a player and an achievement.'; return; }
      const { error } = await supabase.from('user_achievements').insert({ user_id: this.achievementAwardForm.userId, achievement_id: Number(this.achievementAwardForm.achievementId), awarded_by: this.$root.store?.user?.id || null });
      if (error && error.code !== '23505') { this.error = error.message; return; }
      this.notice = error ? 'That player already has this achievement.' : 'Achievement awarded.'; await this.loadAll();
    },
    async revokeAchievement(award) {
      if (!window.confirm('Remove this achievement from ' + award.username + '?')) return;
      const { error } = await supabase.from('user_achievements').delete().eq('id', award.id);
      if (error) { this.error = error.message; return; }
      this.notice = 'Achievement removed.'; await this.loadAll();
    },
    async deleteAchievement(item) {
      if (!window.confirm('Delete ' + item.name + ' and remove it from every player?')) return;
      const { error } = await supabase.from('achievements').delete().eq('id', item.id);
      if (error) { this.error = error.message; return; }
      this.notice = 'Achievement deleted.'; await this.loadAll();
    },
    async createTitle() {
      this.error = ""; this.notice = "";
      const name = this.titleForm.name.trim();
      if (!name || name.length > 40) { this.error = "Titles must be between 1 and 40 characters."; return; }
      this.titleSaving = true;
      try {
        const { error } = await supabase.from("titles").insert({ name });
        if (error) throw error;
        this.titleForm.name = "";
        this.notice = "Title created.";
        await this.loadAll();
      } catch (error) { this.error = error.message || "Could not create this title."; }
      finally { this.titleSaving = false; }
    },
    async updateTitleColor(title) {
      this.error = ""; this.notice = "";
      const color = (title.color || "").toLowerCase();
      if (!/^#[0-9a-f]{6}$/.test(color)) { this.error = "Choose a valid six-digit hex color."; await this.loadAll(); return; }
      const { error } = await supabase.from("titles").update({ color }).eq("id", title.id);
      if (error) { this.error = error.message; await this.loadAll(); return; }
      this.notice = "Title color updated.";
    },
    async awardTitle() {
      this.error = ""; this.notice = "";
      if (!this.titleAwardForm.userId || !this.titleAwardForm.titleId) { this.error = "Choose both an account and a title."; return; }
      this.titleSaving = true;
      try {
        const { error } = await supabase.from("user_titles").insert({ user_id: this.titleAwardForm.userId, title_id: Number(this.titleAwardForm.titleId) });
        if (error && error.code !== "23505") throw error;
        this.notice = error ? "That player already has this title." : "Title awarded.";
        await this.loadAll();
      } catch (error) { this.error = error.message || "Could not award this title."; }
      finally { this.titleSaving = false; }
    },
    async revokeTitle(userId, titleId) {
      this.error = ""; this.notice = "";
      const { error } = await supabase.from("user_titles").delete().eq("user_id", userId).eq("title_id", titleId);
      if (error) { this.error = error.message; return; }
      this.notice = "Title removed from player.";
      await this.loadAll();
    },
    async deleteTitle(title) {
      if (!window.confirm("Delete title " + title.name + " and remove it from all players?")) return;
      this.error = ""; this.notice = "";
      const { error } = await supabase.from("titles").delete().eq("id", title.id);
      if (error) { this.error = error.message; return; }
      this.notice = "Title deleted.";
      await this.loadAll();
    },
    async createAccount() {
      this.error = ""; this.notice = "";
      const username = this.accountForm.username.trim().toLowerCase();
      const displayName = this.accountForm.displayName.trim();
      const email = this.accountForm.email.trim();
      if (!/^[a-z0-9_]{3,20}$/.test(username)) {
        this.error = "Usernames must be 3–20 characters and use only letters, numbers, or underscores.";
        return;
      }
      if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
        this.error = "Enter a valid email address.";
        return;
      }
      this.accountSaving = true;
      try {
        const { data, error } = await supabase.functions.invoke("create-account", {
          body: { username, display_name: displayName, email },
        });
        if (error) {
          let message = data?.error;
          if (!message && error.context && typeof error.context.clone === "function") {
            try { message = (await error.context.clone().json())?.error; } catch {}
          }
          throw new Error(message || error.message || "Could not create the account.");
        }
        if (data?.error) throw new Error(data.error);
        this.accountForm = { username: "", displayName: "", email: "" };
        this.notice = "Account created. An invitation email has been sent so the user can set their password.";
        await this.loadAll();
      } catch (error) {
        this.error = error.message || "Could not create the account.";
      } finally {
        this.accountSaving = false;
      }
    },
    async toggleAdmin(account) {
      this.error = ""; this.notice = "";
      const { error } = await supabase.rpc("set_admin_role", { target_user_id: account.id, make_admin: !account.isAdmin });
      if (error) { this.error = error.message; return; }
      this.notice = account.isAdmin ? "Admin access removed." : "Admin access granted.";
      await this.loadAll();
    },
    async reviewSubmission(item, decision) {
      this.error = ""; this.notice = "";
      const { error } = await supabase.rpc("review_record_submission", { submission_id: item.id, decision });
      if (error) { this.error = error.message; return; }
      this.notice = decision === "approved" ? "Record approved and added to the level." : "Record rejected.";
      await this.loadAll();
    },
    formatDate(value) { return new Date(value).toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" }); },
    formatDateTime(value) { return new Date(value).toLocaleString(undefined, { month: "short", day: "numeric", year: "numeric", hour: "numeric", minute: "2-digit" }); },
    activityIcon(type) { return ({ completion: "🏁", verification: "🎥", achievement: "🏆", map_pack: "📦" })[type] || "•"; },
    activityTitle(item) { return ({ completion: "Level completed", verification: "Level verified", achievement: "Achievement unlocked", map_pack: "Map Pack completed" })[item.event_type] || "Activity"; },
  },
  template: `
    <main class="site-main admin-page">
      <div v-if="checking" class="admin-state">Checking admin access…</div>
      <section v-else-if="!allowed" class="admin-denied">
        <span class="eyebrow">The Bottom List</span><h1 class="page-heading">Admin access required</h1>
        <p>This account does not have permission to use the admin panel.</p>
        <router-link to="/">Back to the list</router-link>
      </section>
      <template v-else>
        <div class="admin-heading"><div><span class="eyebrow">Site management</span><h1 class="page-heading">Admin Panel</h1><p>Manage levels, accounts, and player submissions.</p></div><button class="admin-refresh" @click="loadAll" :disabled="loading">{{ loading ? "Refreshing…" : "Refresh" }}</button></div>
        <div class="admin-tabs">
          <button :class="{ active: activeTab === 'levels' }" @click="activeTab = 'levels'">Levels <span>{{ levels.length }}</span></button>
          <button :class="{ active: activeTab === 'challenge' }" @click="activeTab = 'challenge'">Challenge List <span>{{ challengeLevels.length }}</span></button>
          <button :class="{ active: activeTab === 'map-packs' }" @click="activeTab = 'map-packs'">Map Packs <span>{{ mapPacks.length }}</span></button>
          <button :class="{ active: activeTab === 'accounts' }" @click="activeTab = 'accounts'">Accounts <span>{{ accounts.length }}</span></button>
          <button :class="{ active: activeTab === 'titles' }" @click="activeTab = 'titles'">Titles <span>{{ titles.length }}</span></button>
          <button :class="{ active: activeTab === 'achievements' }" @click="activeTab = 'achievements'">Achievements <span>{{ achievements.length }}</span></button>
          <button :class="{ active: activeTab === 'submissions' }" @click="activeTab = 'submissions'">Submissions <span>{{ pendingAllSubmissions.length }} pending</span></button>
          <button :class="{ active: activeTab === 'activity' }" @click="activeTab = 'activity'">Activity <span>{{ activityEvents.length }}</span></button>
        </div>
        <div v-if="error" class="admin-message admin-error" role="alert">{{ error }}</div>
        <div v-if="notice" class="admin-message admin-success" role="status">{{ notice }}</div>
        <div v-if="loading" class="admin-state">Loading admin data…</div>

        <section v-else-if="activeTab === 'levels'" class="admin-section">
          <div class="admin-section-heading"><div><h2>{{ editingId === null ? "Add a level" : "Edit level" }}</h2><p>Changes are saved directly to the live list.</p></div><button v-if="editingId !== null" class="admin-secondary" @click="resetLevelForm">Cancel edit</button></div>
          <form class="admin-level-form" @submit.prevent="saveLevel">
            <label>Geometry Dash level ID<input v-model="levelForm.id" type="number" min="1" required :disabled="editingId !== null"></label>
            <label>List position <span>Enter the rank this level should have</span><input v-model="levelForm.position" type="number" min="1" :max="editingId === null ? levels.length + 1 : levels.length" step="1" required></label>\n            <label>Level name<input v-model="levelForm.name" maxlength="120" required></label>
            <label>Author<input v-model="levelForm.author"></label>
            <label>Creators <span>Separate multiple names with commas</span><input v-model="levelForm.creators"></label>
            <label>Verifier<input v-model="levelForm.verifier"></label>
            <label>Verification video URL<input v-model="levelForm.verification" type="url" placeholder="https://…"></label>
            <label>Qualifying percent<input v-model="levelForm.percentToQualify" type="number" min="1" max="100" required></label>
            <label>Password<input v-model="levelForm.password"></label>
            <div class="admin-form-actions"><button class="admin-primary" type="submit" :disabled="saving">{{ saving ? "Saving…" : editingId === null ? "Add level" : "Save changes" }}</button></div>
          </form>
          <div class="admin-list-heading"><h2>Current levels</h2><span>{{ levels.length }} total</span></div>
          <div class="admin-data-list">
            <article v-for="(level, index) in levels" :key="level.id" class="admin-data-row">
              <div class="admin-row-main"><span class="admin-row-rank">#{{ index + 1 }}</span><div><strong>{{ level.name }}</strong><small>ID {{ level.id }} · {{ level.author || "Unknown author" }}</small></div></div>
              <div class="admin-row-actions"><button class="admin-secondary" @click="editLevel(level)">Edit</button><button class="admin-danger" @click="deleteLevel(level)">Delete</button></div>
            </article>
            <p v-if="!levels.length" class="admin-empty">No levels yet.</p>
          </div>
        </section>


        <section v-else-if="activeTab === 'challenge'" class="admin-section">
          <div class="admin-section-heading"><div><h2>{{ editingChallengeId === null ? "Add a challenge" : "Edit challenge" }}</h2><p>Manage the separate Challenge List and its player records.</p></div><button v-if="editingChallengeId !== null" class="admin-secondary" @click="resetChallengeForm">Cancel edit</button></div>
          <form class="admin-level-form" @submit.prevent="saveChallengeLevel">
            <label>Geometry Dash level ID<input v-model="challengeForm.id" type="number" min="1" required :disabled="editingChallengeId !== null"></label>
            <label>List position <span>Enter the rank this challenge should have</span><input v-model="challengeForm.position" type="number" min="1" :max="editingChallengeId === null ? challengeLevels.length + 1 : challengeLevels.length" step="1" required></label>
            <label>Challenge name<input v-model="challengeForm.name" maxlength="120" required></label>
            <label>Author<input v-model="challengeForm.author"></label>
            <label>Creators <span>Separate multiple names with commas</span><input v-model="challengeForm.creators"></label>
            <label>Verifier<input v-model="challengeForm.verifier"></label>
            <label>Verification video URL<input v-model="challengeForm.verification" type="url" placeholder="https://…"></label>
            <label>Qualifying percent<input v-model="challengeForm.percentToQualify" type="number" min="1" max="100" required></label>
            <label>Password<input v-model="challengeForm.password"></label>
            <div class="admin-form-actions"><button class="admin-primary" type="submit" :disabled="saving">{{ saving ? "Saving…" : editingChallengeId === null ? "Add challenge" : "Save changes" }}</button></div>
          </form>
          <div class="admin-list-heading"><h2>Current challenges</h2><span>{{ challengeLevels.length }} total</span></div>
          <div class="admin-data-list">
            <article v-for="(level, index) in challengeLevels" :key="level.id" class="admin-data-row">
              <div class="admin-row-main"><span class="admin-row-rank">#{{ index + 1 }}</span><div><strong>{{ level.name }}</strong><small>ID {{ level.id }} · {{ level.author || "Unknown author" }}</small></div></div>
              <div class="admin-row-actions"><button class="admin-secondary" @click="editChallengeLevel(level)">Edit</button><button class="admin-danger" @click="deleteChallengeLevel(level)">Delete</button></div>
            </article>
            <p v-if="!challengeLevels.length" class="admin-empty">No challenges have been added yet.</p>
          </div>
        </section>

        <section v-else-if="activeTab === 'map-packs'" class="admin-section">
          <div class="admin-section-heading"><div><h2>{{ editingMapPackId ? "Edit map pack" : "Create a map pack" }}</h2><p>Each pack belongs to either the Main List or the Challenge List.</p></div><button v-if="editingMapPackId" class="admin-secondary" @click="resetMapPackForm">Cancel edit</button></div>
          <form class="admin-level-form" @submit.prevent="saveMapPack">
            <label>Pack name<input v-model="mapPackForm.name" maxlength="100" placeholder="e.g. Starter Pack" required></label>
            <label>List<select v-model="mapPackForm.listType" @change="mapPackForm.levelIds = []"><option value="main">Main List</option><option value="challenge">Challenge List</option></select></label>
            <label>Bonus points<input v-model="mapPackForm.bonusPoints" type="number" min="1" max="100000" required></label>
            <div class="admin-map-pack-levels">
              <strong>Levels in this pack</strong>
              <p>Choose one or more levels from the selected list. Players must have 100% on every level to earn the bonus.</p>
              <label v-for="level in (mapPackForm.listType === 'main' ? levels : challengeLevels)" :key="level.id" class="admin-map-pack-level">
                <input v-model="mapPackForm.levelIds" type="checkbox" :value="String(level.id)">
                <span>{{ level.name }}</span>
              </label>
              <p v-if="!(mapPackForm.listType === 'main' ? levels : challengeLevels).length" class="admin-empty">There are no levels in this list yet.</p>
            </div>
            <div class="admin-form-actions"><button class="admin-primary" type="submit" :disabled="saving">{{ saving ? "Saving…" : editingMapPackId ? "Save map pack" : "Create map pack" }}</button></div>
          </form>
          <div class="admin-list-heading"><h2>Existing map packs</h2><span>{{ mapPacks.length }} total</span></div>
          <div class="admin-data-list">
            <article v-for="pack in mapPacks" :key="pack.id" class="admin-data-row">
              <div class="admin-row-main"><div><strong>{{ pack.name }}</strong><small>{{ pack.list_type === "main" ? "Main List" : "Challenge List" }} · {{ (pack.level_ids || []).length }} levels · +{{ pack.bonus_points }} points</small></div></div>
              <div class="admin-row-actions"><button class="admin-secondary" @click="editMapPack(pack)">Edit</button><button class="admin-danger" @click="deleteMapPack(pack)">Delete</button></div>
            </article>
            <p v-if="!mapPacks.length" class="admin-empty">No map packs have been created yet.</p>
          </div>
        </section>

        <section v-else-if="activeTab === 'accounts'" class="admin-section">
          <div class="admin-section-heading"><div><h2>Accounts</h2><p>Create accounts and manage administrator access.</p></div><span>{{ accounts.length }} registered</span></div>
          <form class="admin-level-form" @submit.prevent="createAccount">
            <label>Username<input v-model="accountForm.username" type="text" minlength="3" maxlength="20" pattern="[A-Za-z0-9_]{3,20}" placeholder="player_name" autocomplete="off" required></label>
            <label>Display name <span>Optional; can include spaces and capital letters</span><input v-model="accountForm.displayName" type="text" maxlength="32" placeholder="Player Name"></label>
            <label>Email address<input v-model="accountForm.email" type="email" placeholder="player@example.com" autocomplete="off" required></label>
            <div class="admin-form-actions"><button class="admin-primary" type="submit" :disabled="accountSaving">{{ accountSaving ? "Creating account…" : "Create account & send invite" }}</button></div>
            <p class="admin-account-help">The user will receive an email invitation to set their own password. New accounts are not automatically admins.</p>
          </form>
          <div class="admin-data-list">
            <article v-for="account in accounts" :key="account.id" class="admin-data-row">
              <div class="admin-row-main"><div><strong>{{ account.username || "No username" }}</strong><small>Joined {{ formatDate(account.created_at) }} · {{ account.id }}</small></div></div>
              <div class="admin-row-actions"><span v-if="account.isAdmin" class="admin-role-tag">Admin</span><button :class="account.isAdmin ? 'admin-danger' : 'admin-secondary'" @click="toggleAdmin(account)">{{ account.isAdmin ? "Remove admin" : "Make admin" }}</button></div>
            </article>
            <p v-if="!accounts.length" class="admin-empty">No accounts found.</p>
          </div>
          <p class="admin-note">Account deletion, suspension, and email changes require additional secure account-management actions and are not exposed here yet.</p>
        </section>

        <section v-else-if="activeTab === 'titles'" class="admin-section">
          <div class="admin-section-heading"><div><h2>Player titles</h2><p>Create titles and award them to registered players. Players can choose which owned title appears on their profile.</p></div><span>{{ titles.length }} titles</span></div>
          <form class="admin-level-form" @submit.prevent="createTitle">
            <label>New title<input v-model="titleForm.name" maxlength="40" placeholder="e.g. List Veteran" required></label>
            <div class="admin-form-actions"><button class="admin-primary" type="submit" :disabled="titleSaving">{{ titleSaving ? "Saving…" : "Create title" }}</button></div>
          </form>
          <form class="admin-level-form" @submit.prevent="awardTitle">
            <label>Player<select v-model="titleAwardForm.userId" required><option value="" disabled>Select an account</option><option v-for="account in accounts" :key="account.id" :value="account.id">{{ account.username || "Player" }}</option></select></label>
            <label>Title<select v-model="titleAwardForm.titleId" required><option value="" disabled>Select a title</option><option v-for="title in titles" :key="title.id" :value="String(title.id)">{{ title.name }}</option></select></label>
            <div class="admin-form-actions"><button class="admin-primary" type="submit" :disabled="titleSaving || !titles.length || !accounts.length">Award title</button></div>
          </form>
          <div class="admin-list-heading"><h2>Created titles</h2><span>{{ titles.length }} total</span></div>
          <div class="admin-data-list">
            <article v-for="title in titles" :key="title.id" class="admin-data-row">
              <div class="admin-row-main"><div><strong>{{ title.name }}</strong><small>{{ accounts.filter(account => account.awardedTitles.some(item => item.id === title.id)).length }} players have this title</small></div></div>
              <div class="admin-row-actions admin-title-actions"><label class="admin-title-color">Title color <input type="color" :value="title.color || '#ff9f40'" @change="title.color = $event.target.value; updateTitleColor(title)"></label><button class="admin-danger" @click="deleteTitle(title)">Delete title</button></div>
            </article>
            <p v-if="!titles.length" class="admin-empty">No titles created yet.</p>
          </div>
          <div class="admin-list-heading"><h2>Awarded titles</h2><span>{{ accountTitleAwards.length }} awards</span></div>
          <div class="admin-data-list">
            <article v-for="award in accountTitleAwards" :key="award.account.id + '-' + award.title.id" class="admin-data-row">
              <div class="admin-row-main"><div><strong>{{ award.account.username }}</strong><small>{{ award.title.name }}</small></div></div>
              <div class="admin-row-actions"><button class="admin-danger" @click="revokeTitle(award.account.id, award.title.id)">Remove title</button></div>
            </article>
            <p v-if="!accountTitleAwards.length" class="admin-empty">No titles have been awarded yet.</p>
          </div>
        </section>

        <section v-else-if="activeTab === 'achievements'" class="admin-section">
          <div class="admin-section-heading"><div><h2>Achievements</h2><p>Create automatic milestones and manually award badges to players.</p></div><span>{{ achievements.length }} achievements</span></div>
          <form class="admin-level-form" @submit.prevent="createAchievement">
            <label>Achievement name<input v-model="achievementForm.name" maxlength="60" placeholder="e.g. First Steps" required></label>
            <label>Icon / emoji<input v-model="achievementForm.icon" maxlength="12" placeholder="🏆" required></label>
            <label>Description<input v-model="achievementForm.description" maxlength="180" placeholder="What does this achievement mean?"></label>
            <label>Unlock requirement<select v-model="achievementForm.requirementType"><option value="completions">Full level completions</option><option value="verifications">Levels verified</option><option value="map_packs">Map Packs completed</option></select></label>
            <label>Required amount<input v-model="achievementForm.requirementValue" type="number" min="1" max="1000000" required></label>
            <div class="admin-form-actions"><button class="admin-primary" type="submit" :disabled="titleSaving">{{ titleSaving ? "Saving…" : "Create achievement" }}</button></div>
            <p class="admin-account-help">Automatic requirements are checked when a player opens their Achievements page or profile. Admin awards are immediate.</p>
          </form>
          <div class="admin-list-heading"><h2>Award achievement manually</h2></div>
          <form class="admin-level-form" @submit.prevent="awardAchievement">
            <label>Player<select v-model="achievementAwardForm.userId" required><option value="" disabled>Select an account</option><option v-for="account in accounts" :key="account.id" :value="account.id">{{ account.username || "Player" }}</option></select></label>
            <label>Achievement<select v-model="achievementAwardForm.achievementId" required><option value="" disabled>Select an achievement</option><option v-for="item in achievements" :key="item.id" :value="String(item.id)">{{ item.icon }} {{ item.name }}</option></select></label>
            <div class="admin-form-actions"><button class="admin-primary" type="submit" :disabled="!accounts.length || !achievements.length">Award achievement</button></div>
          </form>
          <div class="admin-list-heading"><h2>Achievement catalog</h2><span>{{ achievements.length }} total</span></div>
          <div class="admin-data-list"><article v-for="item in achievements" :key="item.id" class="admin-data-row"><div class="admin-row-main"><span class="admin-achievement-icon">{{ item.icon }}</span><div><strong>{{ item.name }}</strong><small>{{ item.description }} · {{ item.requirement_type }}: {{ item.requirement_value }}</small></div></div><div class="admin-row-actions"><button class="admin-danger" @click="deleteAchievement(item)">Delete</button></div></article><p v-if="!achievements.length" class="admin-empty">No achievements created yet.</p></div>
          <div class="admin-list-heading"><h2>Player awards</h2><span>{{ achievementAwards.length }} awards</span></div>
          <div class="admin-data-list"><article v-for="award in achievementAwards" :key="award.id" class="admin-data-row"><div class="admin-row-main"><span class="admin-achievement-icon">{{ award.achievements?.icon || "🏆" }}</span><div><strong>{{ award.username }}</strong><small>{{ award.achievements?.name || "Achievement" }}</small></div></div><div class="admin-row-actions"><button class="admin-danger" @click="revokeAchievement(award)">Remove award</button></div></article><p v-if="!achievementAwards.length" class="admin-empty">No achievements have been awarded yet.</p></div>
        </section>
        <section v-else-if="activeTab === 'activity'" class="admin-section">
          <div class="admin-section-heading admin-activity-heading"><div><h2>Recent activity</h2><p>Recent completions, verifications, achievement unlocks, and Map Pack completions.</p></div><span>Showing {{ filteredActivityEvents.length }} of {{ activityEvents.length }}</span></div>
          <div class="admin-activity-filter"><label for="activity-filter">Filter activity</label><select id="activity-filter" v-model="activityFilter"><option value="all">All activity</option><option value="completion">Level completions</option><option value="verification">Level verifications</option><option value="achievement">Achievement unlocks</option><option value="map_pack">Map Pack completions</option></select></div>
          <div class="admin-activity-list">
            <article v-for="item in filteredActivityEvents" :key="item.id" class="admin-activity-row">
              <span class="admin-activity-icon">{{ activityIcon(item.event_type) }}</span>
              <div class="admin-activity-content"><strong>{{ activityTitle(item) }}</strong><p><b>{{ item.actor_username || "Player" }}</b> {{ item.details }}</p><small>{{ formatDateTime(item.created_at) }}</small></div>
            </article>
            <p v-if="!activityEvents.length" class="admin-empty">No activity yet. New events will appear here as players make progress.</p>
            <p v-else-if="!filteredActivityEvents.length" class="admin-empty">No events match this filter.</p>
          </div>
        </section>
        <section v-else class="admin-section">
          <div class="admin-section-heading"><div><h2>Record submissions</h2><p>Review Main List and Challenge List proof in one place.</p></div><span>{{ pendingAllSubmissions.length }} awaiting review</span></div>
          <div class="admin-data-list">
            <article v-for="item in allSubmissions" :key="item.listType + '-' + item.id" class="admin-submission-row">
              <div class="admin-submission-info"><div class="admin-submission-title"><strong>{{ item.username }}</strong><span>{{ item.level_name }} · {{ item.percent }}%</span><span class="admin-role-tag">{{ item.listType }}</span><span class="admin-status" :class="'admin-status-' + item.status">{{ item.status }}</span></div><small>{{ formatDate(item.created_at) }}<template v-if="item.refresh_rate"> · {{ item.refresh_rate }}Hz</template></small><a :href="item.proof_url" target="_blank" rel="noopener noreferrer">Open proof ↗</a></div>
              <div v-if="item.status === 'pending'" class="admin-row-actions"><button class="admin-primary" @click="reviewAnySubmission(item, 'approved')">Approve</button><button class="admin-danger" @click="reviewAnySubmission(item, 'rejected')">Deny</button></div>
            </article>
            <p v-if="!allSubmissions.length" class="admin-empty">No submissions yet.</p>
          </div>
        </section>
      </template>
    </main>
  `,
};
