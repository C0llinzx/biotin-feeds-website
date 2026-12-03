export function escapeHtml(value) {
  return String(value).replace(/[&<>"']/g, character => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;",
  })[character]);
}

export function privateHeaders(headers = new Headers()) {
  headers.set("Cache-Control", "private, no-store");
  headers.set("X-Robots-Tag", "noindex, nofollow, noarchive");
  headers.set("Referrer-Policy", "no-referrer");
  headers.set("X-Content-Type-Options", "nosniff");
  headers.set("X-Frame-Options", "DENY");
  return headers;
}

export function dashboardPath(id) {
  return "/editor/?page=" + encodeURIComponent(id);
}

function layout(title, content, script = "") {
  return '<!doctype html><html lang="en"><head><meta charset="utf-8">' +
    '<meta name="viewport" content="width=device-width, initial-scale=1">' +
    '<title>' + escapeHtml(title) + ' | Biotin Feeds</title>' +
    '<link rel="stylesheet" href="/assets/biotin-editor.css"></head><body class="biotin-editor">' +
    '<header class="editor-brand"><img src="/assets/biotin-mark.png" alt="" width="34" height="30"> Biotin Feeds</header>' +
    content + script + '</body></html>';
}

function htmlResponse(markup, status) {
  const headers = privateHeaders();
  headers.set("Content-Type", "text/html; charset=utf-8");
  headers.set("Content-Security-Policy", "default-src 'self'; base-uri 'none'; object-src 'none'; form-action 'self'; frame-ancestors 'none'");
  return new Response(markup, { status, headers });
}

export function message(title, text, status, back = "/editor/") {
  return htmlResponse(layout(title, '<main class="editor-message"><h1>' + escapeHtml(title) +
    '</h1><p>' + escapeHtml(text) + '</p><a href="' + escapeHtml(back) + '">Back to editor</a></main>'), status);
}

function textField(field, value) {
  const id = escapeHtml(field.id);
  const label = '<label for="' + id + '">' + escapeHtml(field.label) + '</label>';
  const settings = ' id="' + id + '" name="' + id + '" required maxlength="' + (field.multiline ? 2000 : 160) + '"';
  const input = field.multiline
    ? '<textarea' + settings + ' rows="3">' + escapeHtml(value) + '</textarea>'
    : '<input type="text"' + settings + ' value="' + escapeHtml(value) + '">';
  return '<div class="editor-field">' + label + input + '</div>';
}

export function dashboard(pages, id, page, state, notice, email) {
  const pageLinks = Object.entries(pages).map(([key, entry]) =>
    '<a href="' + dashboardPath(key) + '"' + (key === id ? ' aria-current="page"' : '') +
    '>' + escapeHtml(entry.label) + '</a>').join("");
  const fields = new Map();
  for (const field of page.fields) {
    if (!fields.has(field.section)) fields.set(field.section, []);
    fields.get(field.section).push(field);
  }
  const groups = [...fields].map(([section, entries]) =>
    '<fieldset><legend>' + escapeHtml(section) + '</legend>' +
    entries.map(field => textField(field, state.draft[field.id] ?? field.value)).join("") + '</fieldset>').join("");
  const hasDraft = state.draftVersion > state.publishedVersion;
  const previewLink = '/editor/preview?page=' + encodeURIComponent(id) + '&amp;version=' + state.draftVersion;
  const status = notice === "saved" ? "Draft saved." : notice === "published" ? "Changes published." : "";
  const markup = '<div class="editor-layout"><nav aria-label="Pages"><h2>Pages</h2>' + pageLinks +
    '</nav><main><div class="editor-heading"><div><h1>Edit ' + escapeHtml(page.label) +
    '</h1><p>' + (hasDraft ? 'Unpublished draft' : 'Published') + '</p></div>' +
    '<span class="editor-account">' + escapeHtml(email) + ' · <a href="/cdn-cgi/access/logout">Sign out</a></span></div>' +
    '<form method="post" action="/editor/save" id="editor-form"><input type="hidden" name="page" value="' +
    escapeHtml(id) + '"><input type="hidden" name="version" value="' + state.draftVersion + '">' +
    '<div class="editor-actions"><button type="submit">Save draft</button>' +
    (hasDraft ? '<a class="editor-action" id="preview-link" href="' + previewLink + '" target="_blank" rel="noopener">Preview draft</a>' : '') +
    '<a href="' + escapeHtml(page.path) + '" target="_blank" rel="noopener">View live page</a>' +
    '<span id="editor-status" role="status">' + status + '</span></div>' + groups + '</form></main></div>';
  return htmlResponse(layout("Edit " + page.label, markup, '<script src="/assets/biotin-editor.js" defer></script>'), 200);
}

export function previewToolbar(id, page, version) {
  return '<div class="biotin-draft-toolbar" role="region" aria-label="Draft preview"><strong>Draft preview</strong>' +
    '<span>' + escapeHtml(page.label) + (id === "home" ? "" : " · Product wording also updates on the home page") +
    '</span><a href="' + dashboardPath(id) + '">Back to editor</a>' +
    '<form method="post" action="/editor/publish"><input type="hidden" name="page" value="' +
    escapeHtml(id) + '"><input type="hidden" name="version" value="' + version +
    '"><button type="submit">Publish this page</button></form></div>';
}
