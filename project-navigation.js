(() => {
  const backLink = document.querySelector(".project-page .detail-header__inner > a");
  if (!backLink) return;

  backLink.addEventListener("click", (event) => {
    if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;

    try {
      const previousPage = new URL(document.referrer);
      if (previousPage.origin !== location.origin || history.length <= 1) return;
    } catch {
      return;
    }

    event.preventDefault();
    history.back();
  });
})();
