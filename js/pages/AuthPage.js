import { supabase, supabaseConfigured } from "../supabase.js";

const USERNAME_PATTERN = /^[a-zA-Z0-9_]{3,20}$/;

export default {
  props: { mode: { type: String, required: true } },
  data: () => ({
    username: "",
    identifier: "",
    email: "",
    password: "",
    confirmPassword: "",
    loading: false,
    error: "",
    success: "",
    supabaseConfigured,
  }),
  computed: {
    isSignup() { return this.mode === "signup"; },
    isSetPassword() { return this.mode === "set-password"; },
  },
  methods: {
    async submit() {
      this.error = "";
      this.success = "";

      if (this.isSetPassword) {
        if (this.password.length < 8) { this.error = "Your password must be at least 8 characters."; return; }
        if (this.password !== this.confirmPassword) { this.error = "Your passwords do not match."; return; }
        this.loading = true;
        try {
          const { error } = await supabase.auth.updateUser({ password: this.password });
          if (error) throw error;
          await this.$router.push("/");
        } catch (error) {
          this.error = error?.message || "Could not set your password. Open the invitation link again and retry.";
        } finally { this.loading = false; }
        return;
      }

      if (!this.password || (this.isSignup ? !this.email.trim() || !this.username.trim() : !this.identifier.trim())) {
        this.error = this.isSignup
          ? "Enter a username, email address, and password."
          : "Enter your username or email and password.";
        return;
      }

      if (this.isSignup && !USERNAME_PATTERN.test(this.username.trim())) {
        this.error = "Usernames must be 3–20 characters and use only letters, numbers, or underscores.";
        return;
      }

      if (this.isSignup && this.password !== this.confirmPassword) {
        this.error = "Your passwords do not match.";
        return;
      }

      if (this.password.length < 8) {
        this.error = "Your password must be at least 8 characters.";
        return;
      }

      this.loading = true;
      try {
        if (this.isSignup) {
          const { data, error } = await supabase.auth.signUp({
            email: this.email.trim(),
            password: this.password,
            options: {
              data: { username: this.username.trim().toLowerCase() },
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
          const { data, error } = await supabase.functions.invoke("username-login", {
            body: { identifier: this.identifier.trim(), password: this.password },
          });

          if (error) {
            let functionError = data?.error;
            // Supabase FunctionsHttpError may keep the response body on error.context.
            if (!functionError && error.context && typeof error.context.clone === "function") {
              try {
                const responseBody = await error.context.clone().json();
                functionError = responseBody?.error;
              } catch {
                // Fall back to the SDK's message if the response isn't JSON.
              }
            }
            throw new Error(functionError || error.message || "Unable to log in.");
          }
          if (data?.error) throw new Error(data.error);
          if (!data?.access_token || !data?.refresh_token) {
            throw new Error("Login response was incomplete. Please try again.");
          }

          const { error: sessionError } = await supabase.auth.setSession({
            access_token: data.access_token,
            refresh_token: data.refresh_token,
          });
          if (sessionError) throw sessionError;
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
          <h1 class="page-heading">{{ isSetPassword ? "Set your password" : (isSignup ? "Create your account" : "Welcome back") }}</h1>
          <p>{{ isSetPassword ? "Choose a password for your new account." : (isSignup ? "Choose a username and create your account." : "Log in with your username or email address.") }}</p>
        </div>

        <div v-if="!supabaseConfigured" class="auth-notice">
          <strong>Account setup isn't connected yet.</strong>
          <p>The site owner needs to add the Supabase project URL and publishable key in <code>js/supabase.js</code>.</p>
        </div>

        <form v-else class="auth-form" @submit.prevent="submit">
          <template v-if="isSignup">
            <label for="auth-username">Username</label>
            <input id="auth-username" v-model="username" type="text" autocomplete="username" placeholder="3–20 letters, numbers, or underscores" minlength="3" maxlength="20" pattern="[A-Za-z0-9_]{3,20}" required>

            <label for="auth-email">Email address</label>
            <input id="auth-email" v-model="email" type="email" autocomplete="email" placeholder="you@example.com" required>
          </template>
          <template v-else-if="!isSetPassword">
            <label for="auth-identifier">Email or username</label>
            <input id="auth-identifier" v-model="identifier" type="text" autocomplete="username" placeholder="Your email or username" required>
          </template>

          <label for="auth-password">{{ isSetPassword ? "New password" : "Password" }}</label>
          <input id="auth-password" v-model="password" type="password" :autocomplete="isSignup || isSetPassword ? 'new-password' : 'current-password'" placeholder="At least 8 characters" minlength="8" required>

          <template v-if="isSignup || isSetPassword">
            <label for="auth-confirm-password">Confirm password</label>
            <input id="auth-confirm-password" v-model="confirmPassword" type="password" autocomplete="new-password" placeholder="Enter your password again" minlength="8" required>
          </template>

          <p v-if="error" class="auth-message auth-error" role="alert">{{ error }}</p>
          <p v-if="success" class="auth-message auth-success" role="status">{{ success }}</p>

          <button class="auth-submit" type="submit" :disabled="loading">
            {{ loading ? "Please wait..." : (isSetPassword ? "Save password" : (isSignup ? "Create account" : "Log in")) }}
          </button>
        </form>

        <p v-if="!isSetPassword" class="auth-switch">
          {{ isSignup ? "Already have an account?" : "New to The Bottom List?" }}
          <router-link :to="isSignup ? '/login' : '/signup'">{{ isSignup ? "Log in" : "Sign up" }}</router-link>
        </p>
      </section>
    </main>
  `,
};
