import { escapeHtml, privateHeaders } from "./editor-http.js";
import { annotatePhotos, productPhoto } from "./editor-photo-render.js";
import { previewToolbar } from "./editor-view.js";
import { pages } from "./editor-pages.js";

function jsonForHtml(value) {
  return JSON.stringify(value).replaceAll("<", "\\u003c");
}

function defaultValue(page, id) {
  return page.fields.find(field => field.id === id)?.value;
}

function textHandler(value) {
  return { element(element) { element.setInnerContent(value); } };
}

function attrHandler(key, value) {
  return { element(element) { element.setAttribute(key, value); } };
}

function productOverrides(overrides) {
  return Object.fromEntries(Object.entries(overrides).filter(([key]) => key !== "home" && Object.hasOwn(pages, key))
    .map(([key, values]) => [key, {
      image: productPhoto(values, key, false),
      ...(values.name === undefined ? {} : {name: values.name}),
      ...(values.description === undefined ? {} : {benefit: values.description}),
      ...(values["benefit-1"] === undefined && values["benefit-2"] === undefined ? {} : {
        points: [1, 2].map(number => values["benefit-" + number] ?? defaultValue(pages[key], "benefit-" + number)),
      }),
    }]));
}

function annotateProduct(rewriter, id, overrides) {
  if (overrides.name === undefined && overrides.description === undefined) return rewriter;
  const name = overrides.name ?? defaultValue(pages[id], "name");
  const description = overrides.description ?? defaultValue(pages[id], "description");
  const title = name + " | Biotin Feeds";
  const photo = "Biotin Feeds " + name + " bag";
  const whatsApp = "https://wa.me/2347031944660?text=" + encodeURIComponent(
    "Hello Biotin Feeds, I would like to enquire about " + name + ". Please share the current price and availability."
  );
  return rewriter
    .on("head title", textHandler(title))
    .on('meta[name="description"]', attrHandler("content", description + " Learn about " + name +
      " and contact Biotin Feeds for current pricing and availability."))
    .on('meta[property="og:title"]', attrHandler("content", title))
    .on('meta[name="twitter:title"]', attrHandler("content", title))
    .on('meta[property="og:description"]', attrHandler("content", description))
    .on('meta[name="twitter:description"]', attrHandler("content", description))
    .on('meta[property="og:image:alt"]', attrHandler("content", photo))
    .on(".product-hero figure img", attrHandler("alt", photo))
    .on(".product-hero .cta", attrHandler("href", whatsApp))
    .on('script[type="application/ld+json"]', {
      text(chunk) {
        this.buffer = (this.buffer || "") + chunk.text;
        chunk.remove();
        if (chunk.lastInTextNode) {
          try {
            chunk.before(jsonForHtml({...JSON.parse(this.buffer), name, description}), {html: true});
          } catch {
            chunk.before(this.buffer, {html: true});
          }
          this.buffer = "";
        }
      },
    });
}

export function renderPage(response, id, overrides, preview) {
  const values = overrides[id] ?? {};
  const rewriter = new HTMLRewriter();
  const images = annotatePhotos(rewriter, id, values, Boolean(preview));
  for (const field of pages[id].fields) {
    if (Object.hasOwn(values, field.id)) {
      rewriter.on('[data-content-field="' + field.id + '"]', textHandler(values[field.id]));
    }
  }
  if (id === "home") {
    const products = productOverrides(overrides);
    if (Object.keys(values).length || Object.keys(products).length) {
      rewriter.on("head", {
        element(element) {
          element.append('<script type="application/json" id="biotin-published-content">' +
            jsonForHtml({home: Object.fromEntries(Object.entries(values).filter(([key]) => key.startsWith("finder-"))),
              products, ...images}) + "</script>", {html: true});
        },
      });
    }
    const first = products["layer-mash"];
    if (first?.name !== undefined) rewriter.on("#productName", textHandler(first.name));
    if (first?.benefit !== undefined) rewriter.on("#productBenefit", textHandler(first.benefit));
    if (first?.image !== undefined) rewriter.on("#bagImage", attrHandler("src", first.image));
  } else {
    annotateProduct(rewriter, id, values);
  }

  const headers = new Headers(response.headers);
  headers.delete("Content-Length");
  headers.delete("ETag");
  headers.delete("Last-Modified");
  headers.set("Cache-Control", "public, no-cache");
  if (preview) {
    privateHeaders(headers);
    rewriter.on("head", {
      element(element) {
        element.prepend('<base href="' + escapeHtml(pages[id].path) + '">', {html: true});
        element.append('<script src="/assets/biotin-preview.js?v=mini-v1" defer></script>', {html: true});
      },
    });
    if (preview.mini) {
      headers.set("X-Frame-Options", "SAMEORIGIN");
      headers.append("Content-Security-Policy", "frame-ancestors 'self'");
      rewriter.on("head", {
        element(element) { element.append('<meta name="biotin-mini-preview" content="ready">', {html: true}); },
      });
      if (id === "home") {
        rewriter.on(".why.section", attrHandler("id", "why")).on("body > footer", attrHandler("id", "footer"));
      }
    } else {
      rewriter.on("head", {
        element(element) { element.append('<link rel="stylesheet" href="/assets/biotin-editor.css?v=workspace-v4">', {html: true}); },
      });
      rewriter.on("body", {
        element(element) { element.prepend(previewToolbar(id, pages[id], preview.version, preview.photos, preview.section), {html: true}); },
      });
    }
  }
  return rewriter.transform(new Response(response.body, {status: response.status, headers}));
}
