const THEMES = [
  { id: "default", name: "Dark Orange", description: "The classic Bottom List look.", colors: ["#1b1b1b", "#252525", "#ff9900"] },
  { id: "midnight", name: "Midnight Blue", description: "Deep navy with bright blue accents.", colors: ["#101827", "#182438", "#4da3ff"] },
  { id: "purple", name: "Purple", description: "Dark violet with lavender accents.", colors: ["#1b1425", "#281d35", "#bd83ff"] },
  { id: "light", name: "Light", description: "A clean light interface with orange accents.", colors: ["#f1f2f5", "#ffffff", "#e47700"] },
];

function applyTheme(theme) {
  document.documentElement.dataset.theme = theme;
  try { localStorage.setItem("bottomlist-theme", theme); } catch (_) {}
}

export default {
  data: () => ({ themes: THEMES, selectedTheme: "default" }),
  created() {
    let saved = "default";
    try { saved = localStorage.getItem("bottomlist-theme") || "default"; } catch (_) {}
    if (!THEMES.some(theme => theme.id === saved)) saved = "default";
    this.selectedTheme = saved;
    applyTheme(saved);
  },
  methods: {
    selectTheme(theme) {
      this.selectedTheme = theme;
      applyTheme(theme);
    },
  },
  template: `
    <main class="site-main settings-page">
      <div class="settings-heading">
        <p class="eyebrow">Preferences</p>
        <h1 class="page-heading">Settings</h1>
        <p class="settings-subtitle">Customize your Bottom List experience.</p>
      </div>
      <section class="settings-section">
        <h2>Site theme</h2>
        <p class="muted">Choose how The Bottom List looks. Your choice is saved on this browser.</p>
        <div class="theme-grid">
          <button v-for="theme in themes" :key="theme.id" class="theme-option" :class="{ selected: selectedTheme === theme.id }" @click="selectTheme(theme.id)" :aria-pressed="selectedTheme === theme.id">
            <span class="theme-preview" :style="{ background: theme.colors[0] }">
              <span class="theme-preview-header" :style="{ background: theme.colors[1] }"></span>
              <span class="theme-preview-panel" :style="{ background: theme.colors[1] }"></span>
              <span class="theme-preview-accent" :style="{ background: theme.colors[2] }"></span>
            </span>
            <span class="theme-option-info">
              <strong>{{ theme.name }}</strong>
              <small>{{ theme.description }}</small>
            </span>
            <span v-if="selectedTheme === theme.id" class="theme-selected">Selected</span>
          </button>
        </div>
      </section>
    </main>
  `,
};
