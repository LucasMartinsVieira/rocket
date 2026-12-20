const search = document.querySelector(".docs-search");
const input = search.querySelector("input");
const clearButton = search.querySelector("button");
const statusLine = document.querySelector(".search-status");
const groups = document.querySelectorAll("#directory section");
const guides = [...document.querySelectorAll("[data-search]")].map((item) => ({
  item,
  text: `${item.textContent} ${item.dataset.search}`.toLowerCase(),
}));

function filterGuides() {
  const query = input.value.trim().toLowerCase();
  const words = query.split(/\s+/);
  let matches = 0;

  for (const { item, text } of guides) {
    item.hidden = !words.every((word) => text.includes(word));
    if (!item.hidden) matches++;
  }
  for (const group of groups) {
    group.hidden = !group.querySelector("li:not([hidden])");
  }

  clearButton.hidden = !input.value;
  statusLine.textContent = query
    ? `${matches} ${matches === 1 ? "guide" : "guides"} found`
    : "";
  if (!matches) statusLine.textContent = "No guides found. Try another search.";
}

search.hidden = false;
input.addEventListener("input", filterGuides);
clearButton.addEventListener("click", () => {
  input.value = "";
  filterGuides();
  input.focus();
});
window.addEventListener("pageshow", filterGuides);
