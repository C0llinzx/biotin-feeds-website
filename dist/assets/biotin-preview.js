const previewUrl = location.pathname + location.search;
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
