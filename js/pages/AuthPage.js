import { supabase, supabaseConfigured } from "../supabase.js";

export default {
  props: {
    mode: { type: String, required: true },
  },
  data: () => ({
    email: "",
    password: "",
    confirmPassword: "",
    loading: false,
    error: "",
    success: "",
    supabaseConfigured,
  }),
  computed: {
    isSignup() {
      return this.mode === "signup";
    },
  },
  methods: {
    async submit() {
      this.error = "";
      this.success = "";

      const email = this.email.trim();
      if (!email || !this.password) {
        this.error = "Enter your email and password.";
        return;
      }

      if (this.isSignup && this.password !== this.confirmPassword) {
        this.error = "Your passwords do not match.";
        return;
      }

      if (this.isSignup && this.password.length < 8) {
        this.error = "Your password must be at least 8 characters.";
        return;
      }

      this.loading = true;
      try {
        if (this.isSignup) {
          const { data, error } = await supabase.auth.signUp({
            email,
            password: this.password,
            options: {
              emailRedirectTo: window.location.origin + window.location.pathname,
            },
          });

          if (error) throw error;

          if (data.session) {
            await this.$router.push("/");
          } else {
            this.success = "Account created! Check your email for a confirmation link before logging in.";
            this.password = "";
            this.confirmPassword = "";
          }
        } else {
          const { error } = await supabase.auth.signInWithPassword({
            email,
            password: this.password,
          });

          if (error) throw error;
          await this.$router.push("/");
        }
      } catch (error) {
        this.error = error?.message || "Something went wrong. Please try again.";
      } finally {
        this.loading = false;
      }
    },
  },
  template: `
    <main class="site-main auth-page">
      <section class="auth-card">
        <div class="auth-heading">
          <span class="eyebrow">The Bottom List account</span>
          <h1 class="page-heading">{{ isSignup ? "Create your account" : "Welcome back" }}</h1>
          <p>{{ isSignup ? "Join the community with an email and password." : "Log in to your Bottom List account." }}</p>
        </div>

        <div v-if="!supabaseConfigured" class="auth-notice">
          <strong>Account setup isn't connected yet.</strong>
          <p>The site owner needs to add the Supabase project URL and publishable key in <code>js/supabase.js</code>. Once that's configured, these forms will create and sign in to real accounts.</p>
        </div>

        <form v-else class="auth-form" @submit.prevent="submit">
          <label for="auth-email">Email address</label>
          <input id="auth-email" v-model="email" type="email" autocomplete="email" placeholder="you@example.com" required>

          <label for="auth-password">Password</label>
          <input id="auth-password" v-model="password" type="password" :autocomplete="isSignup ? 'new-password' : 'current-password'" placeholder="At least 8 characters" minlength="8" required>

          <template v-if="isSignup">
            <label for="auth-confirm-password">Confirm password</label>
            <input id="auth-confirm-password" v-model="confirmPassword" type="password" autocomplete="new-password" placeholder="Enter your password again" minlength="8" required>
          </template>

          <p v-if="error" class="auth-message auth-error" role="alert">{{ error }}</p>
          <p v-if="success" class="auth-message auth-success" role="status">{{ success }}</p>

          <button class="auth-submit" type="submit" :disabled="loading">
            {{ loading ? "Please wait..." : (isSignup ? "Create account" : "Log in") }}
          </button>
        </form>

        <p class="auth-switch">
          {{ isSignup ? "Already have an account?" : "New to The Bottom List?" }}
          <router-link :to="isSignup ? '/login' : '/signup'">{{ isSignup ? "Log in" : "Sign up" }}</router-link>
        </p>
      </section>
    </main>
  `,
};
