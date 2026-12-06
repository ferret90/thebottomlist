import { supabase } from "../supabase.js";

export default {
  data: () => ({
    loading: true, comparing: false, error: "", firstInput: "", secondInput: "",
    players: [], profiles: [], mainLevels: [], challengeLevels: [], packs: [],
    achievementCounts: {}, comparison: null,
  }),
  async mounted() { this.firstInput = String(this.$route.query.player || ""); await this.loadData(); },
  methods: {
    async loadData() {
      if (!supabase) { this.error = "Player comparison is unavailable because the account system is not connected."; this.loading = false; return; }
      this.loading = true; this.error = "";
      try {
        const [profilesResult, mainResult, challengeResult, packsResult, awardsResult] = await Promise.all([
          supabase.from("profiles").select("id, username, display_name, avatar_url").order("username"),
          supabase.from("levels").select("id, name, position, verifier, records").order("position", { ascending: true }),
          supabase.from("challenge_levels").select("id, name, position, verifier, records").order("position", { ascending: true }),
          supabase.from("map_packs").select("id, list_type, level_ids, bonus_points"),
          supabase.from("user_achievements").select("user_id"),
        ]);
        for (const result of [profilesResult, mainResult, challengeResult, packsResult, awardsResult]) if (result.error) throw result.error;
        this.profiles = profilesResult.data || [];
        this.mainLevels = mainResult.data || [];
        this.challengeLevels = challengeResult.data || [];
        this.packs = packsResult.data || [];
        this.achievementCounts = {};
        for (const award of awardsResult.data || []) this.achievementCounts[award.user_id] = (this.achievementCounts[award.user_id] || 0) + 1;
        const names = new Map();
        for (const profile of this.profiles) {
          const username = (profile.username || "").trim();
          if (username) names.set(username.toLowerCase(), { username, displayName: profile.display_name || username, avatarUrl: profile.avatar_url || "", id: profile.id });
        }
        for (const level of [...this.mainLevels, ...this.challengeLevels]) {
          if (level.verifier) {
            const username = level.verifier.trim();
            if (username && !names.has(username.toLowerCase())) names.set(username.toLowerCase(), { username, displayName: username, avatarUrl: "", id: null });
          }
          for (const record of Array.isArray(level.records) ? level.records : []) {
            const username = (record.user || "").trim();
            if (username && !names.has(username.toLowerCase())) names.set(username.toLowerCase(), { username, displayName: username, avatarUrl: "", id: null });
          }
        }
        this.players = [...names.values()].sort((a, b) => a.username.localeCompare(b.username));
      } catch (error) { this.error = error?.message || "Could not load player data."; }
      finally { this.loading = false; }
    },
    findPlayer(value) {
      const query = (value || "").trim().replace(/^@/, "").toLowerCase();
      return this.players.find(player => player.username.toLowerCase() === query) || null;
    },
    buildStats(player) {
      const username = player.username.toLowerCase();
      let points = 0, mainCompletions = 0, challengeCompletions = 0, verifications = 0, recordsSubmitted = 0;
      let highestCompleted = null;
      const progressByList = { main: new Map(), challenge: new Map() };
      const summarize = (levels, listType) => {
        const ordered = [...levels].sort((a, b) => Number(a.position) - Number(b.position));
        ordered.forEach((level, index) => {
          const basePoints = ordered.length <= 1 ? 500 : Math.round(500 - (490 * index) / (ordered.length - 1));
          const records = (Array.isArray(level.records) ? level.records : []).filter(record => (record.user || "").trim().toLowerCase() === username);
          recordsSubmitted += records.length;
          const best = records.reduce((value, record) => Math.max(value, Math.max(0, Math.min(100, Number(record.percent) || 0))), 0);
          if (best > 0) { points += Math.round(basePoints * best / 100); progressByList[listType].set(Number(level.id), best); }
          if (best >= 100) {
            if (listType === "main") mainCompletions += 1; else challengeCompletions += 1;
            if (!highestCompleted) highestCompleted = { name: level.name, position: Number(level.position) + 1, listType };
          }
          if (username && (level.verifier || "").trim().toLowerCase() === username) { points += basePoints; verifications += 1; }
        });
      };
      summarize(this.mainLevels, "main");
      summarize(this.challengeLevels, "challenge");
      for (const pack of this.packs) {
        const ids = (pack.level_ids || []).map(Number);
        if (ids.length && ids.every(id => (progressByList[pack.list_type] || new Map()).get(id) >= 100)) points += Number(pack.bonus_points || 0);
      }
      const completedPacks = this.packs.filter(pack => {
        const source = pack.list_type === "main" ? this.mainLevels : this.challengeLevels;
        const byId = new Map(source.map(level => [Number(level.id), level]));
        const ids = (pack.level_ids || []).map(Number);
        return ids.length > 0 && ids.every(id => {
          const level = byId.get(id);
          return level && (Array.isArray(level.records) ? level.records : []).some(record => (record.user || "").trim().toLowerCase() === username && Number(record.percent) >= 100);
        });
      }).length;
      return {
        ...player, points, mainCompletions, challengeCompletions, verifications, mapPacks: completedPacks,
        achievements: player.id ? (this.achievementCounts[player.id] || 0) : 0, recordsSubmitted, highestCompleted,
      };
    },
    comparePlayers() {
      this.error = "";
      const first = this.findPlayer(this.firstInput), second = this.findPlayer(this.secondInput);
      if (!first || !second) { this.error = "Choose two players from the suggestions. You can also type an exact username."; this.comparison = null; return; }
      if (first.username.toLowerCase() === second.username.toLowerCase()) { this.error = "Choose two different players to compare."; this.comparison = null; return; }
      this.comparing = true;
      this.comparison = { first: this.buildStats(first), second: this.buildStats(second) };
      this.comparing = false;
    },
    statRows(player) {
      return [
        { label: "Total points", value: player.points.toLocaleString() },
        { label: "Main List completions", value: player.mainCompletions },
        { label: "Challenge completions", value: player.challengeCompletions },
        { label: "Levels verified", value: player.verifications },
        { label: "Map Packs completed", value: player.mapPacks },
        { label: "Achievements earned", value: player.achievements },
        { label: "Records submitted", value: player.recordsSubmitted },
        { label: "Highest-ranked completion", value: player.highestCompleted ? "#" + player.highestCompleted.position + " · " + player.highestCompleted.name : "—" },
      ];
    },
  },
  template: `
    <main class="site-main compare-page">
      <header class="compare-heading">
        <span class="eyebrow">The Bottom List</span>
        <h1 class="page-heading">Player Comparison</h1>
        <p>Put two players head to head and see how their progress stacks up.</p>
      </header>
      <section class="compare-picker">
        <div class="compare-input-wrap"><label for="compare-first">First player</label><input id="compare-first" v-model="firstInput" list="compare-player-options" placeholder="Enter a username…" @keydown.enter="comparePlayers"></div>
        <span class="compare-picker-versus">VS</span>
        <div class="compare-input-wrap"><label for="compare-second">Second player</label><input id="compare-second" v-model="secondInput" list="compare-player-options" placeholder="Enter a username…" @keydown.enter="comparePlayers"></div>
        <datalist id="compare-player-options"><option v-for="player in players" :key="player.username" :value="player.username"></option></datalist>
        <button class="compare-button" :disabled="loading || comparing" @click="comparePlayers">{{ comparing ? "Comparing…" : "Compare players" }}</button>
      </section>
      <div v-if="loading" class="compare-state">Loading player data…</div>
      <div v-else-if="error" class="compare-state compare-error" role="alert">{{ error }}</div>
      <section v-if="comparison" class="compare-results">
        <div class="compare-player-headings">
          <div class="compare-player-heading">
            <img v-if="comparison.first.avatarUrl" :src="comparison.first.avatarUrl" alt="" class="compare-avatar">
            <span v-else class="compare-avatar compare-avatar-fallback">{{ comparison.first.username.slice(0,1).toUpperCase() }}</span>
            <div><strong>{{ comparison.first.displayName }}</strong><small>@{{ comparison.first.username }}</small></div>
          </div>
          <span class="compare-vs">VS</span>
          <div class="compare-player-heading compare-player-heading-right">
            <img v-if="comparison.second.avatarUrl" :src="comparison.second.avatarUrl" alt="" class="compare-avatar">
            <span v-else class="compare-avatar compare-avatar-fallback">{{ comparison.second.username.slice(0,1).toUpperCase() }}</span>
            <div><strong>{{ comparison.second.displayName }}</strong><small>@{{ comparison.second.username }}</small></div>
          </div>
        </div>
        <div class="compare-stat-table">
          <div v-for="(row, index) in statRows(comparison.first)" :key="row.label" class="compare-stat-row">
            <strong class="compare-stat-value">{{ row.value }}</strong><span class="compare-stat-label">{{ row.label }}</span>
            <strong class="compare-stat-value compare-stat-value-right">{{ statRows(comparison.second)[index].value }}</strong>
          </div>
        </div>
        <p class="compare-footnote">Statistics use approved list records, level verification credits, and completed Map Pack bonuses. Community players without registered accounts can be compared too; they won't have account-only achievements.</p>
      </section>
      <div v-else-if="!loading && !error" class="compare-state"><strong>Ready for a matchup?</strong><p>Choose two players above to see their stats side by side.</p></div>
    </main>
  `,
};
