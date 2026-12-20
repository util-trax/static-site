(function () {
  const CAPI_ENDPOINT = "/api/meta-capi";
  const STANDARD_EVENTS = new Set([
    "PageView",
    "ViewContent",
    "Lead",
    "CompleteRegistration",
    "InitiateCheckout",
    "AddToCart",
    "Purchase",
    "Contact",
    "Subscribe"
  ]);
  const COOKIE_MAX_AGE_SECONDS = 90 * 24 * 60 * 60;
  const FBCLID_RE = /^[A-Za-z0-9._-]{8,512}$/;

  function readCookie(name) {
    const prefix = name + "=";
    const parts = document.cookie ? document.cookie.split(";") : [];
    for (let i = 0; i < parts.length; i += 1) {
      const entry = parts[i].trim();
      if (entry.startsWith(prefix)) {
        try {
          return decodeURIComponent(entry.slice(prefix.length));
        } catch {
          return entry.slice(prefix.length);
        }
      }
    }
    return "";
  }

  function writeCookie(name, value) {
    const secureFlag = window.location.protocol === "https:" ? "; Secure" : "";
    document.cookie =
      name +
      "=" +
      encodeURIComponent(value) +
      "; Max-Age=" +
      COOKIE_MAX_AGE_SECONDS +
      "; Path=/; SameSite=Lax" +
      secureFlag;
  }

  function generateRandomDigits(length) {
    const digits = [];
    if (window.crypto && typeof window.crypto.getRandomValues === "function") {
      const bytes = new Uint8Array(length);
      window.crypto.getRandomValues(bytes);
      for (let i = 0; i < length; i += 1) {
        digits.push(bytes[i] % 10);
      }
    } else {
      for (let i = 0; i < length; i += 1) {
        digits.push(Math.floor(Math.random() * 10));
      }
    }
    if (digits[0] === 0) {
      digits[0] =
        window.crypto && typeof window.crypto.getRandomValues === "function"
          ? 1 + (window.crypto.getRandomValues(new Uint8Array(1))[0] % 9)
          : 1 + Math.floor(Math.random() * 9);
    }
    return digits.join("");
  }

  function ensureMetaCookies() {
    const nowMs = Date.now();
    let fbp = readCookie("_fbp");
    if (!fbp) {
      fbp = "fb.1." + nowMs + "." + generateRandomDigits(10);
      writeCookie("_fbp", fbp);
    }

    let fbc = readCookie("_fbc");
    const params = new URLSearchParams(window.location.search);
    const fbclid = String(params.get("fbclid") || "").trim();
    if (fbclid && FBCLID_RE.test(fbclid)) {
      const currentFbclid = fbc ? fbc.split(".").slice(3).join(".") : "";
      if (!fbc || currentFbclid !== fbclid) {
        fbc = "fb.1." + nowMs + "." + fbclid;
        writeCookie("_fbc", fbc);
      }
    }

    return { fbp, fbc };
  }

  function generateEventId(eventName) {
    const prefix = String(eventName || "ev")
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "")
      .slice(0, 16) || "ev";
    if (window.crypto && typeof window.crypto.randomUUID === "function") {
      return prefix + "_" + window.crypto.randomUUID();
    }
    return prefix + "_" + Date.now() + "_" + generateRandomDigits(12);
  }

  function sendToCapi(payload, preferBeacon) {
    let body;
    try {
      body = JSON.stringify(payload);
    } catch {
      return;
    }

    if (
      preferBeacon &&
      typeof navigator !== "undefined" &&
      typeof navigator.sendBeacon === "function"
    ) {
      try {
        const queued = navigator.sendBeacon(
          CAPI_ENDPOINT,
          new Blob([body], { type: "application/json" })
        );
        if (queued) {
          return;
        }
      } catch {
        // Fall through to fetch keepalive.
      }
    }

    if (typeof window.fetch === "function") {
      window
        .fetch(CAPI_ENDPOINT, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body,
          keepalive: true,
          credentials: "same-origin"
        })
        .catch(function () {
          // Never break page UX if CAPI endpoint is unreachable (e.g. local file preview).
        });
    }
  }

  function normalizePixelIds(pixelIds) {
    const list = Array.isArray(pixelIds) ? pixelIds : [pixelIds];
    return [...new Set(list.map((id) => String(id || "").trim()).filter((id) => /^\d{6,20}$/.test(id)))];
  }

  function track(eventName, customData, options) {
    const opts = options || {};
    const pixelIds = normalizePixelIds(opts.pixelIds);
    const eventId = opts.eventId || generateEventId(eventName);
    const method =
      opts.isCustom === true || (opts.isCustom !== false && !STANDARD_EVENTS.has(eventName))
        ? "trackCustom"
        : "track";
    const { fbp, fbc } = ensureMetaCookies();

    if (typeof window.fbq === "function") {
      if (customData && typeof customData === "object") {
        window.fbq(method, eventName, customData, { eventID: eventId });
      } else {
        window.fbq(method, eventName, {}, { eventID: eventId });
      }
    }

    if (!pixelIds.length || window.location.protocol === "file:") {
      return eventId;
    }

    const userData = {};
    if (fbp) userData.fbp = fbp;
    if (fbc) userData.fbc = fbc;
    if (opts.email && typeof opts.email === "string") {
      userData.email = opts.email.trim();
    }

    sendToCapi(
      {
        pixelIds,
        event_name: eventName,
        event_id: eventId,
        event_time: Math.floor(Date.now() / 1000),
        event_source_url: window.location.href,
        custom_data: customData && typeof customData === "object" ? customData : undefined,
        user_data: userData
      },
      Boolean(opts.useBeacon)
    );

    return eventId;
  }

  // Ensure _fbp/_fbc are present before fbevents.js loads so both browser and
  // server events share the exact same identifiers even on a brand-new visit.
  ensureMetaCookies();

  window.UTIL_META = {
    track,
    generateEventId,
    ensureMetaCookies
  };
})();
