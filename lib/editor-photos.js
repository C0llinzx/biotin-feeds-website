import { galleryDefaults, homeSlots } from "./editor-photo-catalog.js";
import { pages } from "./editor-pages.js";

export const maxPhotoBytes = 5 * 1024 * 1024;
export const routePhotoId = "[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}";
export const photoRoute = new RegExp("^/(editor/)?media/([a-z0-9-]+)/(" + routePhotoId + ")$");

export function photoSlots(page) {
  return page === "home" ? homeSlots : [{
    id: "product", section: "Product photo", label: pages[page].label,
    src: "assets/products/" + page + "-cutout.webp",
  }];
}

export function galleryPhotos(values) {
  return values.$photos?.gallery ?? galleryDefaults;
}

export function photoUrl(page, asset, privateView) {
  return (privateView ? "/editor" : "") + "/media/" + page + "/" + asset;
}

export function galleryPhotoUrl(photo, privateView) {
  return photo.asset ? photoUrl("home", photo.asset, privateView) : "/" + photo.src;
}

export function slotPhotoUrl(values, page, slot, privateView) {
  const asset = values.$photos?.slots?.[slot.id];
  return asset ? photoUrl(page, asset, privateView) : "/" + slot.src;
}

export function referencesPhoto(values, asset) {
  const photos = values.$photos;
  return Object.values(photos?.slots ?? {}).includes(asset) ||
    Boolean(photos?.gallery?.some(photo => photo.asset === asset));
}

function contentType(bytes) {
  if (bytes.length < 12) return null;
  const startsWith = (offset, ...signature) =>
    signature.every((byte, index) => bytes[offset + index] === byte);
  if (startsWith(0, 0xff, 0xd8, 0xff)) return "image/jpeg";
  if (startsWith(0, 0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a)) return "image/png";
  if (startsWith(0, 0x52, 0x49, 0x46, 0x46) && startsWith(8, 0x57, 0x45, 0x42, 0x50)) return "image/webp";
  return null;
}

function inputText(form, name, limit) {
  const value = form.get(name);
  return typeof value === "string" && value.trim().length <= limit ? value.trim() : "";
}

export async function photoChange(bucket, page, draft, form) {
  const action = form.get("action");
  const entry = form.get("entry");
  const galleryAction = action === "add" || action === "replace-gallery" || action === "remove";
  if (galleryAction && page !== "home") return {};
  const slot = !galleryAction && photoSlots(page).find(candidate => candidate.id === entry);
  if (!galleryAction && (action !== "replace" || !slot)) return {};

  const photos = draft.$photos ?? {};
  const gallery = galleryAction ? galleryPhotos(draft) : [];
  const index = galleryAction && action !== "add" ? gallery.findIndex(photo => photo.id === entry) : -1;
  if (galleryAction && action !== "add" && index < 0) return {};
  if (action === "remove") {
    return {draft: {...draft, $photos: {...photos, gallery: gallery.filter((_, i) => i !== index)}}};
  }

  const caption = galleryAction ? inputText(form, "caption", 160) : "";
  const alt = galleryAction ? inputText(form, "alt", 200) : "";
  const description = galleryAction ? inputText(form, "description", 600) : "";
  if (galleryAction && (!caption || !alt)) return {};

  const file = form.get("photo");
  if (!file || typeof file === "string" || file.size > maxPhotoBytes) return {};
  const bytes = new Uint8Array(await file.arrayBuffer());
  const mime = contentType(bytes);
  if (!mime) return {};
  const asset = crypto.randomUUID();
  await bucket.put(page + "/" + asset, bytes, {httpMetadata: {contentType: mime}});
  if (!galleryAction) {
    return {asset, draft: {...draft, $photos: {...photos, slots: {...photos.slots, [slot.id]: asset}}}};
  }

  const current = gallery[index];
  const next = {
    ...(current ?? {id: asset, featured: true, category: "", description: ""}),
    asset, title: caption, alt, description, label: "Maximise photo: " + caption,
  };
  const updated = action === "add" ? [...gallery, next] : gallery.map((photo, i) => i === index ? next : photo);
  return {asset, draft: {...draft, $photos: {...photos, gallery: updated}}};
}

export async function readPhotoForm(request, url) {
  const type = request.headers.get("Content-Type");
  const limit = maxPhotoBytes + 64 * 1024;
  if (request.headers.get("Origin") !== url.origin || !type?.startsWith("multipart/form-data;")
      || Number(request.headers.get("Content-Length")) > limit || !request.body) return null;
  let received = 0;
  const bounded = request.body.pipeThrough(new TransformStream({
    transform(chunk, controller) {
      received += chunk.byteLength;
      if (received > limit) throw new RangeError("Photo form exceeds size limit");
      controller.enqueue(chunk);
    },
  }));
  try {
    return await new Response(bounded, {headers: {"Content-Type": type}}).formData();
  } catch {
    return null;
  }
}
