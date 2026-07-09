/**
 * Local, browser-only "auth" so the app has a Sign in / account flow
 * without needing a backend. Passwords are hashed client-side with a
 * simple digest purely so a plain password never sits in localStorage —
 * this is NOT secure authentication and shouldn't be treated as one.
 * For anything real, swap this file for calls to a real auth backend
 * (e.g. Firebase Auth, Auth0, or your own server) — the rest of the
 * app only depends on `Auth.currentUser()`, `Auth.signOut()`, and the
 * `auth:changed` event, so the swap is contained to this file.
 */

const Auth = (() => {
  const STORAGE_USERS = "margin_users_v1";

  // Session is kept in memory only (not localStorage/sessionStorage) so
  // a page refresh always signs the user out, while account data (name,
  // email, password hash) still persists across visits.
  let session = null;

  async function digest(str) {
    const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(str));
    return Array.from(new Uint8Array(buf)).map(b => b.toString(16).padStart(2, "0")).join("");
  }

  function loadUsers() {
    try { return JSON.parse(localStorage.getItem(STORAGE_USERS)) || {}; }
    catch { return {}; }
  }

  function saveUsers(users) {
    localStorage.setItem(STORAGE_USERS, JSON.stringify(users));
  }

  function currentUser() {
    return session;
  }

  function emit() {
    document.dispatchEvent(new CustomEvent("auth:changed", { detail: currentUser() }));
  }

  async function signUp(name, email, password) {
    const users = loadUsers();
    const key = email.trim().toLowerCase();
    if (users[key]) throw new Error("An account with that email already exists.");
    users[key] = { name: name.trim() || email.split("@")[0], email: key, passHash: await digest(password) };
    saveUsers(users);
    session = { name: users[key].name, email: key };
    emit();
    return session;
  }

  async function signIn(email, password) {
    const users = loadUsers();
    const key = email.trim().toLowerCase();
    const user = users[key];
    if (!user || user.passHash !== await digest(password)) {
      throw new Error("Incorrect email or password.");
    }
    session = { name: user.name, email: key };
    emit();
    return session;
  }

  function signOut() {
    session = null;
    emit();
  }

  return { signUp, signIn, signOut, currentUser };
})();

/* ---------------- Auth modal wiring ---------------- */

document.addEventListener("DOMContentLoaded", () => {
  const backdrop = document.getElementById("auth-backdrop");
  const openBtn = document.getElementById("login-trigger");
  const closeBtn = document.getElementById("auth-close");
  const skipBtn = document.getElementById("auth-skip");
  const tabs = document.querySelectorAll(".auth-tab");
  const heading = document.getElementById("auth-title");
  const sub = document.getElementById("auth-sub");
  const nameField = document.getElementById("auth-name");
  const form = document.getElementById("auth-form");
  const submitBtn = document.getElementById("auth-submit");
  const errBox = document.getElementById("auth-error");

  const userChip = document.getElementById("user-chip");
  const userAvatar = document.getElementById("user-avatar");
  const userNameLabel = document.getElementById("user-name-label");
  const logoutBtn = document.getElementById("logout-btn");

  let mode = "signin";

  function setMode(next) {
    mode = next;
    tabs.forEach(t => t.classList.toggle("active", t.dataset.tab === mode));
    heading.textContent = mode === "signup" ? "Create your account" : "Welcome back";
    submitBtn.textContent = mode === "signup" ? "Create account" : "Sign in";
    errBox.hidden = true;
  }

  function openModal() { backdrop.classList.add("is-open"); setMode("signin"); }
  function closeModal() { backdrop.classList.remove("is-open"); form.reset(); }

  openBtn.addEventListener("click", openModal);
  closeBtn.addEventListener("click", closeModal);
  skipBtn.addEventListener("click", closeModal);
  backdrop.addEventListener("click", e => { if (e.target === backdrop) closeModal(); });
  tabs.forEach(t => t.addEventListener("click", () => setMode(t.dataset.tab)));

  form.addEventListener("submit", async e => {
    e.preventDefault();
    errBox.hidden = true;
    const email = document.getElementById("auth-email").value;
    const password = document.getElementById("auth-password").value;
    const name = document.getElementById("auth-name").value;

    submitBtn.disabled = true;
    try {
      if (mode === "signup") await Auth.signUp(name, email, password);
      else await Auth.signIn(email, password);
      closeModal();
    } catch (err) {
      errBox.textContent = err.message;
      errBox.hidden = false;
    } finally {
      submitBtn.disabled = false;
    }
  });

  logoutBtn.addEventListener("click", () => Auth.signOut());

  document.addEventListener("auth:changed", (e) => {
    const user = e.detail;
    if (user) {
      openBtn.hidden = true;
      userChip.hidden = false;
      userAvatar.textContent = user.name.charAt(0).toUpperCase();
      userNameLabel.textContent = user.name;
    } else {
      openBtn.hidden = false;
      userChip.hidden = true;
    }
  });

  // Reflect existing session on load
  const existing = Auth.currentUser();
  if (existing) {
    document.dispatchEvent(new CustomEvent("auth:changed", { detail: existing }));
  }
});