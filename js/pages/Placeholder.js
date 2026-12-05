export default {
  props: {
    title: { type: String, required: true },
    description: { type: String, required: true },
  },
  template: `
    <main class="site-main home-page">
      <section class="home-intro">
        <span class="eyebrow">The Bottom List</span>
        <h1>{{ title }}</h1>
        <p>{{ description }}</p>
      </section>
      <section class="home-panel">
        <div class="panel-content empty-state">
          This page has a working route and is ready for its feature implementation.
        </div>
      </section>
    </main>
  `,
};