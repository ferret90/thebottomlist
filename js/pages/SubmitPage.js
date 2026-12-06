import { supabase } from "../supabase.js";

export default {
  data: () => ({
    levels: [], challengeLevels: [], submissions: [], user: null, loading: true, submitting: false,
    error: "", notice: "", listType: "main", levelId: "", percent: "", proofUrl: "", refreshRate: "",
  }),
  computed: {
    activeLevels() { return this.listType === "challenge" ? this.challengeLevels : this.levels; },
    selectedLevel() { return this.activeLevels.find(level => String(level.id) === String(this.levelId)) || null; },
    qualifyingPercent() { return Number(this.selectedLevel?.percentToQualify || 100); },
  },
  async mounted() { await Promise.all([this.loadLevels(), this.loadUser()]); },
  methods: {
    async loadLevels() {
      try {
        if (!supabase) throw new Error("The account system is not connected.");
        const [mainResult, challengeResult] = await Promise.all([
          supabase.from("levels").select("id, name, percent_to_qualify").order("position", { ascending: true }),
          supabase.from("challenge_levels").select("id, name, percent_to_qualify").order("position", { ascending: true }),
        ]);
        if (mainResult.error) throw mainResult.error;
        if (challengeResult.error) throw challengeResult.error;
        this.levels = (mainResult.data || []).map(level => ({ ...level, percentToQualify: level.percent_to_qualify }));
        this.challengeLevels = (challengeResult.data || []).map(level => ({ ...level, percentToQualify: level.percent_to_qualify }));
      } catch (error) { this.error = error.message || "Could not load the lists."; }
    },
    async loadUser() {
      if (!supabase) { this.error = "The account system is not connected."; this.loading = false; return; }
      try {
        const { data: { user }, error } = await supabase.auth.getUser();
        if (error) throw error;
        this.user = user;
        if (user) await this.loadSubmissions();
      } catch (error) { this.error = error.message || "Could not check your account."; }
      finally { this.loading = false; }
    },
    async loadSubmissions() {
      if (!this.user) return;
      const [mainResult, challengeResult] = await Promise.all([
        supabase.from("record_submissions").select("id, level_name, percent, status, created_at").eq("user_id", this.user.id).order("created_at", { ascending: false }).limit(20),
        supabase.from("challenge_record_submissions").select("id, level_name, percent, status, created_at").eq("user_id", this.user.id).order("created_at", { ascending: false }).limit(20),
      ]);
      if (mainResult.error) throw mainResult.error;
      if (challengeResult.error) throw challengeResult.error;
      this.submissions = [
        ...(mainResult.data || []).map(item => ({ ...item, listName: "Main List" })),
        ...(challengeResult.data || []).map(item => ({ ...item, listName: "Challenge List" })),
      ].sort((a, b) => new Date(b.created_at) - new Date(a.created_at)).slice(0, 20);
    },
    async submitRecord() {
      this.error = ""; this.notice = "";
      if (!this.user || !this.selectedLevel) { this.error = "Choose a level before submitting."; return; }
      const percent = Number(this.percent);
      const refreshRate = this.refreshRate === "" ? null : Number(this.refreshRate);
      const proofUrl = this.proofUrl.trim();
      if (!Number.isInteger(percent) || percent < this.qualifyingPercent || percent > 100) {
        this.error = "Progress must be between " + this.qualifyingPercent + "% and 100% for this level."; return;
      }
      try {
        const parsedUrl = new URL(proofUrl);
        if (!["http:", "https:"].includes(parsedUrl.protocol)) throw new Error();
      } catch { this.error = "Enter a valid proof link starting with https:// or http://."; return; }
      if (refreshRate !== null && (!Number.isInteger(refreshRate) || refreshRate < 1 || refreshRate > 1000)) {
        this.error = "Refresh rate must be a whole number between 1 and 1000."; return;
      }
      this.submitting = true;
      try {
        const table = this.listType === "challenge" ? "challenge_record_submissions" : "record_submissions";
        const { error } = await supabase.from(table).insert({
          level_id: this.selectedLevel.id, level_name: this.selectedLevel.name,
          percent, proof_url: proofUrl, refresh_rate: refreshRate,
        });
        if (error) throw error;
        await this.loadSubmissions();
        this.levelId = ""; this.percent = ""; this.proofUrl = ""; this.refreshRate = "";
        this.notice = "Record submitted! It is now waiting for moderator review.";
      } catch (error) { this.error = error.message || "Your record could not be submitted."; }
      finally { this.submitting = false; }
    },
    formatDate(value) { return new Date(value).toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" }); },
    statusLabel(status) { return status.charAt(0).toUpperCase() + status.slice(1); },
  },
  template: `
    <main class="site-main submit-page">
      <div class="submit-heading"><span class="eyebrow">The Bottom List</span><h1 class="page-heading">Submit a record</h1><p>Send your progress to the team for review. Approved records can be added to the appropriate list.</p></div>
      <div v-if="loading" class="submit-state">Loading submission page…</div>
      <section v-else-if="!user" class="submit-login-panel"><h2>Log in to submit a record</h2><p>You need a Bottom List account to submit gameplay records.</p><router-link class="submit-primary-button" to="/login">Log in</router-link></section>
      <div v-else class="submit-layout">
        <section class="submit-panel">
          <div class="submit-panel-heading"><h2>New submission</h2><span>Review required</span></div>
          <form class="submit-form" @submit.prevent="submitRecord">
            <label for="submission-list">List</label>
            <select id="submission-list" v-model="listType" @change="levelId = ''" required>
              <option value="main">Main List</option><option value="challenge">Challenge List</option>
            </select>
            <label for="submission-level">Level</label>
            <select id="submission-level" v-model="levelId" required><option value="" disabled>Select a {{ listType === 'challenge' ? 'Challenge List' : 'Main List' }} level</option><option v-for="level in activeLevels" :key="level.id" :value="String(level.id)">{{ level.name }}</option></select>
            <p v-if="!activeLevels.length" class="submit-hint">There are no levels in this list yet.</p>
            <p v-if="selectedLevel" class="submit-hint">{{ qualifyingPercent }}% required to qualify</p>
            <label for="submission-percent">Progress (%)</label><input id="submission-percent" v-model="percent" type="number" min="1" max="100" step="1" placeholder="100" required>
            <label for="submission-proof">Proof link</label><input id="submission-proof" v-model="proofUrl" type="url" maxlength="500" placeholder="https://youtu.be/…" required>
            <p class="submit-hint">Link to a video showing your run. Make sure reviewers can access it.</p>
            <label for="submission-refresh">Refresh rate <span>Optional</span></label><input id="submission-refresh" v-model="refreshRate" type="number" min="1" max="1000" step="1" placeholder="e.g. 360">
            <div v-if="error" class="submit-message submit-error" role="alert">{{ error }}</div>
            <div v-if="notice" class="submit-message submit-success" role="status">{{ notice }}</div>
            <button class="submit-primary-button" type="submit" :disabled="submitting || !activeLevels.length">{{ submitting ? "Submitting…" : "Submit record" }}</button>
          </form>
        </section>
        <section class="submit-panel submit-history-panel">
          <div class="submit-panel-heading"><h2>Your submissions</h2><span>{{ submissions.length }} recent</span></div>
          <div v-if="!submissions.length" class="submit-history-empty"><strong>No submissions yet</strong><p>Your submitted records and their review status will show up here.</p></div>
          <div v-else class="submit-history-list"><article v-for="item in submissions" :key="item.listName + item.id" class="submit-history-item"><div class="submit-history-copy"><strong>{{ item.level_name }}</strong><span>{{ item.listName }} · {{ item.percent }}% · {{ formatDate(item.created_at) }}</span></div><span class="submit-status" :class="'status-' + item.status">{{ statusLabel(item.status) }}</span></article></div>
          <p class="submit-review-note">Submissions stay pending until a moderator reviews them. Approved records are added to their respective list.</p>
        </section>
      </div>
    </main>
  `,
};
