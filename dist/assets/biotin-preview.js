const previewUrl = location.pathname + location.search;
const isMiniPreview = location.pathname === "/editor/mini-preview";

if (isMiniPreview) {
  // Keep the embedded page on the saved preview while allowing in-page navigation.
  document.addEventListener("click", event => {
    const link = event.target.closest("a[href]");
    if (!link || link.getAttribute("href").startsWith("#")) return;
    event.preventDefault();
    event.stopImmediatePropagation();
  }, true);
}

for (const link of document.querySelectorAll('a[href^="#"]')) {
  link.addEventListener("click", event => {
    if (event.defaultPrevented || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
    const fragment = link.getAttribute("href");
    if (fragment.length <= 1) return;
    const target = document.getElementById(fragment.slice(1));
    if (!target) return;
    event.preventDefault();
    history.pushState(null, "", previewUrl + fragment);
    target.scrollIntoView();
  });
}
