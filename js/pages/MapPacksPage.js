import { supabase } from "../supabase.js";

export default {
  data: () => ({ packs: [], levels: { main: [], challenge: [] }, loading: true, error: "" }),
  async mounted() {
    try {
      if (!supabase) throw new Error("The account system is not connected.");
      const [packsResult, mainResult, challengeResult] = await Promise.all([
        supabase.from("map_packs").select("*").order("created_at", { ascending: false }),
        supabase.from("levels").select("id, name, position").order("position", { ascending: true }),
        supabase.from("challenge_levels").select("id, name, position").order("position", { ascending: true }),
      ]);
      for (const result of [packsResult, mainResult, challengeResult]) if (result.error) throw result.error;
      this.packs = packsResult.data || [];
      this.levels.main = mainResult.data || [];
      this.levels.challenge = challengeResult.data || [];
    } catch (error) {
      this.error = error.message || "Could not load map packs.";
    } finally {
      this.loading = false;
    }
  },
  methods: {
    packLevels(pack) {
      const source = this.levels[pack.list_type] || [];
      const byId = new Map(source.map(level => [Number(level.id), level]));
      return (pack.level_ids || []).map(id => byId.get(Number(id))).filter(Boolean);
    },
  },
  template: `
    <main class="site-main map-packs-page">
      <header class="map-packs-heading">
        <div><span class="eyebrow">The Bottom List</span><h1 class="page-heading">Map Packs</h1><p>Complete every level in a pack at 100% to earn its bonus points on that list's leaderboard.</p></div>
      </header>
      <div v-if="loading" class="map-packs-state">Loading map packs…</div>
      <div v-else-if="error" class="map-packs-state map-packs-error" role="alert">{{ error }}</div>
      <div v-else-if="!packs.length" class="map-packs-state"><strong>No map packs yet</strong><p>Map packs created by admins will appear here.</p></div>
      <section v-else class="map-packs-grid">
        <article v-for="pack in packs" :key="pack.id" class="map-pack-card">
          <div class="map-pack-card-top"><span class="map-pack-list-tag">{{ pack.list_type === "main" ? "Main List" : "Challenge List" }}</span><span class="map-pack-bonus">+{{ pack.bonus_points }} PTS</span></div>
          <h2>{{ pack.name }}</h2>
          <p class="map-pack-count">{{ packLevels(pack).length }} levels · Complete all at 100%</p>
          <ol class="map-pack-levels">
            <li v-for="(level, index) in packLevels(pack)" :key="level.id">
              <span>{{ level.name }}</span><small>#{{ Number(level.position) + 1 }}</small>
            </li>
          </ol>
        </article>
      </section>
    </main>
  `,
};
