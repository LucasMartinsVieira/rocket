const tablist = document.querySelector("[data-feature-tabs]");
const panels = [...document.querySelectorAll("[data-feature]")];
const stack = document.querySelector(".phone-stack");

// Leave each screenshot with its feature description when scripts are disabled.
const phones = panels.map((panel, index) => {
  const phone = document.createElement("button");
  phone.type = "button";
  phone.setAttribute("aria-label", `Show ${panel.dataset.feature} features`);
  const image = panel.querySelector(".app-shot");
  phone.setAttribute("aria-description", image.alt);
  phone.setAttribute("aria-controls", panel.id);
  phone.append(image);
  phone.addEventListener("click", () => selectTab(tabs[index]));
  return phone;
});

function selectTab(selectedTab, moveFocus = false) {
  const previousTab = tablist.querySelector('[aria-selected="true"]');
  if (previousTab === selectedTab) return;

  const activeIndex = tabs.indexOf(selectedTab);
  for (const [index, tab] of tabs.entries()) {
    const selected = tab === selectedTab;
    const panel = panels[index];
    tab.setAttribute("aria-selected", String(selected));
    tab.tabIndex = selected ? 0 : -1;
    panel.hidden = !selected;
    phones[index].setAttribute("aria-pressed", String(selected));
    phones[index].classList.toggle(
      "next-phone",
      index === (activeIndex + 1) % tabs.length,
    );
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

  tab.addEventListener("click", () => selectTab(tab));
  return tab;
});

tablist.setAttribute("role", "tablist");
tablist.setAttribute("aria-label", "Library features");
tablist.append(...tabs);
stack.append(...phones);
selectTab(tabs[0]);
stack.hidden = false;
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

// Keep the static GitHub link if release metadata is unavailable or ambiguous.
async function showLatestRelease() {
  const repo = "LucasMartinsVieira/rocket";
  const response = await fetch(
    `https://api.github.com/repos/${repo}/releases/latest`,
    {
      referrerPolicy: "no-referrer",
    },
  );
  if (!response.ok) return;

  const { tag_name: tag, published_at, assets } = await response.json();
  const date = new Date(published_at);
  if (!tag || !published_at || Number.isNaN(date.getTime())) return;

  const apks = assets.filter(
    (asset) => asset.state === "uploaded" && /\.apk$/i.test(asset.name),
  );
  if (apks.length !== 1) return;

  const [apk] = apks;
  const releases = `https://github.com/${repo}/releases`;
  const version = encodeURIComponent(tag);
  const url = `${releases}/download/${version}/${encodeURIComponent(apk.name)}`;
  if (
    apk.browser_download_url !== url ||
    !Number.isSafeInteger(apk.size) ||
    apk.size <= 0
  )
    return;

  const published = date.toLocaleDateString("en-US", {
    dateStyle: "medium",
    timeZone: "UTC",
  });
  const mb = (apk.size / 1_000_000).toFixed(1);
  document.getElementById("release-info").textContent =
    `${tag} · ${published} · ${mb} MB`;
  const notes = document.getElementById("release-notes");
  notes.href = `${releases}/tag/${version}`;
  notes.hidden = false;
  const link = document.getElementById("apk-link");
  link.href = url;
  link.querySelector("span").textContent = "Download APK";
}

showLatestRelease().catch(() => {
  // Network failures leave the release and installation links usable.
});
