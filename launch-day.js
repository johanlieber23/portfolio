const filmLink = document.querySelector("[data-play-film]");
const proofHeading = document.querySelector("#how-proof-works");
const launchFilm = document.querySelector("#launch-film");

function showFilmFallback() {
  document.querySelector(".launch-film-error").hidden = false;
  document.querySelector(".launch-film-direct").hidden = false;
}

launchFilm.querySelector("source").addEventListener("error", showFilmFallback);
filmLink.addEventListener("click", event => {
  event.preventDefault();
  launchFilm.muted = false;
  launchFilm.volume = 1;
  launchFilm.play().catch(showFilmFallback);

  const headerBottom = document.querySelector(".detail-header").getBoundingClientRect().bottom;
  const film = launchFilm.getBoundingClientRect();
  const centerScroll = film.top + film.height / 2 - (innerHeight + headerBottom) / 2;
  const headingScroll = proofHeading.getBoundingClientRect().top - headerBottom - 12;
  const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)").matches;
  if (location.hash !== filmLink.hash) history.pushState(null, "", filmLink.hash);
  proofHeading.focus({ preventScroll: true });
  scrollTo({ top: scrollY + Math.min(centerScroll, headingScroll), behavior: reducedMotion ? "instant" : "smooth" });
});
