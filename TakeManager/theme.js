(() => {
  const storageKey = "takeTrackerTheme";
  const cookiePrefix = `${storageKey}=`;
  const themeColors = new Map([
    ["dark", "#141517"],
    ["light", "#eee8df"],
    ["amber", "#151411"],
  ]);

  function apply(theme) {
    document.documentElement.dataset.theme = theme;
    document.documentElement.classList.toggle("light-theme", theme === "light");
    document.querySelector('meta[name="theme-color"]').content = themeColors.get(theme);
  }

  let savedTheme;
  try {
    savedTheme = localStorage.getItem(storageKey);
  } catch { /* The page can still use a theme without storage. */ }

  // Older versions used a cookie. Keep the theme available for this load if migration fails.
  try {
    const legacyCookie = document.cookie.split("; ").find(entry => entry.startsWith(cookiePrefix));
    if (legacyCookie) {
      const legacyTheme = legacyCookie.slice(cookiePrefix.length);
      if (!themeColors.has(savedTheme) && themeColors.has(legacyTheme)) {
        savedTheme = legacyTheme;
        localStorage.setItem(storageKey, legacyTheme);
      }
      document.cookie = `${cookiePrefix}; Max-Age=0; Path=/; SameSite=Lax`;
    }
  } catch { /* Browser storage may be restricted. */ }

  apply(themeColors.has(savedTheme) ? savedTheme : "dark");

  window.takeTrackerTheme = {
    save(theme) {
      if (!themeColors.has(theme)) return false;
      apply(theme);
      try {
        localStorage.setItem(storageKey, theme);
        return true;
      } catch {
        return false;
      }
    },
  };
})();
