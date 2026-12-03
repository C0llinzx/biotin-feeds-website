import { galleryPhotos, galleryPhotoUrl, photoSlots, slotPhotoUrl } from "./editor-photos.js";
import { escapeHtml } from "./editor-http.js";

function photoForm(page, version, action, entry, body, submit, remove = false) {
  return '<form method="post" action="/editor/images" enctype="multipart/form-data" class="editor-photo-form">' +
    '<input type="hidden" name="page" value="' + escapeHtml(page) + '">' +
    '<input type="hidden" name="version" value="' + version + '">' +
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

export function photoEditor(page, state, storageReady) {
  if (!storageReady) return '<p>Image storage is still being configured.</p>';
  const version = state.draftVersion;
  const draft = state.draft;
  const slots = new Map();
  for (const slot of photoSlots(page)) {
    if (!slots.has(slot.section)) slots.set(slot.section, []);
    slots.get(slot.section).push(
      '<article class="editor-photo-card">' + thumb(slotPhotoUrl(draft, page, slot, true)) +
      '<h3>' + escapeHtml(slot.label) + '</h3>' +
      photoForm(page, version, "replace", slot.id,
        filePicker("Choose a replacement", "photo-file-" + slot.id), "Save replacement") + '</article>');
  }
  const sections = Array.from(slots, ([label, cards]) => '<section class="editor-photo-section"><h2>' +
    escapeHtml(label) + '</h2><div class="editor-photo-grid">' + cards.join("") + '</div></section>').join("");
  if (page !== "home") return sections;

  const newCard = '<article class="editor-photo-card"><h3>Add a gallery photo</h3>' +
    photoForm(page, version, "add", "", filePicker("Choose a photo", "photo-file-new") +
      galleryFields("new"), "Save new photo") + '</article>';
  const cards = galleryPhotos(draft).map(photo =>
    '<article class="editor-photo-card">' + thumb(galleryPhotoUrl(photo, true)) +
    '<h3>' + escapeHtml(photo.title) + '</h3>' +
    photoForm(page, version, "replace-gallery", photo.id,
      filePicker("Choose a replacement", "photo-file-" + photo.id) +
      galleryFields(photo.id, photo.title, photo.alt, photo.description), "Save replacement") +
    photoForm(page, version, "remove", photo.id, "", "Remove photo from draft", true) + '</article>').join("");
  return '<section class="editor-photo-section"><h2>Gallery photos</h2><div class="editor-photo-grid">' +
    newCard + cards + '</div></section>' + sections;
}
