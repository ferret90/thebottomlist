import { supabase } from "../supabase.js";

export default {
  data: () => ({
    activeList: "main",
    loading: true,
    error: "",
    players: { main: [], challenge: [] },
    updatedAt: null,
  }),
  computed: {
    currentPlayers() { return this.players[this.activeList] || []; },
    listLabel() { return this.activeList === "main" ? "Main List" : "Challenge List"; },
  },
  async mounted() { await this.loadLeaderboard(); },
  methods: {
    calculateScores(levels, profiles, packs, listType) {
      const ordered = [...(levels || [])].sort((a, b) => Number(a.position) - Number(b.position));
      const scores = new Map();
      const recordProgress = new Map();
      ordered.forEach((level, index) => {
        const basePoints = ordered.length <= 1
          ? 500
          : Math.round(500 - (490 * index) / (ordered.length - 1));
        const bestByPlayer = new Map();
        for (const record of Array.isArray(level.records) ? level.records : []) {
          const username = (record.user || "").trim().toLowerCase();
          const percent = Math.max(0, Math.min(100, Number(record.percent) || 0));
          if (!username || percent <= 0) continue;
          if (!recordProgress.has(username)) recordProgress.set(username, new Map());
          const playerProgress = recordProgress.get(username);
          playerProgress.set(Number(level.id), Math.max(playerProgress.get(Number(level.id)) || 0, percent));
          const previous = bestByPlayer.get(username) || 0;
          if (percent > previous) bestByPlayer.set(username, percent);
        }
        for (const [username, percent] of bestByPlayer) {
          const points = Math.round(basePoints * percent / 100);
          scores.set(username, (scores.get(username) || 0) + points);
        }

        // A level's verifier earns its full point value on this list.
        const verifier = (level.verifier || "").trim().toLowerCase();
        if (verifier) {
          scores.set(verifier, (scores.get(verifier) || 0) + basePoints);
        }
      });

      // Award each pack's bonus once when a player has a 100% record on every included level.
      for (const pack of (packs || []).filter(item => item.list_type === listType)) {
        const requiredIds = (pack.level_ids || []).map(Number);
        if (!requiredIds.length) continue;
        for (const [username, progress] of recordProgress) {
          if (requiredIds.every(levelId => (progress.get(levelId) || 0) >= 100)) {
            scores.set(username, (scores.get(username) || 0) + Number(pack.bonus_points || 0));
          }
        }
      }

      const profileByUsername = new Map((profiles || [])
        .filter(profile => profile.username)
        .map(profile => [profile.username.toLowerCase(), profile]));
      return [...scores.entries()].map(([username, points]) => {
        const profile = profileByUsername.get(username);
        return {
          username,
          points,
          displayName: profile?.display_name || username,
          avatarUrl: profile?.avatar_url || "",
        };
      }).sort((a, b) => b.points - a.points || a.username.localeCompare(b.username))
        .map((player, index) => ({ ...player, rank: index + 1 }));
    },
    async loadLeaderboard() {
      if (!supabase) {
        this.error = "The leaderboard is unavailable because the account system is not connected.";
        this.loading = false;
        return;
      }
      this.loading = true;
      this.error = "";
      try {
        const [profilesResult, mainResult, challengeResult, packsResult] = await Promise.all([
          supabase.from("profiles").select("username, display_name, avatar_url"),
          supabase.from("levels").select("id, position, records, verifier").order("position", { ascending: true }),
          supabase.from("challenge_levels").select("id, position, records, verifier").order("position", { ascending: true }),
          supabase.from("map_packs").select("id, list_type, level_ids, bonus_points"),
        ]);
        for (const result of [profilesResult, mainResult, challengeResult, packsResult]) {
          if (result.error) throw result.error;
        }
        this.players.main = this.calculateScores(mainResult.data, profilesResult.data, packsResult.data, "main");
        this.players.challenge = this.calculateScores(challengeResult.data, profilesResult.data, packsResult.data, "challenge");
        this.updatedAt = new Date();
      } catch (error) {
        this.error = error?.message || "Could not load the leaderboard.";
      } finally {
        this.loading = false;
      }
    },
  },
  template: `
    <main class="site-main leaderboard-page">
      <header class="leaderboard-heading">
        <div><span class="eyebrow">The Bottom List</span><h1 class="page-heading">Leaderboard</h1>
          <p>Earn points from approved records, level verifications, and completed map pack bonuses. Your best percentage per level counts, and verifiers earn the full level value.</p>
        </div>
        <button class="leaderboard-refresh" @click="loadLeaderboard" :disabled="loading">{{ loading ? "Refreshing…" : "Refresh" }}</button>
      </header>
      <section class="leaderboard-panel">
        <div class="leaderboard-tabs" role="tablist" aria-label="Choose leaderboard">
          <button role="tab" :aria-selected="activeList === 'main'" :class="{ active: activeList === 'main' }" @click="activeList = 'main'">Main List</button>
          <button role="tab" :aria-selected="activeList === 'challenge'" :class="{ active: activeList === 'challenge' }" @click="activeList = 'challenge'">Challenge List</button>
        </div>
        <div class="leaderboard-summary">
          <div><span class="eyebrow">{{ listLabel }} standings</span><h2>Top players</h2></div>
          <span>{{ currentPlayers.length }} {{ currentPlayers.length === 1 ? "player" : "players" }}</span>
        </div>
        <div v-if="loading" class="leaderboard-state">Loading player rankings…</div>
        <div v-else-if="error" class="leaderboard-state leaderboard-error" role="alert">{{ error }}</div>
        <div v-else-if="!currentPlayers.length" class="leaderboard-state">
          <strong>No scores yet</strong><p>Approved records will start appearing here.</p>
        </div>
        <div v-else class="leaderboard-table">
          <div class="leaderboard-row leaderboard-table-head"><span>Rank</span><span>Player</span><span>Points</span></div>
          <router-link v-for="player in currentPlayers" :key="player.username" :to="'/u/' + player.username" class="leaderboard-row leaderboard-player">
            <span class="leaderboard-rank" :class="{ 'top-rank': player.rank <= 3 }">#{{ player.rank }}</span>
            <span class="leaderboard-player-info">
              <img v-if="player.avatarUrl" :src="player.avatarUrl" :alt="" class="leaderboard-avatar">
              <span v-else class="leaderboard-avatar leaderboard-avatar-fallback">{{ player.displayName.slice(0, 1).toUpperCase() }}</span>
              <span><strong><span v-if="$root.store && $root.store.clanTags && $root.store.clanTags[player.username]" class="leaderboard-clan-tag">[{{ $root.store.clanTags[player.username] }}]</span> {{ player.displayName }}</strong><small>@{{ player.username }}</small></span>
            </span>
            <strong class="leaderboard-points">{{ player.points.toLocaleString() }} <small>PTS</small></strong>
          </router-link>
        </div>
        <p class="leaderboard-footnote">Points include your best approved record percentage on each level, full-value points for every level you verify, and map pack bonuses for 100% completion of every level in a pack. Main List and Challenge List scores are separate.</p>
      </section>
    </main>
  `,
};
