/**
 * ============================================================
 *  API CONFIGURATION
 * ============================================================
 *  Put your Gemini API key below. Get a free one at:
 *  https://aistudio.google.com/apikey
 *
 *  ⚠️  IMPORTANT — read this before you deploy anywhere public:
 *
 *  Splitting the key into its own file (like this one) keeps
 *  your codebase tidy and makes it easy to .gitignore, but it
 *  does NOT hide the key from users. Any key that ships inside
 *  JavaScript running in someone's browser can be read by
 *  opening dev tools → Network tab, no matter how it's split
 *  across files or "obfuscated". There is no client-side trick
 *  that changes this.
 *
 *  For a personal tool you run locally, this file is fine.
 *  Before you put this online for anyone else to use, move the
 *  Gemini call behind your own tiny backend (see README.md for
 *  a 20-line Node/Express example) so the key lives on your
 *  server, never in the browser. The frontend would then call
 *  your backend endpoint instead of Google's API directly.
 * ============================================================
 */

const APP_CONFIG = {
  GEMINI_API_KEY: "AQ.Ab8RN6LDHcVz8qcF7pl1iZt7txUk9l64Y0KP73vcM46l5DXS8g",
  GEMINI_MODEL: "gemini-2.0-flash"
};
