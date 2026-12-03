import { escapeHtml, privateHeaders } from "./editor-http.js";
import { photoEditor } from "./editor-photo-view.js";

export function dashboardPath(id, photos = false) {
  return "/editor/?page=" + encodeURIComponent(id) + (photos ? "&tab=photos" : "");
}

function layout(title, content, script = "") {
  return '<!doctype html><html lang="en"><head><meta charset="utf-8">' +
    '<meta name="viewport" content="width=device-width, initial-scale=1">' +
    '<title>' + escapeHtml(title) + ' | Biotin Feeds</title>' +
    '<link rel="stylesheet" href="/assets/biotin-editor.css?v=photos-v1"></head><body class="biotin-editor">' +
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

export function dashboard(pages, id, page, state, notice, email, photos, storageReady) {
  const pageLinks = Object.entries(pages).map(([key, entry]) =>
    '<a href="' + escapeHtml(dashboardPath(key, photos)) + '"' + (key === id ? ' aria-current="page"' : '') +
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
  const previewLink = '/editor/preview?page=' + encodeURIComponent(id) + '&amp;version=' + state.draftVersion +
    (photos ? '&amp;tab=photos' : '');
  const status = notice === "saved" ? "Draft saved." : notice === "published" ? "Changes published." : "";
  const pageTabs = '<nav class="editor-tabs" aria-label="Content type">' +
    '<a href="' + dashboardPath(id) + '"' + (photos ? '' : ' aria-current="page"') + '>Text</a>' +
    '<a href="' + escapeHtml(dashboardPath(id, true)) + '"' + (photos ? ' aria-current="page"' : '') + '>Photos</a></nav>';
  const actions = '<div class="editor-actions">' +
    (photos ? '' : '<button type="submit">Save draft</button>') +
    (hasDraft ? '<a class="editor-action" id="preview-link" href="' + previewLink + '" target="_blank" rel="noopener">Preview draft</a>' : '') +
    '<a href="' + escapeHtml(page.path) + '" target="_blank" rel="noopener">View live page</a>' +
    '<span id="editor-status" role="status">' + status + '</span></div>';
  const content = photos
    ? actions + '<p>Photo changes save to your draft. Upload a JPG, PNG or WebP up to 5 MB.</p>' +
      photoEditor(id, state, storageReady)
    : '<form method="post" action="/editor/save" id="editor-form"><input type="hidden" name="page" value="' +
      escapeHtml(id) + '"><input type="hidden" name="version" value="' + state.draftVersion + '">' +
      actions + groups + '</form>';
  const markup = '<div class="editor-layout"><nav aria-label="Pages"><h2>Pages</h2>' + pageLinks +
    '</nav><main><div class="editor-heading"><div><h1>Edit ' + escapeHtml(page.label) +
    '</h1><p>' + (hasDraft ? 'Unpublished draft' : 'Published') + '</p></div>' +
    '<span class="editor-account">' + escapeHtml(email) + ' · <a href="/cdn-cgi/access/logout">Sign out</a></span></div>' +
    pageTabs + content + '</main></div>';
  return htmlResponse(layout("Edit " + page.label, markup,
    photos ? '' : '<script src="/assets/biotin-editor.js" defer></script>'), 200);
}

export function previewToolbar(id, page, version, photos = false) {
  return '<div class="biotin-draft-toolbar" role="region" aria-label="Draft preview"><strong>Draft preview</strong>' +
    '<span>' + escapeHtml(page.label) + (id === "home" ? "" : " · Product content also updates on the home page") +
    '</span><a href="' + escapeHtml(dashboardPath(id, photos)) + '">Back to editor</a>' +
    '<form method="post" action="/editor/publish"><input type="hidden" name="page" value="' +
    escapeHtml(id) + '"><input type="hidden" name="version" value="' + version +
    '">' + (photos ? '<input type="hidden" name="tab" value="photos">' : '') +
    '<button type="submit">Publish this page</button></form></div>';
}
