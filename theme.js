(() => {
  const root = document.documentElement;
  const storageKey = "portfolio-theme";
  const defaultTheme = root.dataset.theme || "dark";

  function readTheme() {
    try {
      const stored = localStorage.getItem(storageKey);
      return stored === "light" || stored === "dark" ? stored : defaultTheme;
    } catch {
      return root.dataset.theme || defaultTheme;
    }
  }

  root.dataset.theme = readTheme();

  document.addEventListener("DOMContentLoaded", () => {
    const toggle = document.querySelector(".theme-toggle");

    function setTheme(theme) {
      root.dataset.theme = theme;
      if (!toggle) return;
      const isDark = theme === "dark";
      const label = isDark ? "Enable light mode" : "Enable dark mode";
      toggle.setAttribute("aria-pressed", String(isDark));
      toggle.setAttribute("aria-label", window.portfolioText?.(label) ?? label);
    }

    setTheme(readTheme());
    toggle?.addEventListener("click", () => {
      const nextTheme = root.dataset.theme === "dark" ? "light" : "dark";
      root.classList.add("theme-animate");
      try {
        localStorage.setItem(storageKey, nextTheme);
      } catch {
        // The current page can still change theme when storage is disabled.
      }
      setTheme(nextTheme);
    });

    window.addEventListener("portfolio-language-change", () => setTheme(root.dataset.theme));
    window.addEventListener("pageshow", () => setTheme(readTheme()));
    window.addEventListener("storage", event => {
      if (event.key === storageKey || event.key === null) setTheme(readTheme());
    });

    if (document.body.classList.contains("page-portfolio")) {
      const updateHeader = () => document.body.classList.toggle("header-visible", scrollY > 32);
      window.addEventListener("scroll", updateHeader, { passive: true });
      window.addEventListener("pageshow", updateHeader);
      updateHeader();
    }
  });
})();
