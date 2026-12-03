import { galleryPhotos, galleryPhotoUrl, photoSlots, slotPhotoUrl } from "./editor-photos.js";
import { editorPanelId, escapeHtml } from "./editor-http.js";

function photoForm(page, version, section, panel, action, entry, body, submit, remove = false) {
  return '<form method="post" action="/editor/images" enctype="multipart/form-data" class="editor-photo-form">' +
    '<input type="hidden" name="page" value="' + escapeHtml(page) + '">' +
    '<input type="hidden" name="version" value="' + version + '">' +
    '<input type="hidden" name="section" value="' + escapeHtml(section) + '">' +
    '<input type="hidden" name="panel" value="' + escapeHtml(editorPanelId(panel)) + '">' +
    '<input type="hidden" name="action" value="' + action + '">' +
    '<input type="hidden" name="entry" value="' + escapeHtml(entry) + '">' +
    body + '<button type="submit"' + (remove ? ' class="editor-remove-photo"' : '') + '>' + submit + '</button></form>';
}

function filePicker(label, fieldId) {
  return '<div class="editor-field"><label for="' + fieldId + '">' + escapeHtml(label) +
    '</label><input type="file" id="' + fieldId + '" name="photo" accept="image/jpeg,image/png,image/webp" required></div>';
}

function galleryFields(id, caption = "", alt = "", description = "") {
  return '<div class="editor-field"><label for="photo-caption-' + id + '">Caption</label>' +
    '<input type="text" id="photo-caption-' + id + '" name="caption" required maxlength="160" value="' +
    escapeHtml(caption) + '"></div><div class="editor-field"><label for="photo-alt-' + id +
    '">Image description for screen readers</label><input type="text" id="photo-alt-' + id +
    '" name="alt" required maxlength="200" value="' + escapeHtml(alt) + '"></div>' +
    '<div class="editor-field"><label for="photo-description-' + id + '">Gallery description (optional)</label>' +
    '<textarea id="photo-description-' + id + '" name="description" rows="2" maxlength="600">' +
    escapeHtml(description) + '</textarea></div>';
}

function thumb(source) {
  return '<img class="editor-photo-thumb" src="' + escapeHtml(source) + '" alt="" width="320" height="180" loading="lazy" decoding="async">';
}

export function photoEditor(page, state, section, onlyLabel) {
  const version = state.draftVersion;
  const draft = state.draft;
  const slots = new Map();
  for (const slot of photoSlots(page)) {
    if (onlyLabel && onlyLabel !== slot.section) continue;
    if (!slots.has(slot.section)) slots.set(slot.section, []);
    slots.get(slot.section).push(
      '<article class="editor-photo-card">' + thumb(slotPhotoUrl(draft, page, slot, true)) +
      '<h3>' + escapeHtml(slot.label) + '</h3>' +
      '<details><summary>Replace photo</summary>' +
      photoForm(page, version, section, slot.section, "replace", slot.id,
        filePicker("Choose a replacement", "photo-file-" + slot.id), "Save replacement") + '</details></article>');
  }
  const sections = Array.from(slots, ([label, cards]) => ({label, markup: cards.join("")}));
  const galleryLabel = "Gallery photos";
  if (page !== "home" || (onlyLabel && onlyLabel !== galleryLabel)) return sections;

  const newCard = '<details class="editor-add-photo"><summary>Add a gallery photo</summary>' +
    photoForm(page, version, section, galleryLabel, "add", "", filePicker("Choose a photo", "photo-file-new") +
      galleryFields("new"), "Save new photo") + '</details>';
  const cards = galleryPhotos(draft).map(photo =>
    '<article class="editor-photo-card">' + thumb(galleryPhotoUrl(photo, true)) +
    '<h3>' + escapeHtml(photo.title) + '</h3>' +
    '<details><summary>Replace photo</summary>' +
    photoForm(page, version, section, galleryLabel, "replace-gallery", photo.id,
      filePicker("Choose a replacement", "photo-file-" + photo.id) +
      galleryFields(photo.id, photo.title, photo.alt, photo.description), "Save replacement") + '</details>' +
    photoForm(page, version, section, galleryLabel, "remove", photo.id, "", "Remove photo from draft", true) +
    '</article>').join("");
  return [{label: galleryLabel, toolbar: newCard, markup: cards}, ...sections];
}
