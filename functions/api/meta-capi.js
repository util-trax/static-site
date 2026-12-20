const DEFAULT_GRAPH_API_VERSION = "v27.0";
const MAX_BODY_BYTES = 16 * 1024;
const MAX_PIXELS_PER_REQUEST = 10;
const MAX_CUSTOM_DATA_KEYS = 20;
const MAX_STRING_LENGTH = 512;
const MAX_URL_LENGTH = 2048;
const MAX_EVENT_ID_LENGTH = 128;
const SEVEN_DAYS_SECONDS = 7 * 24 * 60 * 60;
const FUTURE_CLOCK_SKEW_SECONDS = 5 * 60;

// Pixels currently initialized in util_site. Additional pixels can be enabled
// via env vars without editing this file:
// - Per-pixel token: META_CAPI_TOKEN_<PIXEL_ID> (auto-allowlisted)
// - JSON token map:  META_CAPI_TOKENS_JSON='{"<PIXEL_ID>":"<TOKEN>"}' (auto-allowlisted)
// - Shared System User token: META_CAPI_ACCESS_TOKEN + META_ALLOWED_PIXEL_IDS="<id1>,<id2>"
const DEFAULT_ALLOWED_PIXEL_IDS = [
  "2010625689577248", // UTIL (default)
  "2703672606697461", // Geiger Pixel
  "4560231720910745"  // Razorwire Pixel
];

const DEFAULT_ALLOWED_EVENTS = [
  "PageView",
  "ViewContent",
  "Lead",
  "OutboundLinkClick",
  "DemoPlayClick",
  "DemoDownloadClick"
];

const PIXEL_ID_RE = /^\d{6,20}$/;
const SHA256_HEX_RE = /^[a-f0-9]{64}$/i;
const FBP_FBC_RE = /^fb\.\d+\.\d+\.[A-Za-z0-9._-]+$/;
const FBCLID_RE = /^[A-Za-z0-9._-]{8,512}$/;
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const JSON_HEADERS = {
  "Content-Type": "application/json; charset=utf-8",
  "Cache-Control": "no-store"
};

function jsonResponse(body, status = 200, extraHeaders = {}) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...JSON_HEADERS, ...extraHeaders }
  });
}

function parseCsvList(value) {
  if (!value || typeof value !== "string") {
    return [];
  }

  return value
    .split(",")
    .map((item) => item.trim())
    .filter(Boolean);
}

function parseTokensJson(raw) {
  if (!raw || typeof raw !== "string") {
    return {};
  }

  try {
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
      return {};
    }

    const tokens = {};
    for (const [pixelId, token] of Object.entries(parsed)) {
      if (PIXEL_ID_RE.test(pixelId) && typeof token === "string" && token.trim()) {
        tokens[pixelId] = token.trim();
      }
    }
    return tokens;
  } catch {
    return {};
  }
}

function buildTokenAndAllowlist(env = {}) {
  const tokenMap = parseTokensJson(env.META_CAPI_TOKENS_JSON);
  const sharedToken =
    typeof env.META_CAPI_ACCESS_TOKEN === "string" && env.META_CAPI_ACCESS_TOKEN.trim()
      ? env.META_CAPI_ACCESS_TOKEN.trim()
      : "";

  const allowedPixels = new Set(DEFAULT_ALLOWED_PIXEL_IDS);
  for (const id of parseCsvList(env.META_ALLOWED_PIXEL_IDS)) {
    if (PIXEL_ID_RE.test(id)) {
      allowedPixels.add(id);
    }
  }

  for (const id of Object.keys(tokenMap)) {
    allowedPixels.add(id);
  }

  for (const [key, value] of Object.entries(env)) {
    if (
      key.startsWith("META_CAPI_TOKEN_") &&
      typeof value === "string" &&
      value.trim()
    ) {
      const pixelId = key.slice("META_CAPI_TOKEN_".length);
      if (PIXEL_ID_RE.test(pixelId)) {
        tokenMap[pixelId] = value.trim();
        allowedPixels.add(pixelId);
      }
    }
  }

  const allowedEvents = new Set(DEFAULT_ALLOWED_EVENTS);
  for (const eventName of parseCsvList(env.META_ALLOWED_EVENTS)) {
    if (/^[A-Za-z][A-Za-z0-9_]{0,63}$/.test(eventName)) {
      allowedEvents.add(eventName);
    }
  }

  return { tokenMap, sharedToken, allowedPixels, allowedEvents };
}

function isAllowedOrigin(request, env = {}) {
  const reqUrl = new URL(request.url);
  const extraHosts = new Set(
    parseCsvList(env.META_ALLOWED_ORIGINS).map((entry) => {
      try {
        return new URL(entry).host.toLowerCase();
      } catch {
        return entry.toLowerCase();
      }
    })
  );

  const checkUrl = (headerValue) => {
    try {
      const host = new URL(headerValue).host.toLowerCase();
      return host === reqUrl.host.toLowerCase() || extraHosts.has(host);
    } catch {
      return false;
    }
  };

  const origin = request.headers.get("Origin");
  if (origin) {
    return checkUrl(origin);
  }

  const referer = request.headers.get("Referer");
  if (referer) {
    return checkUrl(referer);
  }

  // Reject headerless cross-site probes unless explicitly allowed by callers
  // (e.g. non-browser health tests can set Origin matching the deployment host).
  return false;
}

function parseCookies(cookieHeader) {
  const cookies = {};
  if (!cookieHeader || typeof cookieHeader !== "string") {
    return cookies;
  }

  for (const part of cookieHeader.split(";")) {
    const idx = part.indexOf("=");
    if (idx === -1) continue;
    const key = part.slice(0, idx).trim();
    const val = part.slice(idx + 1).trim();
    if (key) {
      try {
        cookies[key] = decodeURIComponent(val);
      } catch {
        cookies[key] = val;
      }
    }
  }
  return cookies;
}

function sanitizeHttpUrl(value) {
  if (typeof value !== "string") {
    return undefined;
  }

  const trimmed = value.trim();
  if (!trimmed || trimmed.length > MAX_URL_LENGTH) {
    return undefined;
  }

  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === "http:" || parsed.protocol === "https:") {
      return parsed.toString();
    }
  } catch {
    return undefined;
  }
  return undefined;
}

function buildFbcFromUrl(sourceUrl, nowMs) {
  if (!sourceUrl) {
    return undefined;
  }

  try {
    const fbclid = new URL(sourceUrl).searchParams.get("fbclid")?.trim();
    if (fbclid && FBCLID_RE.test(fbclid)) {
      return `fb.1.${nowMs}.${fbclid}`;
    }
  } catch {
    return undefined;
  }
  return undefined;
}

function sanitizeCustomData(raw) {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
    return undefined;
  }

  const clean = {};
  let count = 0;

  for (const [key, value] of Object.entries(raw)) {
    if (count >= MAX_CUSTOM_DATA_KEYS) break;
    if (!/^[a-zA-Z0-9_]{1,64}$/.test(key)) continue;

    if (typeof value === "string") {
      clean[key] = value.slice(0, MAX_STRING_LENGTH);
      count += 1;
    } else if (typeof value === "number" && Number.isFinite(value)) {
      clean[key] = value;
      count += 1;
    } else if (typeof value === "boolean") {
      clean[key] = value;
      count += 1;
    } else if (Array.isArray(value)) {
      const items = value
        .filter((item) => typeof item === "string")
        .map((item) => item.slice(0, MAX_STRING_LENGTH))
        .slice(0, 20);
      if (items.length) {
        clean[key] = items;
        count += 1;
      }
    }
  }

  return Object.keys(clean).length ? clean : undefined;
}

async function sha256Hex(value) {
  const data = new TextEncoder().encode(value);
  const digest = await crypto.subtle.digest("SHA-256", data);
  return Array.from(new Uint8Array(digest))
    .map((byte) => byte.toString(16).padStart(2, "0"))
    .join("");
}

function resolveEventTime(rawTime, nowSeconds) {
  if (
    typeof rawTime === "number" &&
    Number.isFinite(rawTime) &&
    rawTime >= nowSeconds - SEVEN_DAYS_SECONDS &&
    rawTime <= nowSeconds + FUTURE_CLOCK_SKEW_SECONDS
  ) {
    return Math.floor(rawTime);
  }
  return nowSeconds;
}

function getTestEventCode(env, pixelId) {
  const perPixelKey = `META_TEST_EVENT_CODE_${pixelId}`;
  const perPixel = env?.[perPixelKey];
  if (typeof perPixel === "string" && perPixel.trim()) {
    return perPixel.trim();
  }
  if (typeof env?.META_TEST_EVENT_CODE === "string" && env.META_TEST_EVENT_CODE.trim()) {
    return env.META_TEST_EVENT_CODE.trim();
  }
  return undefined;
}

function getGraphApiVersion(env) {
  const raw = env?.META_GRAPH_API_VERSION;
  if (typeof raw === "string" && /^v\d+\.\d+$/.test(raw.trim())) {
    return raw.trim();
  }
  return DEFAULT_GRAPH_API_VERSION;
}

async function sendToMetaPixel({
  pixelId,
  accessToken,
  apiVersion,
  eventPayload,
  testEventCode
}) {
  const endpoint = `https://graph.facebook.com/${apiVersion}/${pixelId}/events`;
  const body = { data: [eventPayload] };
  if (testEventCode) {
    body.test_event_code = testEventCode;
  }

  const response = await fetch(endpoint, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${accessToken}`
    },
    body: JSON.stringify(body)
  });

  let parsed = null;
  try {
    parsed = await response.json();
  } catch {
    parsed = null;
  }

  if (!response.ok) {
    const errorMessage =
      parsed && parsed.error && typeof parsed.error.message === "string"
        ? parsed.error.message.slice(0, 200)
        : "upstream_error";
    const errorCode =
      parsed && parsed.error && typeof parsed.error.code === "number"
        ? parsed.error.code
        : undefined;
    return {
      pixelId,
      ok: false,
      status: response.status,
      error: errorMessage,
      ...(errorCode !== undefined ? { code: errorCode } : {})
    };
  }

  return {
    pixelId,
    ok: true,
    status: response.status,
    eventsReceived:
      parsed && typeof parsed.events_received === "number"
        ? parsed.events_received
        : undefined
  };
}

export async function onRequestPost(context) {
  const { request, env = {} } = context;

  if (!isAllowedOrigin(request, env)) {
    return jsonResponse({ ok: false, error: "forbidden_origin" }, 403);
  }

  const contentLengthHeader = request.headers.get("Content-Length");
  if (contentLengthHeader) {
    const contentLength = Number(contentLengthHeader);
    if (Number.isFinite(contentLength) && contentLength > MAX_BODY_BYTES) {
      return jsonResponse({ ok: false, error: "payload_too_large" }, 413);
    }
  }

  let rawBody;
  try {
    rawBody = await request.text();
  } catch {
    return jsonResponse({ ok: false, error: "invalid_body" }, 400);
  }

  if (!rawBody || new TextEncoder().encode(rawBody).length > MAX_BODY_BYTES) {
    return jsonResponse(
      { ok: false, error: rawBody ? "payload_too_large" : "empty_body" },
      rawBody ? 413 : 400
    );
  }

  let payload;
  try {
    payload = JSON.parse(rawBody);
  } catch {
    return jsonResponse({ ok: false, error: "invalid_json" }, 400);
  }

  if (!payload || typeof payload !== "object" || Array.isArray(payload)) {
    return jsonResponse({ ok: false, error: "invalid_payload" }, 400);
  }

  const { tokenMap, sharedToken, allowedPixels, allowedEvents } =
    buildTokenAndAllowlist(env);

  const eventName =
    typeof payload.event_name === "string" ? payload.event_name.trim() : "";
  if (!eventName || !allowedEvents.has(eventName)) {
    return jsonResponse({ ok: false, error: "event_not_allowed" }, 400);
  }

  const eventId =
    typeof payload.event_id === "string" ? payload.event_id.trim() : "";
  if (!eventId || eventId.length > MAX_EVENT_ID_LENGTH) {
    return jsonResponse({ ok: false, error: "invalid_event_id" }, 400);
  }

  const rawPixelIds = Array.isArray(payload.pixelIds)
    ? payload.pixelIds
    : typeof payload.pixelId === "string"
      ? [payload.pixelId]
      : [];

  const uniquePixelIds = [
    ...new Set(
      rawPixelIds
        .map((id) => String(id || "").trim())
        .filter((id) => PIXEL_ID_RE.test(id))
    )
  ].slice(0, MAX_PIXELS_PER_REQUEST);

  const targetPixelIds = uniquePixelIds.filter((id) => allowedPixels.has(id));
  if (!targetPixelIds.length) {
    return jsonResponse({ ok: false, error: "no_allowed_pixels" }, 400);
  }

  const nowMs = Date.now();
  const nowSeconds = Math.floor(nowMs / 1000);
  const eventSourceUrl = sanitizeHttpUrl(payload.event_source_url);
  const cookies = parseCookies(request.headers.get("Cookie"));
  const clientUserData =
    payload.user_data &&
    typeof payload.user_data === "object" &&
    !Array.isArray(payload.user_data)
      ? payload.user_data
      : {};

  const userData = {};
  const clientIp = request.headers.get("CF-Connecting-IP");
  if (clientIp && clientIp.trim()) {
    userData.client_ip_address = clientIp.trim();
  }

  const userAgent = request.headers.get("User-Agent");
  if (userAgent && userAgent.trim()) {
    userData.client_user_agent = userAgent.trim();
  }

  const fbpCandidate =
    (typeof clientUserData.fbp === "string" && clientUserData.fbp.trim()) ||
    cookies._fbp;
  if (fbpCandidate && fbpCandidate.length <= 256 && FBP_FBC_RE.test(fbpCandidate)) {
    userData.fbp = fbpCandidate;
  }

  const fbcCandidate =
    (typeof clientUserData.fbc === "string" && clientUserData.fbc.trim()) ||
    cookies._fbc ||
    buildFbcFromUrl(eventSourceUrl, nowMs);
  if (fbcCandidate && fbcCandidate.length <= 600 && FBP_FBC_RE.test(fbcCandidate)) {
    userData.fbc = fbcCandidate;
  }

  if (typeof clientUserData.email === "string") {
    const normalizedEmail = clientUserData.email.trim().toLowerCase();
    if (normalizedEmail && normalizedEmail.length <= 254 && EMAIL_RE.test(normalizedEmail)) {
      userData.em = [await sha256Hex(normalizedEmail)];
    }
  } else if (Array.isArray(clientUserData.em)) {
    const hashedEmails = clientUserData.em
      .filter((entry) => typeof entry === "string" && SHA256_HEX_RE.test(entry.trim()))
      .map((entry) => entry.trim().toLowerCase())
      .slice(0, 5);
    if (hashedEmails.length) {
      userData.em = hashedEmails;
    }
  }

  const cfCountry = request.cf && typeof request.cf.country === "string"
    ? request.cf.country.trim().toUpperCase()
    : "";
  if (/^[A-Z]{2}$/.test(cfCountry) && cfCountry !== "XX" && cfCountry !== "T1") {
    userData.country = [await sha256Hex(cfCountry.toLowerCase())];
  }

  const eventPayload = {
    event_name: eventName,
    event_time: resolveEventTime(payload.event_time, nowSeconds),
    event_id: eventId,
    action_source: "website",
    user_data: userData
  };

  if (eventSourceUrl) {
    eventPayload.event_source_url = eventSourceUrl;
  }

  const customData = sanitizeCustomData(payload.custom_data);
  if (customData) {
    eventPayload.custom_data = customData;
  }

  const apiVersion = getGraphApiVersion(env);
  const results = await Promise.all(
    targetPixelIds.map(async (pixelId) => {
      const accessToken = tokenMap[pixelId] || sharedToken;
      if (!accessToken) {
        return {
          pixelId,
          ok: true,
          skipped: true,
          reason: "no_token_configured"
        };
      }

      try {
        return await sendToMetaPixel({
          pixelId,
          accessToken,
          apiVersion,
          eventPayload,
          testEventCode: getTestEventCode(env, pixelId)
        });
      } catch {
        return {
          pixelId,
          ok: false,
          status: 502,
          error: "network_error"
        };
      }
    })
  );

  const anyFailed = results.some((item) => !item.ok);
  return jsonResponse(
    {
      ok: !anyFailed,
      event_name: eventName,
      event_id: eventId,
      results
    },
    anyFailed ? 502 : 200
  );
}

export function onRequest() {
  return jsonResponse(
    { ok: false, error: "method_not_allowed" },
    405,
    { Allow: "POST" }
  );
}
