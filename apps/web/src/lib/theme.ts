/** How the app looks: following the system, or always light or dark. */
export type Theme = "system" | "light" | "dark";

const KEY = "document-vault.theme";

/** The look chosen on this device. */
export function savedTheme(): Theme {
  try {
    const value = localStorage.getItem(KEY);
    return value === "light" || value === "dark" ? value : "system";
  } catch {
    return "system";
  }
}

/** Sets the look on the page now, and remembers it on this device. */
export function applyTheme(theme: Theme = savedTheme()): void {
  const root = document.documentElement;
  if (theme === "system") delete root.dataset.theme;
  else root.dataset.theme = theme;
  try {
    if (theme === "system") localStorage.removeItem(KEY);
    else localStorage.setItem(KEY, theme);
  } catch {
    // Private windows may refuse storage; the look still applies until the page closes.
  }
}
