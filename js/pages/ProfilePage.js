import { supabase } from "../supabase.js";

const MAX_IMAGE_SIZE = 5 * 1024 * 1024;
const MAX_BACKGROUND_SIZE = 10 * 1024 * 1024;
const ALLOWED_IMAGE_TYPES = ["image/jpeg", "image/png", "image/webp", "image/gif"];

export default {
  data: () => ({
    profile: null,
    loading: true,
    error: "",
    notice: "",
    saving: false,
    uploading: "",
    editOpen: false,
    bio: "",
    displayName: "",
    socialUrl: "",
    availableTitles: [],
    selectedTitleId: "",
    activity: [],
    activityLoading: false,
    achievements: [],
    stats: null,
  }),
  computed: {
    routeUsername() {
      return (this.$route.params.username || "").trim().toLowerCase();
    },
    isOwnProfile() {
      return Boolean(this.profile && this.$root.store?.user?.id === this.profile.id);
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
    safeSocialUrl() {
      const value = (this.profile?.social_url || "").trim();
      if (!value) return "";
      try {
        const parsed = new URL(value);
        return ["http:", "https:"].includes(parsed.protocol) ? parsed.href : "";
      } catch {
        return "";
      }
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
      this.notice = "";
      this.profile = null;

      if (!supabase) {
        this.error = "Profiles are unavailable because the account system is not connected.";
        this.loading = false;
        return;
      }

      try {
        let query = supabase.from("profiles").select("id, username, display_name, created_at, bio, social_url, avatar_url, banner_url, background_url, active_title_id");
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

        let { data, error } = await query.maybeSingle();
        if (error) throw error;
        if (!data && this.routeUsername) {
          const [mainLevels, challengeLevels] = await Promise.all([
            supabase.from("levels").select("name, verifier, records"),
            supabase.from("challenge_levels").select("name, verifier, records"),
          ]);
          if (mainLevels.error) throw mainLevels.error;
          if (challengeLevels.error) throw challengeLevels.error;
          const allLevels = [
            ...(mainLevels.data || []),
            ...(challengeLevels.data || []),
          ];
          let matchedName = "";
          for (const level of allLevels) {
            const verifier = (level.verifier || "").trim();
            const record = (level.records || []).find(item =>
              (item.user || "").trim().toLowerCase() === this.routeUsername
            );
            if (verifier.toLowerCase() === this.routeUsername) matchedName = verifier;
            if (record && !matchedName) matchedName = (record.user || "").trim();
          }
          if (matchedName) {
            data = {
              id: null,
              username: matchedName,
              display_name: matchedName,
              created_at: null,
              bio: "",
              social_url: "",
              avatar_url: "",
              banner_url: "",
              is_community: true,
            };
          }
        }
        this.profile = data;
        this.bio = data?.bio || "";
        if (data) await this.loadActivity();
        else this.activity = [];
        this.displayName = data?.display_name || "";
        this.socialUrl = data?.social_url || "";
        this.selectedTitleId = data?.active_title_id ? String(data.active_title_id) : "";
        this.availableTitles = [];
        if (data?.id && this.isOwnProfile) {
          const { data: owned, error: ownedError } = await supabase.from("user_titles").select("title_id, titles(id, name)").eq("user_id", data.id);
          if (ownedError) throw ownedError;
          this.availableTitles = (owned || []).map(item => item.titles).filter(Boolean).sort((x, y) => x.name.localeCompare(y.name));
        }
        if (data?.active_title_id) {
          const { data: activeTitle, error: titleError } = await supabase.from("titles").select("name, color").eq("id", data.active_title_id).maybeSingle();
          if (titleError) throw titleError;
          this.profile.active_title_name = activeTitle?.name || "";
          this.profile.active_title_color = activeTitle?.color || "";
        }
        this.achievements = [];
        if (data?.id) {
          if (this.isOwnProfile) {
            const { error: syncError } = await supabase.rpc("sync_my_achievements");
            if (syncError) throw syncError;
          }
          const { data: earned, error: earnedError } = await supabase.from("user_achievements").select("achievement_id, created_at, achievements(id, name, description, icon)").eq("user_id", data.id).order("created_at", { ascending: false });
          if (earnedError) throw earnedError;
          this.achievements = (earned || []).map(item => ({ ...item.achievements, earned_at: item.created_at })).filter(item => item.id);
        }
      } catch (error) {
        this.error = error?.message || "Could not load this profile.";
      } finally {
        this.loading = false;
      }
    },
    async loadActivity() {
      if (!this.profile || !supabase) return;
      this.activityLoading = true;
      try {
        const [mainResult, challengeResult, packsResult] = await Promise.all([
          supabase.from("levels").select("id, name, position, verifier, verification, records").order("position", { ascending: true }),
          supabase.from("challenge_levels").select("id, name, position, verifier, verification, records").order("position", { ascending: true }),
          supabase.from("map_packs").select("id, list_type, level_ids, bonus_points"),
        ]);
        if (mainResult.error) throw mainResult.error;
        if (challengeResult.error) throw challengeResult.error;
        if (packsResult.error) throw packsResult.error;
        const username = (this.profile.username || "").trim().toLowerCase();
        const mainLevels = mainResult.data || [];
        const challengeLevels = challengeResult.data || [];
        const packs = packsResult.data || [];
        const summarizeList = (levels, listType) => {
          const ordered = [...levels].sort((a, b) => Number(a.position) - Number(b.position));
          let points = 0, completions = 0, recordsSubmitted = 0, verifications = 0, highestCompleted = null;
          const progress = new Map();
          ordered.forEach((level, index) => {
            const basePoints = ordered.length <= 1 ? 500 : Math.round(500 - (490 * index) / (ordered.length - 1));
            const playerRecords = (Array.isArray(level.records) ? level.records : []).filter(record => (record.user || "").trim().toLowerCase() === username);
            recordsSubmitted += playerRecords.length;
            const bestPercent = playerRecords.reduce((best, record) => Math.max(best, Math.max(0, Math.min(100, Number(record.percent) || 0))), 0);
            if (bestPercent > 0) { points += Math.round(basePoints * bestPercent / 100); progress.set(Number(level.id), bestPercent); }
            if (bestPercent >= 100) {
              completions += 1;
              if (!highestCompleted) highestCompleted = { name: level.name, position: Number(level.position) + 1, listType };
            }
            if (username && (level.verifier || "").trim().toLowerCase() === username) { points += basePoints; verifications += 1; }
          });
          for (const pack of packs.filter(item => item.list_type === listType)) {
            const ids = (pack.level_ids || []).map(Number);
            if (ids.length && ids.every(id => (progress.get(id) || 0) >= 100)) points += Number(pack.bonus_points || 0);
          }
          return { points, completions, recordsSubmitted, verifications, highestCompleted };
        };
        const mainStats = summarizeList(mainLevels, "main");
        const challengeStats = summarizeList(challengeLevels, "challenge");
        const completedPacks = packs.filter(pack => {
          const source = pack.list_type === "main" ? mainLevels : challengeLevels;
          const byId = new Map(source.map(level => [Number(level.id), level]));
          const ids = (pack.level_ids || []).map(Number);
          return ids.length > 0 && ids.every(id => {
            const level = byId.get(id);
            return level && (Array.isArray(level.records) ? level.records : []).some(record =>
              (record.user || "").trim().toLowerCase() === username && Number(record.percent) >= 100
            );
          });
        }).length;
        const highestCompleted = [mainStats.highestCompleted, challengeStats.highestCompleted].filter(Boolean).sort((a, b) => a.position - b.position)[0] || null;
        this.stats = {
          points: mainStats.points + challengeStats.points,
          mainCompletions: mainStats.completions,
          challengeCompletions: challengeStats.completions,
          verifications: mainStats.verifications + challengeStats.verifications,
          mapPacks: completedPacks,
          recordsSubmitted: mainStats.recordsSubmitted + challengeStats.recordsSubmitted,
          highestCompleted,
        };
        const collect = (levels, listType) => (levels || []).flatMap(level => {
          const records = (Array.isArray(level.records) ? level.records : [])
            .filter(record => (record.user || "").trim().toLowerCase() === username)
            .map((record, index) => ({
              key: listType + "-record-" + level.id + "-" + index,
              levelId: level.id,
              levelName: level.name,
              position: Number(level.position || 0) + 1,
              listType,
              type: "Record",
              percent: Number(record.percent || 0),
              refreshRate: record.hz || null,
              proofUrl: record.link || "",
              createdAt: record.created_at || null,
            }));
          const verified = (level.verifier || "").trim().toLowerCase() === username
            ? [{
                key: listType + "-verified-" + level.id,
                levelId: level.id,
                levelName: level.name,
                position: Number(level.position || 0) + 1,
                listType,
                type: "Verified",
                percent: null,
                refreshRate: null,
                proofUrl: level.verification || "",
                createdAt: null,
              }]
            : [];
          return [...records, ...verified];
        });
        this.activity = [
          ...collect(mainLevels, "Main List"),
          ...collect(challengeLevels, "Challenge List"),
        ].sort((a, b) => {
          if (a.createdAt && b.createdAt) return new Date(b.createdAt) - new Date(a.createdAt);
          if (a.createdAt) return -1;
          if (b.createdAt) return 1;
          return a.listType.localeCompare(b.listType) || a.position - b.position;
        });
      } catch (error) {
        this.error = error?.message || "Could not load player activity.";
      } finally {
        this.activityLoading = false;
      }
    },
    formatActivityDate(value) {
      if (!value) return "";
      return new Date(value).toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" });
    },
    async saveProfile() {
      if (!this.profile || !this.isOwnProfile || !supabase) return;
      this.error = "";
      this.notice = "";
      const bio = this.bio.trim();
      const displayName = this.displayName.trim();
      const socialUrl = this.socialUrl.trim();

      if (displayName.length > 32) {
        this.error = "Your display name must be 32 characters or fewer.";
        return;
      }
      if (bio.length > 300) {
        this.error = "Your bio must be 300 characters or fewer.";
        return;
      }
      if (socialUrl && !/^https?:\/\//i.test(socialUrl)) {
        this.error = "Your social link must start with https:// or http://.";
        return;
      }
      if (socialUrl.length > 200) {
        this.error = "Your social link must be 200 characters or fewer.";
        return;
      }

      this.saving = true;
      try {
        const { data, error } = await supabase
          .from("profiles")
          .update({ display_name: displayName, bio, social_url: socialUrl })
          .eq("id", this.profile.id)
          .select("id, username, display_name, created_at, bio, social_url, avatar_url, banner_url, background_url, active_title_id")
          .single();
        if (error) throw error;
        this.profile = data;
        if (this.$root.store) this.$root.store.displayName = data.display_name || "";
        const { error: titleError } = await supabase.rpc("set_my_profile_title", { selected_title_id: this.selectedTitleId ? Number(this.selectedTitleId) : null });
        if (titleError) throw titleError;
        this.profile.active_title_id = this.selectedTitleId ? Number(this.selectedTitleId) : null;
        this.profile.active_title_name = this.availableTitles.find(item => String(item.id) === this.selectedTitleId)?.name || "";
        this.editOpen = false;
        this.notice = "Profile details saved.";
      } catch (error) {
        this.error = error?.message || "Could not save your profile.";
      } finally {
        this.saving = false;
      }
    },
    async uploadImage(event, kind) {
      const file = event.target.files?.[0];
      event.target.value = "";
      if (!file || !this.profile || !this.isOwnProfile || !supabase) return;

      if (!ALLOWED_IMAGE_TYPES.includes(file.type)) {
        this.error = "Choose a JPG, PNG, WebP, or GIF image.";
        return;
      }
      const maxSize = kind === "background" ? MAX_BACKGROUND_SIZE : MAX_IMAGE_SIZE;
      if (file.size > maxSize) {
        this.error = kind === "background" ? "Profile backgrounds must be 10 MB or smaller." : "Images must be 5 MB or smaller.";
        return;
      }

      this.error = "";
      this.notice = "";
      this.uploading = kind;
      try {
        const extension = ({ "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp", "image/gif": "gif" })[file.type];
        const path = this.profile.id + "/" + kind + "-" + Date.now() + "." + extension;
        const { error: uploadError } = await supabase.storage
          .from("profile-media")
          .upload(path, file, { contentType: file.type, upsert: false });
        if (uploadError) throw uploadError;

        const { data: publicData } = supabase.storage.from("profile-media").getPublicUrl(path);
        const field = kind === "avatar" ? "avatar_url" : kind === "banner" ? "banner_url" : "background_url";
        const { data, error } = await supabase
          .from("profiles")
          .update({ [field]: publicData.publicUrl })
          .eq("id", this.profile.id)
          .select("id, username, display_name, created_at, bio, social_url, avatar_url, banner_url, background_url, active_title_id")
          .single();
        if (error) throw error;
        this.profile = data;
        if (kind === "avatar" && this.$root.store) this.$root.store.avatarUrl = data.avatar_url || "";
        this.notice = kind === "avatar" ? "Profile picture updated." : kind === "banner" ? "Profile banner updated." : "Profile background updated.";
      } catch (error) {
        this.error = error?.message || "Image upload failed.";
      } finally {
        this.uploading = "";
      }
    },
    async removeImage(kind) {
      if (!this.profile || !this.isOwnProfile || !supabase) return;
      const field = kind === "avatar" ? "avatar_url" : kind === "banner" ? "banner_url" : "background_url";
      const currentUrl = this.profile[field];
      if (!currentUrl) return;
      this.error = "";
      this.notice = "";
      try {
        const marker = "/storage/v1/object/public/profile-media/";
        const position = currentUrl.indexOf(marker);
        if (position >= 0) {
          const path = decodeURIComponent(currentUrl.slice(position + marker.length));
          const { error: removeError } = await supabase.storage.from("profile-media").remove([path]);
          if (removeError) throw removeError;
        }
        const { data, error } = await supabase
          .from("profiles")
          .update({ [field]: null })
          .eq("id", this.profile.id)
          .select("id, username, display_name, created_at, bio, social_url, avatar_url, banner_url, background_url, active_title_id")
          .single();
        if (error) throw error;
        this.profile = data;
        if (kind === "avatar" && this.$root.store) this.$root.store.avatarUrl = data.avatar_url || "";
        this.notice = kind === "avatar" ? "Profile picture removed." : kind === "banner" ? "Profile banner removed." : "Profile background removed.";
      } catch (error) {
        this.error = error?.message || "Could not remove this image.";
      }
    },
  },
  template: `
    <main class="site-main profile-page" :class="{ 'has-profile-background': !!profile?.background_url }" :style="profile?.background_url ? { backgroundImage: 'linear-gradient(rgba(15,15,15,.06), rgba(15,15,15,.18)), url(' + JSON.stringify(profile.background_url) + ')', backgroundSize: 'cover', backgroundPosition: 'center top' } : {}">
      <div v-if="loading" class="profile-state">Loading profile…</div>
      <section v-else-if="error && !profile" class="profile-state profile-error" role="alert">{{ error }}</section>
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
        <div class="profile-cover" :style="profile.banner_url ? { backgroundImage: 'url(' + JSON.stringify(profile.banner_url) + ')' } : {}"></div>
        <section class="profile-card">
          <div class="profile-avatar">
            <img v-if="profile.avatar_url" :src="profile.avatar_url" :alt="profile.username + ' profile picture'">
            <span v-else>{{ initials }}</span>
          </div>
          <div class="profile-identity">
            <span class="eyebrow" :style="profile.active_title_name && profile.active_title_color ? { color: profile.active_title_color } : {}">{{ profile.is_community ? "Community profile · Not registered" : (profile.active_title_name || "Bottom Lister") }}</span>
            <h1 class="page-heading"><span v-if="$root.store && $root.store.clanTags && $root.store.clanTags[profile.username.toLowerCase()]" class="profile-clan-tag">[{{ $root.store.clanTags[profile.username.toLowerCase()] }}]</span> {{ profile.display_name || profile.username || "Player" }}</h1>
            <p class="profile-handle">@{{ profile.username || "player" }}</p>
          </div>
          <div class="profile-card-actions">
            <router-link class="profile-card-action" :to="{ path: '/compare', query: { player: profile.username } }">Compare</router-link>
            <router-link v-if="isOwnProfile" class="profile-card-action" to="/achievements">Achievements</router-link>
            <span v-if="isOwnProfile" class="profile-owner-tag">Your profile</span>
          </div>
        </section>

        <div v-if="error" class="profile-inline-message profile-inline-error" role="alert">{{ error }}</div>
        <div v-if="notice" class="profile-inline-message profile-inline-success" role="status">{{ notice }}</div>

        <section v-if="isOwnProfile" class="profile-customize-panel">
          <div class="profile-section-heading">
            <div><h2>Customize profile</h2><p>Make your player page yours.</p></div>
            <button class="profile-edit-toggle" @click="editOpen = !editOpen">{{ editOpen ? "Close" : "Edit details" }}</button>
          </div>
          <div v-if="editOpen" class="profile-edit-form">
            <label for="profile-display-name">Display name <span>{{ displayName.length }}/32</span></label>
            <input id="profile-display-name" v-model="displayName" maxlength="32" type="text" placeholder="Your display name">
            <label for="profile-title">Profile title <span>Choose a title you have been awarded</span></label>
            <select id="profile-title" v-model="selectedTitleId">
              <option value="">The Bottom List player</option>
              <option v-for="title in availableTitles" :key="title.id" :value="String(title.id)">{{ title.name }}</option>
            </select>
            <label for="profile-bio">Bio <span>{{ bio.length }}/300</span></label>
            <textarea id="profile-bio" v-model="bio" maxlength="300" rows="3" placeholder="Tell the community a little about yourself…"></textarea>
            <label for="profile-social">Social link <span>Optional</span></label>
            <input id="profile-social" v-model="socialUrl" maxlength="200" type="url" placeholder="https://…">
            <button class="profile-action" :disabled="saving" @click="saveProfile">{{ saving ? "Saving…" : "Save details" }}</button>
          </div>
          <div class="profile-image-controls">
            <div class="profile-image-control">
              <div><strong>Profile picture</strong><p>JPG, PNG, WebP, or GIF · up to 5 MB</p></div>
              <label class="profile-upload-button" :class="{ disabled: uploading === 'avatar' }">
                {{ uploading === "avatar" ? "Uploading…" : "Upload picture" }}
                <input type="file" accept="image/jpeg,image/png,image/webp,image/gif" :disabled="!!uploading" @change="uploadImage($event, 'avatar')">
              </label>
              <button v-if="profile.avatar_url" class="profile-remove-button" @click="removeImage('avatar')">Remove</button>
            </div>
            <div class="profile-image-control">
              <div><strong>Profile banner</strong><p>Wide image recommended · up to 5 MB</p></div>
              <label class="profile-upload-button" :class="{ disabled: uploading === 'banner' }">
                {{ uploading === "banner" ? "Uploading…" : "Upload banner" }}
                <input type="file" accept="image/jpeg,image/png,image/webp,image/gif" :disabled="!!uploading" @change="uploadImage($event, 'banner')">
              </label>
              <button v-if="profile.banner_url" class="profile-remove-button" @click="removeImage('banner')">Remove</button>
            </div>
            <div class="profile-image-control">
              <div><strong>Profile background</strong><p>Choose an image for the background of your entire profile · up to 10 MB</p></div>
              <label class="profile-upload-button" :class="{ disabled: uploading === 'background' }">
                {{ uploading === "background" ? "Uploading…" : "Upload background" }}
                <input type="file" accept="image/jpeg,image/png,image/webp,image/gif" :disabled="!!uploading" @change="uploadImage($event, 'background')">
              </label>
              <button v-if="profile.background_url" class="profile-remove-button" @click="removeImage('background')">Remove</button>
            </div>
          </div>
        </section>


        <section v-if="stats" class="profile-stats-panel">
          <div class="profile-section-heading"><div><h2>Player Statistics</h2><p>A look at this player's progress across The Bottom List.</p></div></div>
          <div class="profile-stats-grid">
            <article class="profile-stat-card"><span>Total points</span><strong>{{ stats.points.toLocaleString() }}</strong></article>
            <article class="profile-stat-card"><span>Main List completions</span><strong>{{ stats.mainCompletions }}</strong></article>
            <article class="profile-stat-card"><span>Challenge completions</span><strong>{{ stats.challengeCompletions }}</strong></article>
            <article class="profile-stat-card"><span>Levels verified</span><strong>{{ stats.verifications }}</strong></article>
            <article class="profile-stat-card"><span>Map Packs completed</span><strong>{{ stats.mapPacks }}</strong></article>
            <article class="profile-stat-card"><span>Achievements earned</span><strong>{{ achievements.length }}</strong></article>
            <article class="profile-stat-card"><span>Records submitted</span><strong>{{ stats.recordsSubmitted }}</strong></article>
            <article class="profile-stat-card profile-stat-wide"><span>Highest-ranked level completed</span><strong v-if="stats.highestCompleted">{{ stats.highestCompleted.name }} <small>#{{ stats.highestCompleted.position }} · {{ stats.highestCompleted.listType }}</small></strong><strong v-else>None yet</strong></article>
          </div>
        </section>

        <section v-if="achievements.length" class="profile-achievements-panel">
          <div class="profile-section-heading"><div><h2>Achievements</h2><p>{{ achievements.length }} badges earned</p></div><router-link to="/achievements">View all</router-link></div>
          <div class="profile-achievement-list">
            <article v-for="item in achievements" :key="item.id" class="profile-achievement-badge" :title="item.description">
              <span>{{ item.icon }}</span><strong>{{ item.name }}</strong>
            </article>
          </div>
        </section>

        <section class="profile-content">
          <div class="profile-info-panel">
            <h2>About</h2>
            <p v-if="profile.is_community" class="profile-bio">This profile was automatically created from publicly listed records and verification credits. It is not connected to a registered account.</p>
            <p v-else-if="profile.bio" class="profile-bio">{{ profile.bio }}</p>
            <p v-else class="profile-muted-copy">This player hasn't added a bio yet.</p>
            <div class="profile-info-row"><span>Username</span><strong>{{ profile.username || "Not set" }}</strong></div>
            <div class="profile-info-row"><span>{{ profile.is_community ? "Account" : "Joined" }}</span><strong>{{ profile.is_community ? "Not registered" : joinedDate }}</strong></div>
            <a v-if="safeSocialUrl" class="profile-social-link" :href="safeSocialUrl" target="_blank" rel="noopener noreferrer">Visit social link ↗</a>
          </div>
          <div class="profile-activity-panel">
            <div class="profile-section-heading"><div><h2>Activity</h2><p>{{ activity.length }} list {{ activity.length === 1 ? "contribution" : "contributions" }}</p></div><span v-if="activityLoading">Loading…</span></div>
            <div v-if="activityLoading && !activity.length" class="profile-activity-empty">Loading player activity…</div>
            <div v-else-if="activity.length" class="profile-activity-list">
              <article v-for="item in activity" :key="item.key" class="profile-activity-item">
                <div class="profile-activity-item-top">
                  <span class="profile-activity-list-tag">{{ item.type }} · {{ item.listType }}</span>
                  <span class="profile-activity-rank">#{{ item.position }}</span>
                </div>
                <div class="profile-activity-item-main">
                  <strong>{{ item.levelName }}</strong>
                  <span><template v-if="item.type === 'Verified'">Level verified</template><template v-else>{{ item.percent }}% completion<template v-if="item.refreshRate"> · {{ item.refreshRate }}Hz</template></template></span>
                  <small v-if="item.createdAt">{{ formatActivityDate(item.createdAt) }}</small>
                </div>
                <a v-if="item.proofUrl" class="profile-activity-proof" :href="item.proofUrl" target="_blank" rel="noopener noreferrer">{{ item.type === "Verified" ? "Verification video ↗" : "Watch proof ↗" }}</a>
              </article>
            </div>
            <div v-else class="profile-activity-empty">
              <strong>No activity to show yet</strong>
              <p>Approved Main List and Challenge List records, plus verification credits, will appear here.</p>
            </div>
          </div>
        </section>
      </template>
    </main>
  `,
};
