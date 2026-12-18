import { createAuthClient } from "@neon/auth";

const auth = createAuthClient(new URL("/api/auth", window.location.origin).href);
export async function getUser() {
  const response = await fetch("/api/auth/admin-session", { cache: "no-store" });
  if (response.status === 401) return null;
  if (response.status === 403) return { roles: [] };
  if (!response.ok) throw new Error("Unable to verify your admin session.");
  return response.json();
}

export async function login(email, password) {
  const { error } = await auth.signIn.email({ email, password });
  if (error) throw new Error(error.message || "Login failed.");
  return getUser();
}

export async function logout() {
  const { error } = await auth.signOut();
  if (error) throw new Error(error.message || "Unable to sign out.");
}

export async function requestPasswordReset(email) {
  const { error } = await auth.emailOtp.requestPasswordReset({ email });
  if (error) throw new Error(error.message || "Unable to request a password reset.");
}

export async function resetPassword(email, otp, password) {
  const { error } = await auth.emailOtp.resetPassword({ email, otp, password });
  if (error) throw new Error(error.message || "Unable to reset your password.");
}

const signupPage = document.querySelector("[data-neon-signup]");
if (signupPage) await initSignup(signupPage);

async function initSignup(page) {
  const form = page.querySelector("[data-neon-form]");
  const session = page.querySelector("[data-neon-session]");
  const sessionEmail = page.querySelector("[data-neon-email]");
  const heading = page.querySelector("[data-neon-heading]");
  const nameField = page.querySelector("[data-neon-name-field]");
  const submit = page.querySelector("[data-neon-submit]");
  const toggle = page.querySelector("[data-neon-toggle]");
  const signOut = page.querySelector("[data-neon-signout]");
  const message = page.querySelector("[data-neon-message]");
  const error = page.querySelector("[data-neon-error]");
  let creating = true;

  function showUser(user) {
    form.hidden = Boolean(user);
    session.hidden = !user;
    sessionEmail.textContent = user?.email ?? "";
    heading.textContent = user ? "Development account" : creating ? "Create a development account" : "Sign in to your development account";
  }

  async function refreshSession() {
    const result = await auth.getSession({ query: { disableCookieCache: true } });
    if (result.error) throw new Error(result.error.message || "Unable to check your session.");
    const user = result.data?.user;
    showUser(user);
    return user;
  }

  function setCreating(value) {
    creating = value;
    nameField.hidden = !creating;
    form.elements.name.disabled = !creating;
    form.elements.password.autocomplete = creating ? "new-password" : "current-password";
    submit.textContent = creating ? "Create account" : "Sign in";
    toggle.textContent = creating ? "Sign in instead" : "Create an account instead";
    showUser(null);
  }

  async function handleAction(button, action) {
    button.disabled = true;
    toggle.disabled = true;
    message.textContent = "";
    error.textContent = "";
    try {
      await action();
    } catch (cause) {
      error.textContent = cause.message || "Authentication request failed.";
    } finally {
      button.disabled = false;
      toggle.disabled = false;
    }
  }

  toggle.addEventListener("click", () => {
    setCreating(!creating);
    error.textContent = "";
    message.textContent = "";
  });

  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    await handleAction(submit, async () => {
      const credentials = {
        email: form.elements.email.value.trim(),
        password: form.elements.password.value,
      };
      const result = creating
        ? await auth.signUp.email({ ...credentials, name: form.elements.name.value.trim() })
        : await auth.signIn.email(credentials);
      if (result.error) throw new Error(result.error.message || "Unable to continue.");
      form.elements.password.value = "";
      if (!await refreshSession()) {
        message.textContent = creating ? "Check your email to verify your account." : "No active session was returned.";
      }
    });
  });

  signOut.addEventListener("click", async () => {
    await handleAction(signOut, async () => {
      const result = await auth.signOut();
      if (result.error) throw new Error(result.error.message || "Unable to sign out.");
      setCreating(false);
    });
  });

  try {
    await refreshSession();
  } catch {
    showUser(null);
    error.textContent = "Unable to check your session. You can try signing in again.";
  } finally {
    message.textContent = "";
  }
}
