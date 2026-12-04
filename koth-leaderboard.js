(() => {
  const trigger = document.querySelector(".koth-image--zoom");
  const dialog = document.querySelector(".koth-lightbox");
  if (typeof dialog?.showModal !== "function") return;

  trigger.setAttribute("aria-haspopup", "dialog");
  const viewport = dialog.querySelector(".koth-lightbox__viewport");
  const image = viewport.querySelector(".koth-image");

  trigger.addEventListener("click", event => {
    if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey || event.button !== 0) return;
    event.preventDefault();
    dialog.showModal();
    viewport.scrollLeft = image.offsetWidth * .43 - viewport.clientWidth / 2;
  });
  dialog.addEventListener("click", event => {
    if (event.target === dialog) dialog.close();
  });
  dialog.addEventListener("close", () => trigger.focus({ preventScroll: true }));
})();
