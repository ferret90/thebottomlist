export default {
  template: `
    <main class="site-main home-page">
      <section class="home-intro">
        <span class="eyebrow">The Bottom List</span>
        <h1>Your hub for the community.</h1>
        <p>Explore the lists, follow player rankings, and keep up with what's happening.</p>
      </section>

      <div class="home-grid">
        <div class="home-main">
          <section class="home-panel">
            <div class="panel-heading">
              <h2>Explore</h2>
              <span class="muted">Jump right in</span>
            </div>
            <div class="panel-content quick-links">
              <router-link class="quick-link" to="/list">
                <strong>The Main List</strong><span>Browse the main level rankings.</span><span class="arrow">↗</span>
              </router-link>
              <router-link class="quick-link" to="/challenge-list">
                <strong>Challenge List</strong><span>Check out the challenge rankings.</span><span class="arrow">↗</span>
              </router-link>
              <router-link class="quick-link" to="/map-packs">
                <strong>Map Packs</strong><span>Discover community map packs.</span><span class="arrow">↗</span>
              </router-link>
            </div>
          </section>

          <section class="home-panel" style="margin-top:22px">
            <div class="panel-heading"><h2>Recent activity</h2><span class="muted">Community feed</span></div>
            <div class="panel-content activity-empty">
              <p>Activity will appear here once the site is connected to its data source.</p>
            </div>
          </section>
        </div>

        <aside class="home-side">
          <section class="home-panel">
            <div class="panel-heading"><h2>At a glance</h2></div>
            <div class="panel-content stat-grid">
              <div class="stat-box"><span>Main list levels</span><strong>—</strong></div>
              <div class="stat-box"><span>Challenge levels</span><strong>—</strong></div>
              <div class="stat-box"><span>Players</span><strong>—</strong></div>
              <div class="stat-box"><span>Map packs</span><strong>—</strong></div>
            </div>
          </section>
          <section class="home-panel">
            <div class="panel-heading"><h2>Announcements</h2></div>
            <div class="panel-content announcement-list">
              <article class="announcement">
                <strong>Welcome to the new Bottom List</strong>
                <p>The new site foundation is taking shape. More features will be added as development continues.</p>
              </article>
              <article class="announcement">
                <strong>More updates soon</strong>
                <p>List data, accounts, records, and community features are planned for future stages.</p>
              </article>
            </div>
          </section>
        </aside>
      </div>
    </main>
  `,
};