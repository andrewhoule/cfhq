async function getAuth() {
  const { auth } = await import("/admin/js/neon-client.bundle.js");
  return auth;
}

export async function getUser() {
  const response = await fetch("/api/auth/admin-session", { cache: "no-store" });
  if (response.status === 401) return null;
  if (response.status === 403) return { roles: [] };
  if (!response.ok) throw new Error("Unable to verify your admin session.");
  return response.json();
}

export async function login(email, password) {
  const auth = await getAuth();
  const { error } = await auth.signIn.email({ email, password });
  if (error) throw new Error(error.message || "Login failed.");
  return getUser();
}

export async function logout() {
  const auth = await getAuth();
  const { error } = await auth.signOut();
  if (error) throw new Error(error.message || "Unable to sign out.");
}

export async function requestPasswordReset(email) {
  const auth = await getAuth();
  const { error } = await auth.emailOtp.requestPasswordReset({ email });
  if (error) throw new Error(error.message || "Unable to request a password reset.");
}

export async function resetPassword(email, otp, password) {
  const auth = await getAuth();
  const { error } = await auth.emailOtp.resetPassword({ email, otp, password });
  if (error) throw new Error(error.message || "Unable to reset your password.");
}

const signupPage = document.querySelector("[data-neon-signup]");
if (signupPage) await initSignup(signupPage);

async function initSignup(page) {
  const auth = await getAuth();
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
    submit.toggleAttribute("data-create", creating);
    toggle.toggleAttribute("data-create", !creating);
    submit.textContent = creating ? "Create Account" : "Sign In";
    toggle.textContent = creating ? "Sign In Instead" : "Create an Account Instead";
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

const loginPage = document.querySelector("[data-admin-login]");
if (loginPage) await initLogin(loginPage);

async function initLogin(gate) {
  const content = gate.querySelector('[data-login-content]');
  const loader = gate.querySelector('[data-list-loader]');

  function showContent() {
    loader.hidden = true;
    content.hidden = false;
  }

  const form = gate.querySelector('[data-audience-form]');
  const emailInput = gate.querySelector('[data-audience-email]');
  const passwordInput = gate.querySelector('[data-audience-password]');
  const passwordToggle = gate.querySelector('[data-password-toggle]');
  const passwordField = gate.querySelector('[data-admin-password-field]');
  const passwordLabel = gate.querySelector('[data-admin-password-label]');
  const codeField = gate.querySelector('[data-reset-code-field]');
  const codeInput = form.elements.otp;
  const error = gate.querySelector('[data-audience-error]');
  const message = gate.querySelector('[data-audience-message]');
  const switchMode = gate.querySelector('[data-forgot-password]');
  const submitLabel = form.querySelector('[data-login-submit-label]');
  const submitButton = submitLabel.closest('button');
  let mode = 'login';

  function setMode(nextMode) {
    mode = nextMode;
    const requestCode = mode === 'request';
    const reset = mode === 'reset';
    codeField.hidden = !reset;
    codeInput.disabled = !reset;
    codeInput.required = reset;
    passwordField.hidden = requestCode;
    passwordInput.disabled = requestCode;
    passwordInput.required = !requestCode;
    passwordInput.value = '';
    passwordInput.type = 'password';
    passwordToggle.setAttribute('aria-pressed', 'false');
    passwordToggle.setAttribute('aria-label', 'Show password');
    passwordInput.autocomplete = reset ? 'new-password' : 'current-password';
    passwordInput.minLength = reset ? 8 : 0;
    passwordLabel.textContent = reset ? 'New password' : 'Password';
    submitLabel.textContent = reset ? 'Set Password' : requestCode ? 'Email a Code' : 'Log In';
    switchMode.textContent = mode === 'login' ? 'Forgot your password?' : 'Back to Login';
    error.textContent = '';
    message.textContent = '';
  }

  passwordToggle.addEventListener('click', () => {
    const show = passwordInput.type === 'password';
    passwordInput.type = show ? 'text' : 'password';
    passwordToggle.setAttribute('aria-pressed', String(show));
    passwordToggle.setAttribute('aria-label', show ? 'Hide password' : 'Show password');
    passwordInput.focus();
  });

  switchMode.addEventListener('click', () => {
    setMode(mode === 'login' ? 'request' : 'login');
    emailInput.focus();
  });

  async function openDashboard(user) {
    if (user?.factor) {
      passwordInput.value = '';
      gate.querySelector("[data-audience-locked]").hidden = true;
      showContent();
      showFactor(gate, user);
      return;
    }
    if (!user?.roles?.includes('admin')) {
      if (user) await logout();
      throw new Error('This account does not have admin access.');
    }
    window.location.href = '/dashboard/';
  }

  submitButton.disabled = true;
  try {
    const url = new URL(window.location.href);
    if (url.hostname === 'localhost' && url.searchParams.get('preview') === '2fa'
        && gate.querySelector('[data-factor][data-preview-enabled]')) {
      await openDashboard({ factor: 'verify', preview: true });
      return;
    }
    if (url.hostname === 'localhost' && url.searchParams.get('dev-logout') === '1') {
      await logout();
      url.searchParams.delete('dev-logout');
      window.history.replaceState(window.history.state, '', url);
    } else {
      const user = await getUser();
      if (user) {
        await openDashboard(user);
        return;
      }
    }
  } catch (cause) {
    error.textContent = cause.message || 'Session check failed. Please try again.';
  } finally {
    submitButton.disabled = false;
  }
  showContent();

  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    if (submitButton.disabled) return;
    submitButton.disabled = true;
    switchMode.disabled = true;
    error.textContent = '';
    message.textContent = '';

    const email = emailInput.value.trim();
    try {
      if (mode === 'request') {
        await requestPasswordReset(email);
        setMode('reset');
        message.textContent = 'If this email has an account, a reset code is on its way.';
        codeInput.focus();
      } else if (mode === 'reset') {
        await resetPassword(email, codeInput.value.trim(), passwordInput.value);
        codeInput.value = '';
        setMode('login');
        message.textContent = 'Password updated. Log in with your new password.';
        passwordInput.focus();
      } else {
        await openDashboard(await login(email, passwordInput.value));
      }
    } catch (cause) {
      error.textContent = cause.message || 'Authentication failed. Please try again.';
    } finally {
      submitButton.disabled = false;
      switchMode.disabled = false;
    }
  });
}

function showFactor(gate, user) {
  const panel = gate.querySelector("[data-factor]");
  const form = panel.querySelector("form");
  const input = form.querySelector("#factor-code");
  const remember = form.querySelector("[data-remember-device]");
  const group = form.querySelector("[data-digits]");
  const digits = [...group.querySelectorAll("input")];
  const error = form.querySelector("[role=alert]");
  const toggle = form.querySelector("[data-recovery]");
  const pair = form.querySelector("[data-pair]");
  const submit = form.querySelector("[type=submit]");
  let setup = "";
  let mode;
  panel.hidden = false;
  // Keep setup secrets and recovery codes out of restored login pages.
  window.addEventListener("pagehide", () => {
    panel.remove();
    gate.querySelector("[data-backup]").remove();
  }, { once: true });
  window.addEventListener("pageshow", event => {
    if (event.persisted) location.reload();
  });

  function updateSubmit() {
    submit.disabled = toggle.disabled || (mode === "verify" && digits.some(field => !field.value));
  }

  function fillDigits(index, value) {
    const numbers = value.replace(/\D/g, "").slice(0, digits.length);
    const start = numbers.length === digits.length ? 0 : index;
    for (const [offset, number] of [...numbers].entries()) {
      const target = digits[start + offset];
      if (target) target.value = number;
    }
    error.textContent = "";
    updateSubmit();
    digits[Math.min(start + numbers.length, digits.length - 1)].select();
  }

  digits.forEach((field, index) => {
    field.onclick = () => field.select();
    field.onfocus = () => field.select();
    field.oninput = () => {
      const value = field.value;
      field.value = "";
      fillDigits(index, value);
    };
    field.onpaste = event => {
      event.preventDefault();
      fillDigits(index, event.clipboardData.getData("text"));
    };
    field.onkeydown = event => {
      if (event.key === "Backspace" && !field.value && index > 0) {
        event.preventDefault();
        digits[index - 1].value = "";
        digits[index - 1].focus();
        updateSubmit();
      } else if (event.key === "ArrowLeft" || event.key === "ArrowRight") {
        event.preventDefault();
        digits[index + (event.key === "ArrowLeft" ? -1 : 1)]?.select();
      }
    };
  });

  function changeMode(next) {
    mode = next;
    const enrolling = mode === "setup";
    const recovery = mode === "recovery";
    const numeric = !enrolling && !recovery;
    panel.querySelector("h2").textContent = user.factor === "setup" ? "Set Up Two-Factor Authentication" : "Two-Factor Authentication";
    form.querySelector("[data-help]").textContent = enrolling
      ? `Run npm run setup-2fa in the project terminal. Enter the setup code for user ${user.id}.`
      : recovery ? "Enter one of your unused recovery codes."
      : setup ? "Scan the QR code with your authenticator app, then enter the six-digit code."
      : "Enter the 6 digit code from your authenticator app.";
    form.querySelector("label").textContent = enrolling ? "Setup code" : recovery ? "Recovery code" : "Authenticator code";
    submit.querySelector("[data-factor-submit-label]").textContent = enrolling ? "Show QR Code" : numeric ? "Verify" : "Verify Code";
    toggle.hidden = user.factor === "setup";
    toggle.textContent = recovery ? "Use Authenticator App" : "Use a Recovery Code";
    remember.hidden = enrolling;
    group.hidden = !numeric;
    form.querySelector("[data-long-code]").hidden = numeric;
    input.disabled = numeric;
    input.value = "";
    for (const field of digits) {
      field.disabled = !numeric;
      field.value = "";
    }
    updateSubmit();
    (numeric ? digits[0] : input).focus();
    error.textContent = "";
  }

  changeMode(user.factor);
  toggle.onclick = () => changeMode(mode === "recovery" ? "verify" : "recovery");
  const cancel = form.querySelector("[data-cancel]");
  if (user.preview) {
    cancel.textContent = "Exit Preview";
    cancel.onclick = () => location.replace("/");
    form.onsubmit = event => {
      event.preventDefault();
      changeMode(mode);
      form.querySelector("[data-help]").textContent = "Preview only. No code was sent.";
    };
    return;
  }
  cancel.onclick = async () => {
    try {
      await logout();
      location.replace("/");
    } catch (cause) {
      error.textContent = cause.message;
    }
  };

  form.onsubmit = async event => {
    event.preventDefault();
    if (submit.disabled) return;
    const code = mode === "verify" ? digits.map(field => field.value).join("") : input.value.replace(/[\s-]/g, "").toLowerCase();
    if (!(mode === "verify" ? /^\d{6}$/ : /^[a-f0-9]{20}$/).test(code)) {
      error.textContent = mode === "verify" ? "Enter six digits." : "Enter all 20 characters.";
      return;
    }
    error.textContent = "";
    submit.disabled = toggle.disabled = true;
    try {
      const response = await fetch("/api/auth/admin-factor", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ code, setup, rememberDevice: remember.querySelector("input").checked }),
      });
      if (response.status === 401) return location.replace("/");
      const result = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(result.message);
      if (result.qr) {
        setup = code;
        pair.querySelector("img").src = result.qr;
        pair.querySelector("code").textContent = result.secret;
        pair.hidden = false;
        changeMode("verify");
        return;
      }
      if (result.recoveryCodes) {
        panel.remove();
        const backup = gate.querySelector("[data-backup]");
        backup.querySelector("pre").textContent = result.recoveryCodes.join("\n");
        backup.hidden = false;
        return;
      }
      if (!(await getUser())?.roles?.includes("admin")) throw new Error("Check your browser cookies and sign in again.");
      location.replace("/dashboard/");
    } catch (cause) {
      error.textContent = cause.message || "Verification failed. Try again.";
      if (mode === "verify") {
        digits.forEach(field => { field.value = ""; });
        digits[0].focus();
      } else {
        input.select();
      }
    } finally {
      toggle.disabled = false;
      updateSubmit();
    }
  };
}
