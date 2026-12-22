(() => {
  function openLinkedProject() {
    const target = document.getElementById(location.hash.slice(1));
    const details = target?.closest(".work-index__item");
    if (details) details.open = true;
  }

  openLinkedProject();
  window.addEventListener("hashchange", openLinkedProject);

  document.addEventListener("click", (event) => {
    const link = event.target.closest("a[href]");
    const source = link?.closest(".work-index__item, .selected-work");
    if (!source?.id || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;

    const destination = new URL(link.href);
    if (destination.origin !== location.origin || !destination.pathname.endsWith(".html")) return;

    history.replaceState(history.state, "", `#${source.id}`);
  });
})();
