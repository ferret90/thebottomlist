import { supabase } from "../supabase.js";

export default {
  data: () => ({
    loading: true, error: "", achievements: [], earnedIds: [], earnedAt: {}, progress: {}, signedIn: false,
  }),
  computed: {
    earnedCount() { return this.achievements.filter(item => this.earnedIds.includes(item.id)).length; },
  },
  async mounted() {
    if (!supabase) { this.error = "Achievements are unavailable because the account system is not connected."; this.loading = false; return; }
    try {
      const { data: { user } } = await supabase.auth.getUser();
      this.signedIn = !!user;
      if (user) {
        const { error: syncError } = await supabase.rpc("sync_my_achievements");
        if (syncError) throw syncError;
      }
      const { data: achievements, error: achievementsError } = await supabase.from("achievements").select("*").eq("is_active", true).order("created_at", { ascending: true });
      if (achievementsError) throw achievementsError;
      this.achievements = achievements || [];
      if (user) {
        const [
          { data: profile, error: profileError },
          { data: mainLevels, error: mainError },
          { data: challengeLevels, error: challengeError },
          { data: mapPacks, error: packsError },
          { data: awards, error: awardsError },
        ] = await Promise.all([
          supabase.from("profiles").select("username").eq("id", user.id).maybeSingle(),
          supabase.from("levels").select("id, verifier, records"),
          supabase.from("challenge_levels").select("id, verifier, records"),
          supabase.from("map_packs").select("id, list_type, level_ids"),
          supabase.from("user_achievements").select("achievement_id, created_at").eq("user_id", user.id),
        ]);
        for (const queryError of [profileError, mainError, challengeError, packsError, awardsError]) {
          if (queryError) throw queryError;
        }

        const username = (profile?.username || "").toLowerCase();
        const isComplete = (level) => (Array.isArray(level.records) ? level.records : []).some(record =>
          (record.user || "").toLowerCase() === username && Number(record.percent) >= 100
        );
        const completionCount = [...(mainLevels || []).filter(isComplete).map(level => "main:" + level.id),
          ...(challengeLevels || []).filter(isComplete).map(level => "challenge:" + level.id)].length;
        const verificationCount = [...(mainLevels || []), ...(challengeLevels || [])]
          .filter(level => (level.verifier || "").toLowerCase() === username).length;
        const packCount = (mapPacks || []).filter(pack => {
          const source = pack.list_type === "challenge" ? challengeLevels : mainLevels;
          return Array.isArray(pack.level_ids) && pack.level_ids.length > 0 &&
            pack.level_ids.every(id => (source || []).some(level => String(level.id) === String(id) && isComplete(level)));
        }).length;

        this.progress = Object.fromEntries(this.achievements.map(item => {
          const value = item.requirement_type === "completions" ? completionCount
            : item.requirement_type === "verifications" ? verificationCount
            : item.requirement_type === "map_packs" ? packCount : 0;
          return [item.id, value];
        }));

        this.earnedIds = (awards || []).map(item => item.achievement_id);
        this.earnedAt = Object.fromEntries((awards || []).map(item => [item.achievement_id, item.created_at]));
        this.earnedIds.forEach(id => {
          const achievement = this.achievements.find(item => item.id === id);
          if (achievement) this.progress[id] = achievement.requirement_value;
        });
      }
    } catch (error) { this.error = error.message || "Could not load achievements."; }
    finally { this.loading = false; }
  },
  methods: {
    requirementText(item) {
      const labels = { completions: "Full level completions", verifications: "Levels verified", map_packs: "Map Packs completed" };
      return (labels[item.requirement_type] || "Requirement") + ": " + item.requirement_value;
    },
    progressValue(item) {
      return Math.min(Number(this.progress[item.id] || 0), Number(item.requirement_value));
    },
    progressPercent(item) {
      const target = Number(item.requirement_value) || 1;
      return Math.min(100, Math.round((Number(this.progress[item.id] || 0) / target) * 100));
    },
    dateText(value) {
      return value ? new Date(value).toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" }) : "";
    },
  },
  template: `
    <main class="site-main achievements-page">
      <header class="achievements-heading">
        <span class="eyebrow">The Bottom List</span>
        <h1 class="page-heading">Achievements</h1>
        <p>Milestones, challenges, and badges earned by the community.</p>
        <div v-if="signedIn" class="achievements-count">{{ earnedCount }} / {{ achievements.length }} earned</div>
        <p v-else class="achievements-login-note"><router-link to="/login">Log in</router-link> to track your achievements.</p>
      </header>
      <div v-if="loading" class="achievements-state">Loading achievements…</div>
      <div v-else-if="error" class="achievements-state achievements-error">{{ error }}</div>
      <div v-else-if="!achievements.length" class="achievements-state">No achievements have been added yet.</div>
      <section v-else class="achievement-grid">
        <article v-for="item in achievements" :key="item.id" class="achievement-card" :class="{ earned: earnedIds.includes(item.id) }">
          <div class="achievement-icon">{{ item.icon }}</div>
          <div class="achievement-card-copy">
            <div class="achievement-card-title"><h2>{{ item.name }}</h2><span v-if="earnedIds.includes(item.id)" class="achievement-earned-label">Earned</span></div>
            <p>{{ item.description || "A special achievement on The Bottom List." }}</p>
            <small>{{ requirementText(item) }}</small>
            <div v-if="signedIn" class="achievement-progress">
              <div class="achievement-progress-label"><span>{{ progressValue(item) }} / {{ item.requirement_value }}</span><span>{{ progressPercent(item) }}%</span></div>
              <div class="achievement-progress-track"><span :style="{ width: progressPercent(item) + '%' }"></span></div>
            </div>
            <small v-if="earnedIds.includes(item.id) && earnedAt[item.id]" class="achievement-earned-date">Unlocked {{ dateText(earnedAt[item.id]) }}</small>
          </div>
          <span v-if="earnedIds.includes(item.id)" class="achievement-check">✓</span>
          <span v-else class="achievement-lock">Locked</span>
        </article>
      </section>
    </main>
  `,
};
