(() => {
  const storageKey = "portfolio-language";
  const root = document.documentElement;
  const catalog = window.portfolioDutch;
  const messages = new Map(Object.entries(catalog));
  const readPreference = () => {
    try {
      const language = localStorage.getItem(storageKey);
      return ["nl", "en"].includes(language) ? language : null;
    } catch {
      return null;
    }
  };

  function translate(text, ...values) {
    const message = root.lang === "nl" ? messages.get(text) ?? text : text;
    return values.length ? message.replace(/\{(\d+)\}/g, (match, index) => values[index] ?? match) : message;
  }

  window.portfolioText = translate;
  window.portfolioEvents = [
    ["Launch Day Paris", "./launch-day.html"],
    ["Splunk Boss of the SOC", "./index.html#bots-achievement"],
  ];
  const flags = {
    nl: '<svg viewBox="0 0 30 18" aria-hidden="true"><path fill="#ae1c28" d="M0 0h30v6H0z"/><path fill="#fff" d="M0 6h30v6H0z"/><path fill="#21468b" d="M0 12h30v6H0z"/></svg>',
    en: '<svg viewBox="0 0 60 36" aria-hidden="true"><path fill="#012169" d="M0 0h60v36H0z"/><path stroke="#fff" stroke-width="8" d="m0 0 60 36m0-36L0 36"/><path stroke="#c8102e" stroke-width="2.6" d="M-1 1 29 19M31 17l30 18M61 1 31 19M29 17-1 35"/><path stroke="#fff" stroke-width="12" d="M30 0v36M0 18h60"/><path stroke="#c8102e" stroke-width="7" d="M30 0v36M0 18h60"/></svg>',
  };
  const switchLabels = { nl: "Schakel over naar Nederlands", en: "Switch to English" };
  const languageButtons = [];
  const animatedText = new Set();
  const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");

  for (const slot of document.querySelectorAll("[data-language-controls]")) {
    slot.classList.add("language-controls");
    const button = document.createElement("button");
    button.type = "button";
    button.addEventListener("click", () => {
      const language = button.lang;
      userChoice = language;
      try {
        localStorage.setItem(storageKey, language);
      } catch {
        // The current page still supports switching with storage disabled.
      }
      applyLanguage(language);
      if (reducedMotion.matches) return;
      for (const element of animatedText) {
        if (!element.isConnected) continue;
        element.animate([
          { opacity: 0.24, textShadow: "2px 0 1px currentColor" },
          { opacity: 0.6, textShadow: "-1px 0 1px currentColor", offset: 0.35 },
          { opacity: 1, textShadow: "0 0 0 transparent" },
        ], { duration: 420, easing: "ease-in-out" });
      }
    });
    slot.append(button);
    languageButtons.push(button);
  }

  const bindings = [];
  const textNodes = document.createTreeWalker(document.documentElement, NodeFilter.SHOW_TEXT);
  while (textNodes.nextNode()) {
    const node = textNodes.currentNode;
    if (node.parentElement.closest("script, style, code, [data-language-controls]")) continue;
    const source = node.nodeValue.trim().replace(/\s+/g, " ");
    if (messages.has(source)) {
      if (document.body.contains(node)) animatedText.add(node.parentElement);
      const original = node.nodeValue;
      bindings.push(language => {
        node.nodeValue = language === "en" ? original : original.replace(/\S[\s\S]*\S|\S/, () => translate(source));
      });
    }
  }
  for (const element of document.querySelectorAll("[title], [aria-label], img[alt], meta[name=description]")) {
    if (element.closest("[data-language-controls]")) continue;
    for (const attribute of ["title", "aria-label", "alt", "content"]) {
      const original = element.getAttribute(attribute);
      const source = original?.trim().replace(/\s+/g, " ");
      if (!messages.has(source) || (element.matches(".theme-toggle") && attribute === "aria-label")) continue;
      bindings.push(() => element.setAttribute(attribute, translate(source)));
    }
  }

  function applyLanguage(language) {
    root.lang = language;
    for (const apply of bindings) apply(language);
    const otherLanguage = language === "nl" ? "en" : "nl";
    for (const button of languageButtons) {
      button.lang = otherLanguage;
      button.title = switchLabels[otherLanguage];
      button.setAttribute("aria-label", button.title);
      button.innerHTML = flags[otherLanguage];
    }
    window.dispatchEvent(new Event("portfolio-language-change"));
  }

  let userChoice = readPreference();
  const fallback = () =>
    navigator.languages.some(language => language.toLowerCase() === "nl-nl") || Intl.DateTimeFormat().resolvedOptions().timeZone === "Europe/Amsterdam" ? "nl" : "en";

  async function detectLanguage() {
    try {
      const response = await fetch("https://api.country.is/", {
        credentials: "omit",
        referrerPolicy: "no-referrer",
        signal: AbortSignal.timeout(2500),
      });
      if (response.ok) {
        const { country } = await response.json();
        if (/^[A-Z]{2}$/.test(country)) return country === "NL" ? "nl" : "en";
      }
    } catch {
      // Use the browser's regional settings when the country lookup fails.
    }
    return fallback();
  }

  let detectedLanguage = sessionStorageLanguage();
  function sessionStorageLanguage(language) {
    try {
      if (language) sessionStorage.setItem("portfolio-visitor-language", language);
      const cached = sessionStorage.getItem("portfolio-visitor-language");
      return ["en", "nl"].includes(cached) ? cached : null;
    } catch {
      return null;
    }
  }

  applyLanguage(userChoice || detectedLanguage || fallback());
  window.portfolioLanguageReady = userChoice || detectedLanguage
    ? Promise.resolve()
    : detectLanguage().then(language => {
        detectedLanguage = language;
        sessionStorageLanguage(language);
        if (!userChoice && root.lang !== language) applyLanguage(language);
      });

  window.addEventListener("storage", event => {
    if (event.key !== storageKey) return;
    userChoice = readPreference();
    applyLanguage(userChoice || detectedLanguage || fallback());
  });

  for (const menu of document.querySelectorAll(".event-menu")) {
    const summary = menu.querySelector("summary");
    document.addEventListener("click", event => {
      if (menu.open && (!menu.contains(event.target) || event.target.closest("a"))) menu.open = false;
    });
    menu.addEventListener("keydown", event => {
      if (event.key === "Escape" && menu.open) {
        menu.open = false;
        summary.focus();
      }
    });
  }
})();
