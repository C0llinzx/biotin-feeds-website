const panels = Array.from(document.querySelectorAll("[data-editor-panel]"));
const sectionLinks = Array.from(document.querySelectorAll(".editor-section-list a"));
const draftForm = document.getElementById("editor-form");
const currentPanel = draftForm?.elements.namedItem("panel");
const previewLink = document.getElementById("preview-link");
const statusMessage = document.getElementById("editor-status");
let dirty = false;

function showPanel(id) {
  const selected = panels.find(panel => panel.id === id) ?? panels[0];
  if (!selected) return;
  for (const panel of panels) panel.hidden = panel !== selected;
  for (const link of sectionLinks) {
    if (link.hash === "#" + selected.id) link.setAttribute("aria-current", "location");
    else link.removeAttribute("aria-current");
  }
  if (currentPanel) currentPanel.value = selected.id;
  return selected;
}

showPanel(location.hash.slice(1));
addEventListener("hashchange", () => showPanel(location.hash.slice(1)));
for (const link of sectionLinks) {
  link.addEventListener("click", event => {
    if (event.defaultPrevented || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    const selected = showPanel(link.hash.slice(1));
    if (!selected) return;
    if (location.hash !== link.hash) history.pushState(null, "", link.hash);
    selected.focus({preventScroll: true});
    selected.scrollIntoView({block: "nearest"});
  });
}

const search = document.getElementById("editor-product-search");
if (search) {
  const products = Array.from(document.querySelectorAll(".editor-product-list a"));
  const empty = document.querySelector(".editor-search-empty");
  search.parentElement.hidden = false;
  search.addEventListener("input", () => {
    const term = search.value.trim().toLowerCase();
    let matches = 0;
    for (const product of products) {
      product.hidden = !product.textContent.toLowerCase().includes(term);
      if (!product.hidden) matches++;
    }
    empty.hidden = matches > 0;
  });
}

if (draftForm) {
  draftForm.addEventListener("input", () => {
    dirty = true;
    statusMessage.textContent = "Unsaved changes";
    statusMessage.dataset.state = "unsaved";
    previewLink?.setAttribute("aria-disabled", "true");
  });

  draftForm.addEventListener("invalid", event => {
    const panel = event.target.closest("[data-editor-panel]");
    if (!panel || !panel.hidden) return;
    showPanel(panel.id);
    history.replaceState(null, "", "#" + panel.id);
  }, true);

  previewLink?.addEventListener("click", event => {
    if (!dirty) return;
    event.preventDefault();
    statusMessage.textContent = "Save the draft before previewing";
  });

  draftForm.addEventListener("submit", () => { dirty = false; });
  addEventListener("beforeunload", event => {
    if (!dirty) return;
    event.preventDefault();
    event.returnValue = true;
  });
}
