import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import { pages } from "../lib/editor-pages.js";
import { onRequest } from "../functions/_middleware.js";

const database = new DatabaseSync(":memory:");
database.exec(readFileSync("migrations/0001_editable_pages.sql", "utf8"));
const CONTENT_DB = {
  prepare(sql) {
    const statement = database.prepare(sql);
    const bound = parameters => ({
      first: async () => statement.get(...parameters) ?? null,
      all: async () => ({results: statement.all(...parameters)}),
      run: async () => ({meta: statement.run(...parameters)}),
    });
    return {bind: (...values) => bound(values), ...bound([])};
  },
};

const {publicKey, privateKey} = await crypto.subtle.generateKey({
  name: "RSASSA-PKCS1-v1_5", hash: "SHA-256", modulusLength: 2048,
  publicExponent: new Uint8Array([1, 0, 1]),
}, true, ["sign", "verify"]);
const jwk = await crypto.subtle.exportKey("jwk", publicKey);
jwk.kid = "test-signing-key";
const domain = "https://biotin-test.cloudflareaccess.com";
const audience = "a".repeat(64);
globalThis.fetch = async (url, options) => {
  assert.equal(url, domain + "/cdn-cgi/access/certs");
  assert.equal(options.redirect, "manual");
  return Response.json({keys: [jwk]});
};
const base = "https://biotinfeeds.com";

function asset(request) {
  const path = new URL(request.url).pathname;
  const file = "dist" + path + "index.html";
  return new Response(readFileSync(file, "utf8"), {headers: {"Content-Type": "text/html", ETag: "old"}});
}

const env = {CONTENT_DB, ACCESS_TEAM_DOMAIN: domain, ACCESS_AUD: audience,
  EDITOR_EMAILS: "first@example.com,second@example.com",
  ASSETS: {fetch: asset},
};
const objects = new Map();
env.PHOTO_BUCKET = {
  put: async (key, body, {httpMetadata}) => {
    objects.set(key, {body, httpMetadata, size: body.byteLength});
  },
  get: async key => objects.get(key) ?? null,
  head: async key => objects.get(key) ?? null,
  delete: async key => { objects.delete(key); },
};

async function sign(email, claims = {}) {
  const encode = value => Buffer.from(JSON.stringify(value)).toString("base64url");
  const input = encode({alg: "RS256", kid: jwk.kid}) + "." + encode({
    iss: domain, aud: [audience], exp: Date.now() / 1000 + 60, email, ...claims,
  });
  const signature = await crypto.subtle.sign("RSASSA-PKCS1-v1_5", privateKey, new TextEncoder().encode(input));
  return input + "." + Buffer.from(signature).toString("base64url");
}
const token = await sign("first@example.com");

let rewriterSelectors;
globalThis.HTMLRewriter = class {
  constructor() { this.selectors = new Map(); }
  on(selector, handlers) {
    if (!this.selectors.has(selector)) this.selectors.set(selector, []);
    this.selectors.get(selector).push(handlers);
    return this;
  }
  transform(response) {
    rewriterSelectors = this.selectors;
    return response;
  }
};

function effect(selector, method) {
  const values = [];
  const element = Object.fromEntries(["append", "prepend", "remove", "setAttribute", "setInnerContent"]
    .map(name => [name, (...parameters) => {
      if (name === method) values.push(...parameters);
    }]));
  for (const handlers of rewriterSelectors.get(selector) ?? []) {
    handlers.element(element);
  }
  return values;
}

async function request(path, options = {}) {
  const form = options.photoForm ?? (options.body ? new URLSearchParams(options.body) : undefined);
  const req = new Request(base + path, {
    method: options.method ?? (form ? "POST" : "GET"),
    headers: {
      ...options.headers,
      ...(options.token ? {"Cf-Access-Jwt-Assertion": options.token} : {}),
      ...(options.cookie ? {Cookie: "other=1; CF_Authorization=" + options.cookie + "; last=2"} : {}),
      ...(form ? {Origin: options.origin ?? base} : {}),
    },
    body: form,
  });
  return onRequest({request: req, env, next: candidate => asset(candidate ?? req)});
}

assert.equal((await request("/editor/")).status, 403);
assert.equal((await request("/editor/mini-preview?page=home")).status, 403);
assert.equal((await request("/editor/", {token: await sign("outsider@example.com")})).status, 403);
assert.equal((await request("/editor/", {token: await sign("first@example.com", {aud: ["wrong"]})})).status, 403);
assert.equal((await request("/editor/", {token: await sign("first@example.com", {exp: 123})})).status, 403);
const badToken = token.slice(0, token.lastIndexOf(".") + 1) + "invalid_signature";
assert.equal((await request("/editor/", {token: badToken})).status, 403);
assert.equal((await request("/editor/", {cookie: token})).status, 200);
assert.equal((await request("/editor/", {cookie: badToken})).status, 403);
assert.equal((await request("/editor/", {token: badToken, cookie: token})).status, 403);
assert.equal((await request("/editor/", {token: await sign("second@example.com")})).status, 200);
const dashboard = await request("/editor/?page=layer-mash", {token});
assert.equal(dashboard.status, 200);
assert.match(dashboard.headers.get("Cache-Control"), /no-store/);
assert.equal(dashboard.headers.get("Referrer-Policy"), "same-origin");
const dashboardMarkup = await dashboard.text();
assert.match(dashboardMarkup, /Save draft/);
assert.match(dashboardMarkup, /aria-haspopup="dialog" hidden>Play tutorial/);
assert.equal((dashboardMarkup.match(/data-tutorial-step=/g) ?? []).length, 4);
assert.match(dashboardMarkup, /<script src="\/assets\/biotin-tutorial\.js" defer>/);
assert.match(dashboardMarkup, /<iframe title="Layer Mash mini preview"[^>]*src="\/editor\/mini-preview\?page=layer-mash"/);

const publishedMini = await request("/editor/mini-preview?page=layer-mash", {token});
assert.equal(publishedMini.status, 200);
assert.equal(publishedMini.headers.get("X-Frame-Options"), "SAMEORIGIN");
assert.match(publishedMini.headers.get("Content-Security-Policy"), /frame-ancestors 'self'/);
assert.match(publishedMini.headers.get("Cache-Control"), /private, no-store/);
assert.deepEqual(effect("body", "prepend"), []);

const page = "layer-mash";
const body = Object.fromEntries(pages[page].fields.map(field => [field.id, field.value]));
Object.assign(body, {page, version: "0", name: 'First <trial> "headline"'});
assert.equal((await request("/editor/save", {token, body, origin: "https://example.com"})).status, 400);
assert.equal((await request("/editor/save", {token, body, origin: "null"})).status, 400);
assert.equal((await request("/editor/save", {token, body})).status, 303);
assert.equal((await request("/editor/save", {token, body})).status, 409);
await request("/products/layer-mash/");
assert.deepEqual(effect('[data-content-field="name"]', "setInnerContent"), []);

const draft = await request("/editor/preview?page=layer-mash&version=1", {token});
assert.equal(draft.status, 200);
assert.match(draft.headers.get("Cache-Control"), /no-store/);
assert.equal(draft.headers.get("Referrer-Policy"), "same-origin");
assert.deepEqual(effect('[data-content-field="name"]', "setInnerContent"), [body.name]);
const toolbar = effect("body", "prepend")[0];
assert.match(toolbar, /Publish this page/);
assert.match(toolbar, /value="1"/);
assert.equal((await request("/editor/preview?page=layer-mash&version=1")).status, 403);

body.version = "1";
body.name = "Latest headline </script>";
body.description = "Fresh description";
assert.equal((await request("/editor/save", {token, body})).status, 303);
assert.equal((await request("/editor/preview?page=layer-mash&version=1", {token})).status, 409);
assert.equal((await request("/editor/publish", {token, body: {page, version: "1"}})).status, 409);
assert.equal((await request("/editor/preview?page=layer-mash&version=2", {token})).status, 200);
assert.equal((await request("/editor/publish", {token, body: {page, version: "2"}})).status, 303);

const product = await request("/products/layer-mash/");
assert.equal(product.status, 200);
assert.equal(product.headers.get("ETag"), null);
assert.deepEqual(effect('[data-content-field="name"]', "setInnerContent"), [body.name]);
assert.deepEqual(effect('[data-content-field="description"]', "setInnerContent"), [body.description]);
const homepage = await request("/");
assert.equal(homepage.status, 200);
const published = effect("head", "append")[0];
assert.equal((published.match(/<\/script>/g) || []).length, 1);
assert.match(published, /Latest headline \\u003c\/script>/);
assert.match(published, /Fresh description/);

const testPng = new File(
  [Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+rU9sAAAAASUVORK5CYII=", "base64")],
  "test.png",
  {type: "image/png"},
);
function photoForm(page, version, action, entry, file, caption = "Review photo") {
  const form = new FormData();
  for (const [key, value] of Object.entries({page, version, action, entry, caption, alt: "A review image", description: "Gallery description"})) {
    form.set(key, value);
  }
  if (file) form.set("photo", file);
  return form;
}

const photoTab = await request("/editor/?page=home&tab=photos", {token});
assert.equal(photoTab.status, 200);
assert.match(await photoTab.text(), /Add a gallery photo/);
const invalidFile = new File(["<svg><script>x</script></svg>"], "fake.png", {type:"image/png"});
assert.equal((await request("/editor/images", {token, photoForm: photoForm("home", 0, "add", "", invalidFile)})).status, 422);
assert.equal(objects.size, 0);
const addition = photoForm("home", 0, "add", "", testPng, "Review <caption>");
assert.equal((await request("/editor/images", {token, photoForm: addition, origin:"https://other.example.com"})).status, 400);
assert.equal((await request("/editor/images", {token, photoForm: addition})).status, 303);
assert.equal((await request("/editor/images", {token, photoForm: addition})).status, 409);
const galleryKey = [...objects.keys()][0];
assert.equal((await request("/media/" + galleryKey)).status, 404);
assert.equal((await request("/editor/media/" + galleryKey)).status, 403);
const privatePhoto = await request("/editor/media/" + galleryKey, {token});
assert.equal(privatePhoto.status, 200);
assert.equal(privatePhoto.headers.get("Content-Type"), "image/png");
assert.match(privatePhoto.headers.get("Cache-Control"), /no-store/);

assert.equal((await request("/editor/preview?page=home&version=1&tab=photos", {token})).status, 200);
const draftGallery = effect(".gallery-grid", "setInnerContent")[0];
assert.match(draftGallery, /Review &lt;caption&gt;/);
assert.ok(draftGallery.includes("/editor/media/" + galleryKey));
assert.equal((await request("/editor/publish", {token, body:{page:"home", version:"1", tab:"photos"}})).status, 303);
const livePhoto = await request("/media/" + galleryKey);
assert.equal(livePhoto.status, 200);
assert.equal((await request("/media/" + galleryKey, {headers:{"If-None-Match":livePhoto.headers.get("ETag")}})).status, 304);
assert.equal((await request("/media/" + galleryKey, {method:"HEAD"})).status, 200);
const galleryId = galleryKey.split("/")[1];
assert.equal((await request("/editor/images", {token, photoForm: photoForm("home", 1, "replace-gallery", galleryId, testPng)})).status, 303);
const replacementKey = [...objects.keys()].at(-1);
assert.equal((await request("/media/" + galleryKey)).status, 200);
assert.equal((await request("/media/" + replacementKey)).status, 404);
assert.equal((await request("/editor/publish", {token, body:{page:"home", version:"2"}})).status, 303);
assert.equal((await request("/media/" + galleryKey)).status, 404);
assert.equal((await request("/media/" + replacementKey)).status, 200);
assert.equal((await request("/editor/images", {token, photoForm:photoForm("home", 2, "remove", galleryId)})).status, 303);
assert.equal((await request("/editor/publish", {token, body:{page:"home",version:"3"}})).status, 303);
assert.equal((await request("/media/" + replacementKey)).status, 404);
assert.ok(objects.has(replacementKey));

const eventTextView = await (await request("/editor/?page=home&section=event", {token})).text();
assert.match(eventTextView, /<h1>Kano Event<\/h1>/);
assert.match(eventTextView, /<input type="hidden" name="top-2" value=/);
assert.match(eventTextView, /<legend>Kano 2026 event<\/legend>/);
assert.doesNotMatch(eventTextView, /<legend>Welcome<\/legend>/);
assert.match(eventTextView, /src="\/editor\/mini-preview\?page=home#events"/);
assert.match(eventTextView, /data-preview-anchor="events"/);
const eventEditor = await request("/editor/?page=home&tab=photos&section=event", {token});
const eventPhotoView = await eventEditor.text();
assert.match(eventPhotoView, /Event photos[\s\S]*Feed display/);
assert.doesNotMatch(eventPhotoView, /<h2>Gallery photos<\/h2>/);
const eventPhoto = photoForm("home", 3, "replace", "event-feed-display", testPng);
eventPhoto.set("section", "event");
eventPhoto.set("panel", "section-event-photos");
const eventPhotoSave = await request("/editor/images", {token,photoForm:eventPhoto});
assert.equal(eventPhotoSave.status, 303);
assert.equal(eventPhotoSave.headers.get("Location"), "/editor/?page=home&tab=photos&section=event&notice=saved#section-event-photos");
const eventKey = [...objects.keys()].at(-1);
const eventText = Object.fromEntries(pages.home.fields.map(field => [field.id, field.value]));
Object.assign(eventText, {page:"home", version:"4", section:"event", panel:"section-kano-2026-event", "event-statistic":"Two days in Kano"});
const eventTextSave = await request("/editor/save", {token,body:eventText});
assert.equal(eventTextSave.status, 303);
assert.equal(eventTextSave.headers.get("Location"), "/editor/?page=home&section=event&notice=saved#section-kano-2026-event");
const savedMini = await request("/editor/mini-preview?page=home", {token});
assert.equal(savedMini.status, 200);
assert.equal(savedMini.headers.get("X-Frame-Options"), "SAMEORIGIN");
assert.ok(effect("#events img.event-feed-display-photo", "setAttribute").includes("/editor/media/" + eventKey));
assert.deepEqual(effect('[data-content-field="event-statistic"]', "setInnerContent"), [eventText["event-statistic"]]);
assert.deepEqual(effect("body", "prepend"), []);

const fullEventPreview = await request("/editor/preview?page=home&version=5&section=event", {token});
assert.equal(fullEventPreview.status, 200);
assert.equal(fullEventPreview.headers.get("X-Frame-Options"), "DENY");
assert.match(effect("body", "prepend")[0], /page=home&amp;section=event/);
assert.ok(effect("#events img.event-feed-display-photo", "setAttribute").includes("/editor/media/" + eventKey));
assert.deepEqual(effect('[data-content-field="event-statistic"]', "setInnerContent"), [eventText["event-statistic"]]);
assert.equal((await request("/media/" + eventKey)).status, 404);
const eventPublish = await request("/editor/publish", {token,body:{page:"home",version:"5",section:"event"}});
assert.equal(eventPublish.status, 303);
assert.equal(eventPublish.headers.get("Location"), "/editor/?page=home&section=event&notice=published");
assert.equal((await request("/media/" + eventKey)).status, 200);
await request("/");
assert.ok(effect("#events img.event-feed-display-photo", "setAttribute").includes("/media/" + eventKey));
assert.deepEqual(effect('[data-content-field="event-statistic"]', "setInnerContent"), [eventText["event-statistic"]]);

assert.equal((await request("/editor/images", {token, photoForm:photoForm(page, 2, "replace", "product", testPng)})).status, 303);
const productKey = [...objects.keys()].at(-1);
body.version = "3";
assert.equal((await request("/editor/save", {token, body})).status, 303);
assert.equal((await request("/editor/preview?page=layer-mash&version=4&tab=photos", {token})).status, 200);
assert.ok(effect(".product-hero figure img", "setAttribute").includes("/editor/media/" + productKey));
assert.equal((await request("/editor/publish", {token, body:{page,version:"4"}})).status, 303);
await request("/");
assert.ok(effect("head", "append")[0].includes("/media/" + productKey));
assert.equal((await request("/media/" + productKey)).status, 200);

for (const [id, pageInfo] of Object.entries(pages)) {
  const markup = readFileSync("dist" + pageInfo.path + "index.html", "utf8");
  const ids = new Set(pageInfo.fields.map(field => field.id));
  assert.equal(ids.size, pageInfo.fields.length);
  for (const field of pageInfo.fields) {
    assert.ok(field.value.length <= (field.multiline ? 2000 : 160), field.id);
    if (!["finder-pullets", "finder-broilers", "finder-ruminants"].includes(field.id)) {
      assert.equal(markup.split('data-content-field="' + field.id + '"').length, 2, id + " " + field.id);
    }
  }
}

console.log("Verified authorization, draft and published text, gallery changes, protected image files, and product photo synchronization.");
