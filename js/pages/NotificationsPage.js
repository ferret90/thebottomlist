import { supabase } from "../supabase.js";

export default {
  props: { store: { type: Object, required: true } },
  data: () => ({ notifications: [], loading: true, error: "", saving: false }),
  async mounted() {
    if (!this.store.user) { this.loading = false; return; }
    await this.loadNotifications();
  },
  methods: {
    async loadNotifications() {
      this.loading = true; this.error = "";
      const { data, error } = await supabase.from("notifications").select("id, type, title, message, link, read_at, created_at").order("created_at", { ascending: false }).limit(100);
      if (error) this.error = error.message;
      else this.notifications = data || [];
      this.store.unreadNotifications = this.notifications.filter(item => !item.read_at).length;
      this.loading = false;
    },
    formatDate(value) {
      return new Date(value).toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" });
    },
    async openNotification(item) {
      if (!item.read_at) {
        const { error } = await supabase.from("notifications").update({ read_at: new Date().toISOString() }).eq("id", item.id);
        if (error) { this.error = error.message; return; }
        item.read_at = new Date().toISOString();
        this.store.unreadNotifications = Math.max(0, this.store.unreadNotifications - 1);
      }
      if (item.link) this.$router.push(item.link);
    },
    async markAllRead() {
      this.saving = true; this.error = "";
      const { error } = await supabase.from("notifications").update({ read_at: new Date().toISOString() }).is("read_at", null);
      if (error) this.error = error.message;
      else { this.notifications.forEach(item => { if (!item.read_at) item.read_at = new Date().toISOString(); }); this.store.unreadNotifications = 0; }
      this.saving = false;
    },
  },
  template: `
    <main class="site-main">
      <section class="notifications-page">
        <div class="notifications-heading"><div><p class="eyebrow">Your account</p><h1>Notifications</h1></div><button v-if="store.unreadNotifications" class="notifications-mark-all" :disabled="saving" @click="markAllRead">{{ saving ? "Marking…" : "Mark all as read" }}</button></div>
        <p v-if="error" class="form-error">{{ error }}</p>
        <div v-if="loading" class="empty-state">Loading notifications…</div>
        <div v-else-if="!store.user" class="empty-state">Sign in to view your notifications.</div>
        <div v-else-if="!notifications.length" class="empty-state">You're all caught up. New notifications will show up here.</div>
        <div v-else class="notifications-list">
          <button v-for="item in notifications" :key="item.id" class="notification-item" :class="{ unread: !item.read_at }" @click="openNotification(item)">
            <span class="notification-dot" :class="{ read: item.read_at }"></span>
            <span class="notification-copy"><strong>{{ item.title }}</strong><p>{{ item.message }}</p><small>{{ formatDate(item.created_at) }}</small></span>
          </button>
        </div>
      </section>
    </main>
  `,
};
