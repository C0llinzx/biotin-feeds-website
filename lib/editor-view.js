import { editorPanelId, escapeHtml, privateHeaders } from "./editor-http.js";
import { photoEditor } from "./editor-photo-view.js";

const shortcuts = {
  event: {label: "Kano Event", text: "Kano 2026 event", photos: "Event photos"},
  gallery: {label: "Gallery", text: "Gallery", photos: "Gallery photos"},
};

const previewAnchors = new Map([
  ["Welcome", "top"],
  ["Feed finder", "finder"],
  ["Our story", "about"],
  ["What guides us", "principles"],
  ["Product catalogue", "products"],
  ["Why Biotin", "why"],
  ["Delivery coverage", "coverage"],
  ["Recognition", "recognition"],
  ["Kano 2026 event", "events"],
  ["Leadership", "team"],
  ["Gallery", "gallery"],
  ["Farmer stories", "testimonials"],
  ["Contact", "contact"],
  ["Footer", "footer"],
  ["Hero images", "top"],
  ["Team portraits", "team"],
  ["Event photos", "events"],
  ["Gallery photos", "gallery"],
]);

export function editorSection(id, value) {
  return id === "home" && Object.hasOwn(shortcuts, value) ? value : "";
}

export function dashboardPath(id, photos = false, section = "") {
  return "/editor/?page=" + encodeURIComponent(id) + (photos ? "&tab=photos" : "") +
    (editorSection(id, section) ? "&section=" + section : "");
}

function layout(title, content, script = "") {
  return '<!doctype html><html lang="en"><head><meta charset="utf-8">' +
    '<meta name="viewport" content="width=device-width, initial-scale=1">' +
    '<title>' + escapeHtml(title) + ' | Biotin Feeds</title>' +
    '<link rel="stylesheet" href="/assets/biotin-editor.css?v=workspace-v4"></head><body class="biotin-editor">' +
    content + script + '</body></html>';
}

function htmlResponse(markup, status) {
  const headers = privateHeaders();
  headers.set("Content-Type", "text/html; charset=utf-8");
  headers.set("Content-Security-Policy", "default-src 'self'; base-uri 'none'; object-src 'none'; form-action 'self'; frame-ancestors 'none'");
  return new Response(markup, {status, headers});
}

function brand() {
  return '<a class="editor-brand" href="/editor/?page=home">' +
    '<img src="/assets/biotin-mark.png" alt="" width="31" height="27">' +
    '<span>Biotin Feeds<small>Website editor</small></span></a>';
}

export function message(title, text, status, back = "/editor/") {
  return htmlResponse(layout(title, '<div class="editor-message">' + brand() +
    '<main><h1>' + escapeHtml(title) + '</h1><p>' + escapeHtml(text) +
    '</p><a class="editor-button" href="' + escapeHtml(back) + '">Back to editor</a></main></div>'), status);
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

function hiddenField(name, value) {
  return '<input type="hidden" name="' + escapeHtml(name) + '" value="' + escapeHtml(value) + '">';
}

function link(label, path, current = false) {
  return '<a href="' + escapeHtml(path) + '"' + (current ? ' aria-current="page"' : '') +
    '>' + escapeHtml(label) + '</a>';
}

function sidebar(id, section, email) {
  const home = id === "home";
  return '<aside class="editor-sidebar">' + brand() +
    '<nav class="editor-collections" aria-label="Workspace">' +
    link("Home", dashboardPath("home"), home && !section) +
    link("Products", dashboardPath(home ? "layer-mash" : id), !home) +
    link("Kano Event", dashboardPath("home", false, "event"), section === "event") +
    link("Gallery", dashboardPath("home", true, "gallery"), section === "gallery") +
    '<button type="button" class="editor-tutorial-trigger" aria-haspopup="dialog" hidden>Play tutorial</button>' +
    '</nav><div class="editor-account"><span>' + escapeHtml(email) +
    '</span><a href="/cdn-cgi/access/logout">Sign out</a></div></aside>';
}

const tutorialSteps = [
  {
    id: "navigation",
    title: "Find your content",
    description: "Use Home for website sections, Products to search by name, Kano Event for the recap, and Gallery for gallery photos.",
  },
  {
    id: "content",
    title: "Edit text or photos",
    description: "Choose a section, then open Text or Photos. Select Replace photo to swap an image. In Gallery, you can also add or remove photos.",
  },
  {
    id: "draft",
    title: "Save and preview",
    description: "Select Save draft after editing text. Photo changes save to your draft when you submit them. Open Preview draft to see your changes.",
  },
  {
    id: "publish",
    title: "Publish when ready",
    description: "In the draft preview, select Publish this page. This publishes all saved changes for that page.",
    illustration: '<div class="editor-tutorial-preview" aria-hidden="true"><span>Draft preview</span><strong>Publish this page</strong></div>',
  },
];

function tutorial() {
  return '<dialog class="editor-tutorial" aria-labelledby="editor-tutorial-navigation-title" ' +
    'aria-describedby="editor-tutorial-navigation-copy">' +
    '<div class="editor-tutorial-progress"><p>Website editor tutorial</p><span data-tutorial-count>Step 1 of ' +
    tutorialSteps.length + '</span></div><progress aria-hidden="true" max="' + tutorialSteps.length + '" value="1"></progress>' +
    tutorialSteps.map(({id, title, description, illustration = ""}) =>
      '<section data-tutorial-step="' + id + '" hidden><h2 id="editor-tutorial-' + id + '-title" tabindex="-1">' +
      escapeHtml(title) + '</h2><p id="editor-tutorial-' + id + '-copy">' + escapeHtml(description) +
      '</p>' + illustration + '</section>').join("") +
    '<div class="editor-tutorial-actions"><button type="button" class="editor-button-quiet" data-tutorial-skip>Skip tutorial</button>' +
    '<div><button type="button" data-tutorial-back hidden>Back</button>' +
    '<button type="button" class="editor-button-primary" data-tutorial-next>Next</button></div></div></dialog>';
}

function textPanels(page, draft, onlyLabel) {
  const fields = new Map();
  const hidden = [];
  for (const field of page.fields) {
    const value = draft[field.id] ?? field.value;
    if (onlyLabel && field.section !== onlyLabel) {
      hidden.push(hiddenField(field.id, value));
    } else {
      if (!fields.has(field.section)) fields.set(field.section, []);
      fields.get(field.section).push(textField(field, value));
    }
  }
  const panels = Array.from(fields, ([label, entries]) => ({
    label,
    markup: '<fieldset><legend>' + escapeHtml(label) + '</legend>' + entries.join("") + '</fieldset>',
  }));
  return {panels, preserved: hidden.join("")};
}

function panelNavigation(panels, id, photos, pages) {
  const products = id === "home" ? "" : '<div class="editor-product-browser">' +
    '<h2>Products</h2><div class="editor-product-search" hidden><label for="editor-product-search">Search products</label>' +
    '<input type="search" id="editor-product-search" placeholder="Search products" autocomplete="off"></div>' +
    '<nav class="editor-product-list" aria-label="Products">' + Object.entries(pages)
      .filter(([key]) => key !== "home").map(([key, product]) => link(product.label, dashboardPath(key, photos), id === key)).join("") +
    '</nav><p class="editor-search-empty" role="status" hidden>No matching products.</p></div>';
  const sections = panels.length < 2 ? "" : '<div class="editor-sections"><h2>Sections</h2>' +
    '<nav class="editor-section-list" aria-label="Sections">' + panels.map(({label}) =>
      '<a href="#' + editorPanelId(label) + '">' + escapeHtml(label) + '</a>').join("") + '</nav></div>';
  return products || sections ? '<aside class="editor-index">' + products + sections + '</aside>' : "";
}

function panelContent(panels, photos) {
  return panels.map(({label, markup, toolbar = ""}) =>
    '<section class="editor-panel" id="' + editorPanelId(label) + '" data-editor-panel data-preview-anchor="' +
    (previewAnchors.get(label) ?? "") + '" tabindex="-1">' +
    (photos ? '<h2>' + escapeHtml(label) + '</h2>' + toolbar +
      '<div class="editor-photo-grid">' + markup + '</div>' : markup) + '</section>').join("");
}

function miniPreview(id, page, state, firstPanel) {
  const url = "/editor/mini-preview?page=" + encodeURIComponent(id);
  const anchor = previewAnchors.get(firstPanel?.label);
  return '<dialog id="editor-mini-preview" class="editor-mini-preview" aria-labelledby="editor-mini-title">' +
    '<div class="editor-mini-heading"><div><h2 id="editor-mini-title">Mini preview</h2><p>' +
    (state.draftVersion > state.publishedVersion ? "Saved draft" : "Published page") + '</p></div>' +
    '<form method="dialog"><button type="submit" class="editor-mini-close" autofocus>Close preview</button></form></div>' +
    '<iframe title="' + escapeHtml(page.label + " mini preview") + '" data-preview-url="' + escapeHtml(url) +
    '" src="' + escapeHtml(url + (anchor ? "#" + anchor : "")) + '" loading="lazy"></iframe>' +
    '<p class="editor-mini-error" data-mini-error hidden>Preview unavailable. Reload the editor to try again.</p></dialog>';
}

function toolbar(id, page, state, notice, photos, section) {
  const hasDraft = state.draftVersion > state.publishedVersion;
  const status = notice === "published" ? "Changes published" : hasDraft ? "Draft saved" : "Published";
  const stateName = hasDraft ? "draft" : "published";
  const preview = "/editor/preview?page=" + encodeURIComponent(id) + "&version=" + state.draftVersion +
    (photos ? "&tab=photos" : "") + (section ? "&section=" + section : "");
  return '<div class="editor-toolbar"><div class="editor-toolbar-title">' +
    '<h1>' + escapeHtml(shortcuts[section]?.label ?? page.label) + '</h1>' +
    '<span id="editor-status" class="editor-status" role="status" data-state="' + stateName + '">' + status + '</span></div>' +
    '<div class="editor-actions"><a class="editor-button editor-button-quiet" href="' + escapeHtml(page.path) +
    '" target="_blank" rel="noopener">View live page</a>' +
    (hasDraft ? '<a class="editor-button" id="preview-link" href="' + escapeHtml(preview) +
      '" target="_blank" rel="noopener">Preview draft</a>' : '') +
    (photos ? '' : '<button class="editor-button editor-button-primary" type="submit" form="editor-form">Save draft</button>') +
    '</div></div>';
}

export function dashboard(pages, id, page, state, notice, email, photos, storageReady, section = "") {
  const shortcut = shortcuts[section];
  const {panels, preserved} = photos
    ? {panels: storageReady ? photoEditor(id, state, section, shortcut?.photos) : [], preserved: ""}
    : textPanels(page, state.draft, shortcut?.text);
  const index = panelNavigation(panels, id, photos, pages);
  const tabs = '<div class="editor-content-bar"><nav class="editor-tabs" aria-label="Content type">' +
    link("Text", dashboardPath(id, false, section), !photos) +
    link("Photos", dashboardPath(id, true, section), photos) + '</nav>' +
    '<button type="button" class="editor-mini-open" aria-haspopup="dialog" aria-controls="editor-mini-preview" hidden>Preview</button></div>';
  const photoTip = storageReady
    ? "Photo changes save to your draft. Upload a JPG, PNG or WebP up to 5 MB."
    : "Image storage is still being configured.";
  const content = photos
    ? '<p class="editor-note">' + photoTip + '</p>' + panelContent(panels, true)
    : '<form method="post" action="/editor/save" id="editor-form">' +
      hiddenField("page", id) + hiddenField("version", state.draftVersion) +
      hiddenField("section", section) + hiddenField("panel", "") + preserved + panelContent(panels, false) + '</form>';
  const markup = '<a class="editor-skip" href="#editor-main">Skip to editor</a><div class="editor-layout">' +
    sidebar(id, section, email) + '<main id="editor-main" class="editor-main">' +
    toolbar(id, page, state, notice, photos, section) +
    '<div class="editor-workspace">' + index + '<div class="editor-content">' + tabs + content +
    '</div>' + miniPreview(id, page, state, panels[0]) + '</div></main></div>' + tutorial();
  return htmlResponse(layout("Edit " + (shortcut?.label ?? page.label), markup,
    '<script src="/assets/biotin-editor.js?v=workspace-v3" defer></script>' +
    '<script src="/assets/biotin-tutorial.js" defer></script>'), 200);
}

export function previewToolbar(id, page, version, photos = false, section = "") {
  return '<div class="biotin-draft-toolbar" role="region" aria-label="Draft preview"><div>' +
    '<strong>Draft preview</strong><span>' + escapeHtml(page.label) +
    (id === "home" ? " · Publishing applies all saved home page edits." : " · Product edits also update the home page.") +
    '</span></div><a href="' + escapeHtml(dashboardPath(id, photos, section)) + '">Back to editor</a>' +
    '<form method="post" action="/editor/publish">' + hiddenField("page", id) + hiddenField("version", version) +
    hiddenField("section", section) + (photos ? hiddenField("tab", "photos") : "") +
    '<button type="submit">Publish this page</button></form></div>';
}
