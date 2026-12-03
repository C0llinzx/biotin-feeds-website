let cachedKeys;

function decodeBase64Url(value) {
  return Uint8Array.from(atob(value.replaceAll("-", "+").replaceAll("_", "/")), c => c.charCodeAt(0));
}

function decodeJson(value) {
  return JSON.parse(new TextDecoder().decode(decodeBase64Url(value)));
}

function configuration(env) {
  const issuer = (env.ACCESS_TEAM_DOMAIN || "").replace(/\/+$/, "");
  const emails = (env.EDITOR_EMAILS || "").split(",").map(email => email.trim().toLowerCase()).filter(Boolean);
  if (!/^https:\/\/[a-z0-9-]+\.cloudflareaccess\.com$/i.test(issuer)
      || !/^[a-f0-9]{64}$/i.test(env.ACCESS_AUD || "")
      || emails.length < 1 || emails.length > 2 || emails.some(email => !/^[^@\s]+@[^@\s]+$/.test(email))) {
    return null;
  }
  return { issuer, audience: env.ACCESS_AUD, emails };
}

export function editorIsConfigured(env) {
  return Boolean(configuration(env) && env.CONTENT_DB);
}

function accessAssertion(request) {
  const assertion = request.headers.get("Cf-Access-Jwt-Assertion");
  if (assertion) return assertion;
  // Cloudflare Access also signs the browser's application cookie. Verify it
  // with the same issuer, audience, expiry, and signature checks.
  return request.headers.get("Cookie")?.match(/(?:^|;\s*)CF_Authorization=([^;]+)/)?.[1];
}

async function findKey(issuer, keyId) {
  if (cachedKeys?.issuer === issuer && cachedKeys.expires > Date.now()) {
    return cachedKeys.keys.find(key => key.kid === keyId);
  }
  const response = await fetch(issuer + "/cdn-cgi/access/certs", {
    redirect: "error",
    signal: AbortSignal.timeout(5000),
  });
  if (!response.ok) throw new Error("Cloudflare Access signing keys unavailable");
  const { keys } = await response.json();
  if (!Array.isArray(keys)) throw new Error("Invalid Cloudflare Access signing keys");
  cachedKeys = { issuer, keys, expires: Date.now() + 60_000 };
  return keys.find(key => key.kid === keyId);
}

export async function editorEmail(request, env) {
  const config = configuration(env);
  const token = accessAssertion(request);
  if (!config) return null;
  const deny = reason => {
    console.warn("Biotin Feeds Access sign-in rejected:", reason);
    return null;
  };
  if (!token) return deny("missing application assertion");
  if (token.length > 12000 || !/^[\w-]+\.[\w-]+\.[\w-]+$/.test(token)) return deny("invalid assertion format");

  try {
    const [headerPart, payloadPart, signature] = token.split(".");
    const header = decodeJson(headerPart);
    const claims = decodeJson(payloadPart);
    const now = Math.floor(Date.now() / 1000);
    const email = typeof claims.email === "string" ? claims.email.toLowerCase() : "";
    if (header.alg !== "RS256" || typeof header.kid !== "string") return deny("invalid signing algorithm or key ID");
    if (claims.iss !== config.issuer) return deny("issuer mismatch");
    if (!Array.isArray(claims.aud) || !claims.aud.includes(config.audience)) return deny("audience mismatch");
    if (!Number.isFinite(claims.exp) || claims.exp <= now ||
        (claims.nbf !== undefined && (!Number.isFinite(claims.nbf) || claims.nbf > now))) {
      return deny("assertion outside validity period");
    }
    if (!config.emails.includes(email)) return deny(email ? "email not on allowlist" : "no email in assertion");
    const jwk = await findKey(config.issuer, header.kid);
    if (!jwk || jwk.kty !== "RSA") return deny("signing key unavailable");
    const key = await crypto.subtle.importKey("jwk", jwk, { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" }, false, ["verify"]);
    const valid = await crypto.subtle.verify("RSASSA-PKCS1-v1_5", key, decodeBase64Url(signature),
      new TextEncoder().encode(headerPart + "." + payloadPart));
    return valid ? email : deny("signature verification failed");
  } catch (error) {
    console.warn("Biotin Feeds could not verify the Access signature", error?.name);
    return null;
  }
}
