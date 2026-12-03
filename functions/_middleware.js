import { editorEmail, editorIsConfigured } from "../lib/editor-auth.js";
import { privateHeaders } from "../lib/editor-http.js";
import { pages } from "../lib/editor-pages.js";
import { photoChange, photoRoute, readPhotoForm, referencesPhoto } from "../lib/editor-photos.js";
import { renderPage } from "../lib/editor-render.js";
import { publishDraft, readPage, readPublished, saveDraft } from "../lib/editor-store.js";
import { dashboard, dashboardPath, editorSection, message } from "../lib/editor-view.js";

const pagesByPath = new Map(Object.entries(pages).map(([id, page]) => [page.path, id]));
const editorRoot = "/editor/";

function parseVersion(value) {
  if (typeof value !== "string" || !/^\d{1,15}$/.test(value)) return null;
  return Number(value);
}

function redirect(path) {
  const headers = privateHeaders();
  headers.set("Location", path);
  return new Response(null, {status: 303, headers});
}

function conflict(page, photos = false, section = "") {
  return message("This draft has changed", "Open the editor to review the latest saved draft.", 409, dashboardPath(page, photos, section));
}

function editorNotice(id, photos, section, notice, panel = "") {
  const fragment = typeof panel === "string" && /^section-[a-z0-9-]{1,80}$/.test(panel) ? "#" + panel : "";
  return redirect(dashboardPath(id, photos, section) + "&notice=" + notice + fragment);
}

function formDataToDraft(form, page) {
  const entries = [];
  for (const {id, multiline, value: original} of page.fields) {
    const values = form.getAll(id);
    if (values.length !== 1) return null;
    const text = values[0].replace(/\r\n?/g, "\n").trim();
    if (!text || text.length > (multiline ? 2000 : 160)) return null;
    if (text !== original) entries.push([id, text]);
  }
  return Object.fromEntries(entries);
}

async function servePhoto(context, match, privateView) {
  const {env, request} = context;
  const [, , page, asset] = match;
  const notFound = () => new Response(null, {status: 404, headers: {"Cache-Control": "no-store"}});
  if (!Object.hasOwn(pages, page) || !env.CONTENT_DB || !env.PHOTO_BUCKET) return notFound();
  if (request.method !== "GET" && request.method !== "HEAD") return notFound();
  const state = await readPage(env.CONTENT_DB, page);
  if (!referencesPhoto(state.published, asset) && !(privateView && referencesPhoto(state.draft, asset))) {
    return notFound();
  }
  const headers = privateView ? privateHeaders() : new Headers({
    "Cache-Control": "public, no-cache", "X-Content-Type-Options": "nosniff",
  });
  const etag = '"' + asset + '"';
  if (!privateView) {
    headers.set("ETag", etag);
    if (request.headers.get("If-None-Match") === etag) return new Response(null, {status: 304, headers});
  }
  const key = page + "/" + asset;
  const object = request.method === "HEAD" ? await env.PHOTO_BUCKET.head(key) : await env.PHOTO_BUCKET.get(key);
  if (!object) return notFound();
  headers.set("Content-Type", object.httpMetadata.contentType);
  headers.set("Content-Length", String(object.size));
  return new Response(request.method === "HEAD" ? null : object.body, {headers});
}

async function saveImage(context, url) {
  const {request, env} = context;
  if (!env.PHOTO_BUCKET) return message("Photo storage unavailable", "Image storage still needs to be configured.", 503);
  const form = await readPhotoForm(request, url);
  const id = form?.get("page");
  const version = parseVersion(form?.get("version"));
  if (!Object.hasOwn(pages, id) || version === null) {
    return message("Photo could not be saved", "Open the Photos tab and choose a JPG, PNG or WebP up to 5 MB.", 400);
  }
  const section = editorSection(id, form.get("section"));
  const state = await readPage(env.CONTENT_DB, id);
  if (state.draftVersion !== version) return conflict(id, true, section);
  const change = await photoChange(env.PHOTO_BUCKET, id, state.draft, form);
  if (!change.draft) {
    return message("Photo could not be saved", "Check the photo format and size, and complete its required fields.", 422, dashboardPath(id, true, section));
  }
  if (!await saveDraft(env.CONTENT_DB, id, version, change.draft)) {
    if (change.asset) {
      await env.PHOTO_BUCKET.delete(id + "/" + change.asset).catch(() => {});
    }
    return conflict(id, true, section);
  }
  return editorNotice(id, true, section, "saved", form.get("panel"));
}

async function readForm(request, url) {
  if (request.headers.get("Origin") !== url.origin ||
      !request.headers.get("Content-Type")?.startsWith("application/x-www-form-urlencoded")) return null;

  const limit = 192_000;
  if (Number(request.headers.get("Content-Length")) > limit || !request.body) return null;
  const reader = request.body.getReader();
  const decoder = new TextDecoder();
  let bytes = 0;
  let text = "";
  for (;;) {
    const {done, value} = await reader.read();
    if (done) break;
    bytes += value.byteLength;
    if (bytes > limit) {
      await reader.cancel();
      return null;
    }
    text += decoder.decode(value, {stream: true});
  }
  return new URLSearchParams(text + decoder.decode());
}

async function handleEdit(context, url) {
  const {request, env} = context;
  if (!editorIsConfigured(env)) {
    return message("Editor unavailable", "The editing dashboard still needs to be configured.", 503);
  }
  const email = await editorEmail(request, env);
  if (!email) return message("Access denied", "Sign in using an approved email address.", 403);
  const db = env.CONTENT_DB;
  const image = url.pathname.match(photoRoute);
  if (image) return servePhoto(context, image, true);
  if (request.method === "POST" && url.pathname === "/editor/images") return saveImage(context, url);

  if (request.method === "GET") {
    if (url.pathname === "/editor") return redirect(editorRoot + url.search);
    const id = url.searchParams.get("page") || "home";
    if (!Object.hasOwn(pages, id)) return message("Page unavailable", "Choose a page from the editor.", 404);
    const page = pages[id];
    const photos = url.searchParams.get("tab") === "photos";
    const section = editorSection(id, url.searchParams.get("section"));
    if (url.pathname === editorRoot) {
      return dashboard(pages, id, page, await readPage(db, id), url.searchParams.get("notice"), email, photos, Boolean(env.PHOTO_BUCKET), section);
    }
    const mini = url.pathname === "/editor/mini-preview";
    if (mini || url.pathname === "/editor/preview") {
      const version = parseVersion(url.searchParams.get("version"));
      const state = await readPage(db, id);
      const hasDraft = state.draftVersion > state.publishedVersion;
      if (!mini && (version !== state.draftVersion || !hasDraft)) return conflict(id, photos, section);
      const target = new URL(page.path, url.origin);
      const asset = await env.ASSETS.fetch(new Request(target));
      if (!asset.ok || !asset.headers.get("Content-Type")?.includes("text/html")) {
        return message("Preview unavailable", "The page could not be loaded. Open the editor to try again.", 503, dashboardPath(id, photos, section));
      }
      const published = await readPublished(db, id);
      const current = hasDraft ? state.draft : state.published;
      return renderPage(asset, id, {...published, [id]: current}, {version, photos, section, mini});
    }
  }

  const isSave = url.pathname === "/editor/save";
  if (request.method === "POST" && (isSave || url.pathname === "/editor/publish")) {
    const form = await readForm(request, url);
    const id = form?.get("page");
    const version = parseVersion(form?.get("version"));
    if (!Object.hasOwn(pages, id) || version === null) return message("Request unavailable", "Open the editor to try again.", 400);
    const section = editorSection(id, form.get("section"));
    if (isSave) {
      const draft = formDataToDraft(form, pages[id]);
      if (!draft) return message("Text could not be saved", "Each field needs a value within its length limit.", 422, dashboardPath(id, false, section));
      const state = await readPage(db, id);
      if (state.draftVersion !== version) return conflict(id, false, section);
      if (state.draft.$photos) draft.$photos = state.draft.$photos;
      if (!await saveDraft(db, id, version, draft)) return conflict(id, false, section);
      return editorNotice(id, false, section, "saved", form.get("panel"));
    }
    const photos = form.get("tab") === "photos";
    if (!await publishDraft(db, id, version)) return conflict(id, photos, section);
    return editorNotice(id, photos, section, "published");
  }

  return message("Page unavailable", "Choose a page from the editor.", 404);
}

function publicPage(pathname) {
  const path = pathname.replace(/\/index\.html$/, "/");
  return pagesByPath.get(path) ?? pagesByPath.get(path + "/");
}

export async function onRequest(context) {
  const {request, env} = context;
  const url = new URL(request.url);
  if (url.pathname === "/editor" || url.pathname.startsWith(editorRoot)) {
    try {
      return await handleEdit(context, url);
    } catch (error) {
      console.error("Biotin Feeds editor request failed", error?.name);
      return message("Editor temporarily unavailable", "Try again in a moment.", 503);
    }
  }

  const image = url.pathname.match(photoRoute);
  if (image) {
    try {
      return await servePhoto(context, image, false);
    } catch (error) {
      console.error("Biotin Feeds could not serve a photo", error?.name);
      return new Response(null, {status: 503, headers: {"Cache-Control": "no-store"}});
    }
  }

  const id = publicPage(url.pathname);
  if (!id || !env.CONTENT_DB || !["GET", "HEAD"].includes(request.method)) return context.next();
  const assetHeaders = new Headers(request.headers);
  assetHeaders.delete("If-None-Match");
  assetHeaders.delete("If-Modified-Since");
  const asset = await context.next(new Request(request, {headers: assetHeaders}));
  if (!asset.ok || !asset.headers.get("Content-Type")?.includes("text/html")) return asset;
  try {
    const published = await readPublished(env.CONTENT_DB, id);
    if (request.method === "HEAD") {
      const headers = new Headers(asset.headers);
      headers.set("Cache-Control", "public, no-cache");
      headers.delete("Content-Length");
      headers.delete("ETag");
      headers.delete("Last-Modified");
      return new Response(null, {status: asset.status, headers});
    }
    return renderPage(asset, id, published);
  } catch (error) {
    console.error("Biotin Feeds published copy could not be loaded", error?.name);
    const headers = new Headers(asset.headers);
    headers.set("Cache-Control", "no-store");
    return new Response(asset.body, {status: asset.status, headers});
  }
}
