import { escapeHtml } from "./editor-http.js";
import { galleryPhotoUrl, photoSlots, photoUrl, slotPhotoUrl } from "./editor-photos.js";

function galleryCard(photo, index) {
  return '<button class="gallery-item' + escapeHtml(photo.style ?? "") +
    '" type="button" data-gallery-index="' + index + '" aria-label="' + escapeHtml(photo.label) +
    '"><img src="' + escapeHtml(photo.src) + '" alt="' + escapeHtml(photo.alt) +
    '" loading="lazy" decoding="async"><span class="gallery-caption">' +
    (photo.category ? '<small>' + escapeHtml(photo.category) + '</small>' : '') +
    '<b>' + escapeHtml(photo.title) + '</b><i aria-hidden="true">↗</i></span></button>';
}

function annotateGallery(rewriter, entries, privateView) {
  const gallery = entries.map(photo => ({
    src: galleryPhotoUrl(photo, privateView), category: photo.category,
    title: photo.title, description: photo.description, alt: photo.alt,
  }));
  const cards = entries.map((photo, index) => photo.featured ? galleryCard({...photo, src: gallery[index].src}, index) : "");
  rewriter.on(".gallery-grid", {
    element(element) {
      if (cards.some(Boolean)) element.setInnerContent(cards.join(""), {html: true});
      else element.remove();
    },
  });
  rewriter.on(".gallery-note", {
    element(element) {
      if (!gallery.length) {
        element.remove();
        return;
      }
      const count = cards.filter(Boolean).length;
      element.setInnerContent(
        (count ? '<span>' + count + (count === 1 ? ' selected moment' : ' selected moments') + ' from our Kaduna operation</span>' : '') +
        '<button id="openFullGallery" type="button">' +
        (gallery.length === 1 ? 'Explore the photograph' : 'Explore all ' + gallery.length + ' photographs') +
        ' <i aria-hidden="true">↗</i></button>', {html: true});
    },
  });
  return gallery;
}

function imageSource(rewriter, selector, src) {
  rewriter.on(selector, {element(element) { element.setAttribute("src", src); }});
}

export function productPhoto(values, page, privateView) {
  const asset = values.$photos?.slots?.product;
  return asset ? photoUrl(page, asset, privateView) : undefined;
}

export function annotatePhotos(rewriter, id, values, privateView) {
  const photos = values.$photos;
  if (!photos) return {};
  if (id !== "home") {
    const src = productPhoto(values, id, privateView);
    if (src) imageSource(rewriter, ".product-hero figure img", src);
    return {};
  }

  const portraits = {};
  for (const slot of photoSlots(id)) {
    if (!photos.slots?.[slot.id]) continue;
    const src = slotPhotoUrl(values, id, slot, privateView);
    if (slot.selector) {
      imageSource(rewriter, slot.selector, src);
    } else {
      portraits[slot.src] = src;
      if (slot.id === "team-abdullahi-ishola") imageSource(rewriter, ".founder-portrait img", src);
    }
  }
  const gallery = photos.gallery ? annotateGallery(rewriter, photos.gallery, privateView) : undefined;
  return {portraits, gallery};
}
