const menuToggle = document.querySelector(".menu-toggle");
const navLinks = document.getElementById("nav-links");

function setMenuExpanded(expanded) {
  menuToggle.setAttribute("aria-expanded", String(expanded));
}

menuToggle.hidden = false;
menuToggle.addEventListener("click", () => {
  setMenuExpanded(menuToggle.getAttribute("aria-expanded") !== "true");
});

navLinks.addEventListener("click", (event) => {
  if (event.target.closest("a")) setMenuExpanded(false);
});

menuToggle.closest("nav").addEventListener("keydown", (event) => {
  if (
    event.key === "Escape" &&
    menuToggle.offsetWidth &&
    menuToggle.getAttribute("aria-expanded") === "true"
  ) {
    setMenuExpanded(false);
    menuToggle.focus();
  }
});

const tablist = document.querySelector("[data-feature-tabs]");
const panels = [...document.querySelectorAll("[data-feature]")];

function selectTab(selectedTab, moveFocus = false) {
  const previousTab = tablist.querySelector('[aria-selected="true"]');
  if (previousTab === selectedTab) return;

  for (const [index, tab] of tabs.entries()) {
    const selected = tab === selectedTab;
    const panel = panels[index];
    tab.setAttribute("aria-selected", String(selected));
    tab.tabIndex = selected ? 0 : -1;
    panel.hidden = !selected;
    panel.classList.toggle(
      "feature-panel-enter",
      selected && previousTab !== null,
    );
  }

  if (moveFocus) selectedTab.focus();
}

const tabs = panels.map((panel) => {
  const tab = document.createElement("button");
  tab.type = "button";
  tab.id = `tab-${panel.id}`;
  tab.textContent = panel.dataset.feature;
  tab.setAttribute("role", "tab");
  tab.setAttribute("aria-controls", panel.id);

  panel.setAttribute("role", "tabpanel");
  panel.setAttribute("aria-labelledby", tab.id);
  panel.tabIndex = 0;
  panel.querySelector(".feature-label").hidden = true;

  tab.addEventListener("click", () => selectTab(tab));
  return tab;
});

tablist.setAttribute("role", "tablist");
tablist.setAttribute("aria-label", "Library features");
tablist.append(...tabs);
selectTab(tabs[0]);
tablist.hidden = false;

tablist.addEventListener("keydown", (event) => {
  const index = tabs.indexOf(event.target);
  if (index === -1) return;

  let nextIndex;
  switch (event.key) {
    case "ArrowRight":
      nextIndex = (index + 1) % tabs.length;
      break;
    case "ArrowLeft":
      nextIndex = (index - 1 + tabs.length) % tabs.length;
      break;
    case "Home":
      nextIndex = 0;
      break;
    case "End":
      nextIndex = tabs.length - 1;
      break;
    default:
      return;
  }

  event.preventDefault();
  selectTab(tabs[nextIndex], true);
});

const starfield = document.querySelector(".starfield");
const starLayers = [...starfield.querySelectorAll("[data-parallax-speed]")].map(
  (element) => ({ element, speed: Number(element.dataset.parallaxSpeed) }),
);
const starTileHeight = Number.parseFloat(
  getComputedStyle(starfield).getPropertyValue("--star-tile-height"),
);
const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
let starFrame = null;

function updateStarfield() {
  starFrame = null;
  const scrollY = Math.max(0, window.scrollY);

  for (const { element, speed } of starLayers) {
    // The pattern repeats every tile, so the fixed layers always cover the viewport.
    const offset = (scrollY * speed) % starTileHeight;
    element.style.transform = `translate3d(0, ${-offset}px, 0)`;
  }
}

function requestStarfieldUpdate() {
  if (starFrame === null) starFrame = requestAnimationFrame(updateStarfield);
}

function syncStarfieldMotion() {
  if (reducedMotion.matches) {
    window.removeEventListener("scroll", requestStarfieldUpdate);
    if (starFrame !== null) cancelAnimationFrame(starFrame);
    starFrame = null;
    for (const { element } of starLayers)
      element.style.removeProperty("transform");
    return;
  }

  window.addEventListener("scroll", requestStarfieldUpdate, { passive: true });
  requestStarfieldUpdate();
}

reducedMotion.addEventListener("change", syncStarfieldMotion);
syncStarfieldMotion();
