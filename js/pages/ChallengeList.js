import { supabase } from "../supabase.js";

export default {
  data: () => ({ levels: [], selected: 0, search: "", loading: true, error: "" }),
  computed: {
    filteredLevels() {
      const q = this.search.trim().toLowerCase();
      return this.levels.map((level, index) => ({ level, index }))
        .filter(item => !q || item.level.name.toLowerCase().includes(q) ||
          (item.level.author || "").toLowerCase().includes(q));
    },
    currentLevel() { return this.levels[this.selected] || null; },
    videoUrl() {
      if (!this.currentLevel) return "";
      const url = this.currentLevel.verification || "";
      const match = url.match(/(?:youtu\.be\/|youtube\.com\/(?:watch\?v=|embed\/))([^&#?]+)/);
      return match ? "https://www.youtube.com/embed/" + match[1] : "";
    },
    qualifyingPercent() { return Number(this.currentLevel?.percentToQualify || 100); },
    completionPoints() {
      if (!this.currentLevel || !this.levels.length) return 0;
      const base = this.levels.length <= 1 ? 500 : 500 - (490 * this.selected) / (this.levels.length - 1);
      return Math.round(base);
    }
  },
  async mounted() {
    try {
      if (!supabase) throw new Error("The account system is not connected.");
      const { data, error } = await supabase.from("challenge_levels").select("*").order("position", { ascending: true });
      if (error) throw error;
      this.levels = (data || []).map(level => ({
        id: level.id, position: level.position, name: level.name, author: level.author, creators: level.creators,
        verifier: level.verifier, verification: level.verification,
        percentToQualify: level.percent_to_qualify, password: level.password, records: level.records || [],
      }));
    } catch (error) { this.error = error.message || "Something went wrong loading the Challenge List."; }
    finally { this.loading = false; }
  },
  template: `
    <main class="site-main main-list-page">
      <div class="list-page-heading">
        <div><h1 class="page-heading">Challenge List</h1></div>
        <div class="list-count">{{ levels.length }} challenges</div>
      </div>
      <div v-if="loading" class="list-message">Loading the Challenge List…</div>
      <div v-else-if="error" class="list-message error-message">{{ error }}</div>
      <div v-else class="main-list-layout">
        <aside class="level-browser">
          <div class="browser-heading"><h2>Rankings</h2><span>{{ filteredLevels.length }}</span></div>
          <div class="level-search"><input v-model="search" type="search" placeholder="Search challenges or creators…" aria-label="Search challenges"></div>
          <div class="level-list">
            <button v-for="item in filteredLevels" :key="item.level.id || item.index" class="level-row" :class="{ selected: selected === item.index }" @click="selected = item.index">
              <span class="level-rank">{{ item.index + 1 }}</span>
              <span class="level-row-copy"><strong>{{ item.level.name }}</strong><small>{{ item.level.author || "Unknown creator" }}</small></span>
              <span class="level-chevron">›</span>
            </button>
            <p v-if="filteredLevels.length === 0" class="no-results">No challenges match that search.</p>
          </div>
        </aside>
        <section v-if="currentLevel" class="level-detail">
          <div class="detail-topline"><span class="eyebrow">Rank #{{ selected + 1 }}</span><span class="detail-tag">Challenge List</span></div>
          <div class="level-title-block">
            <h2>{{ currentLevel.name }}</h2>
            <div class="level-credits">
              <span><small>Creator</small>{{ currentLevel.creators?.join(", ") || currentLevel.author || "Unknown" }}</span>
              <span><small>Verifier</small><router-link v-if="currentLevel.verifier" :to="'/u/' + encodeURIComponent(currentLevel.verifier)">{{ currentLevel.verifier }}</router-link><template v-else>Unknown</template></span>
            </div>
          </div>
          <div v-if="videoUrl" class="video-frame"><iframe :src="videoUrl" title="Challenge verification video" allowfullscreen loading="lazy"></iframe></div>
          <div v-else class="video-placeholder">No verification video available.</div>
          <div class="level-stats">
            <div><small>Points at 100% / verifier</small><strong>{{ completionPoints }}</strong></div>
            <div><small>Level ID</small><strong>{{ currentLevel.id || "N/A" }}</strong></div>
            <div><small>Password</small><strong>{{ currentLevel.password || "Free to Copy" }}</strong></div>
            <div><small>Qualifying percent</small><strong>{{ qualifyingPercent }}%</strong></div>
          </div>
          <div class="records-heading"><div><h3>Records</h3><p>{{ qualifyingPercent }}% or better to qualify</p></div><span>{{ currentLevel.records?.length || 0 }} records</span></div>
          <div v-if="currentLevel.records?.length" class="records-table">
            <div class="record-row record-header"><span>Progress</span><span>Player</span><span>Refresh rate</span></div>
            <div v-for="(record, i) in [...currentLevel.records].sort((a,b) => b.percent-a.percent)" :key="i" class="record-row">
              <strong>{{ record.percent }}%</strong><span class="record-player-cell"><span v-if="$root.store?.clanTags?.[(record.user || '').toLowerCase()]" class="record-clan-tag">[{{ $root.store.clanTags[(record.user || '').toLowerCase()] }}]</span><router-link :to="'/u/' + encodeURIComponent(record.user)">{{ record.user }}</router-link><a v-if="record.link" :href="record.link" target="_blank" rel="noopener noreferrer">Proof ↗</a></span><span>{{ record.hz ? record.hz + "Hz" : "—" }}</span>
            </div>
          </div>
          <div v-else class="records-empty">No records have been added for this challenge yet.</div>
        </section>
        <section v-else class="level-detail empty-detail">No challenges have been added yet.</section>
      </div>
    </main>
  `
};
