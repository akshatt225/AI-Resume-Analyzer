/**
 * Light/dark theme toggle. Persists the choice in localStorage so it
 * survives reloads. The actual color swap happens in CSS via the
 * [data-theme="light"] variable overrides in style.css — this file
 * only flips the attribute and keeps the button icon in sync.
 */

document.addEventListener("DOMContentLoaded", () => {
  const toggle = document.getElementById("theme-toggle");
  if (!toggle) return;

  const root = document.documentElement;
  const STORAGE_KEY = "resumeiq_theme";

  function apply(theme) {
    if (theme === "light") root.setAttribute("data-theme", "light");
    else root.removeAttribute("data-theme");
  }

  toggle.addEventListener("click", () => {
    const isLight = root.getAttribute("data-theme") === "light";
    const next = isLight ? "dark" : "light";
    apply(next);
    localStorage.setItem(STORAGE_KEY, next);
  });
});
