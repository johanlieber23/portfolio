(() => {
  function openLinkedProject() {
    const target = document.getElementById(location.hash.slice(1));
    const details = target?.closest(".work-index__item");
    if (details) details.open = true;
  }

  openLinkedProject();
  window.addEventListener("hashchange", openLinkedProject);
})();
