import { isAllowedOrigin, jsonResponse } from "../_vault.js";

/**
 * Cloudflare Pages Function: /api/leaderboard
 *
 * GET  /api/leaderboard?venue=all|warehouse|bunker|mutator|friedkreuz
 * POST /api/leaderboard  { name, venueId, score, grade, vibe, mode }
 *
 * Requires an optional KV Namespace binding named `LEADERBOARD_KV` in Cloudflare Pages
 * Settings -> Bindings. If unbound, gracefully returns `{ ok: true, mode: "local_only" }`
 * so the client falls back cleanly to localStorage rankings without errors.
 */

const VALID_VENUES = new Set(["warehouse", "bunker", "mutator", "friedkreuz"]);
const VALID_GRADES = new Set(["S", "A", "B", "C", "D"]);
const MAX_ENTRIES_PER_VENUE = 25;

function sanitizeName(raw) {
  const clean = String(raw || "")
    .toUpperCase()
    .replace(/[^A-Z0-9_\-. ]/g, "")
    .trim()
    .slice(0, 12);
  return clean || "ANON";
}

function kvKey(venueId) {
  return `lb_v1:${venueId}`;
}

async function readVenueList(kv, venueId) {
  try {
    const raw = await kv.get(kvKey(venueId));
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export async function onRequestGet(context) {
  const { request, env = {} } = context;
  const kv = env.LEADERBOARD_KV;
  const url = new URL(request.url);
  const venueParam = (url.searchParams.get("venue") || "all").trim().toLowerCase();

  if (!kv || typeof kv.get !== "function") {
    return jsonResponse({ ok: true, mode: "local_only", entries: [] });
  }

  if (venueParam !== "all" && VALID_VENUES.has(venueParam)) {
    const entries = await readVenueList(kv, venueParam);
    return jsonResponse({ ok: true, mode: "global", entries });
  }

  const allLists = await Promise.all(
    Array.from(VALID_VENUES).map((v) => readVenueList(kv, v))
  );
  const merged = allLists
    .flat()
    .sort((a, b) => (b.score || 0) - (a.score || 0))
    .slice(0, 40);

  return jsonResponse({ ok: true, mode: "global", entries: merged });
}

export async function onRequestPost(context) {
  const { request, env = {} } = context;
  if (!isAllowedOrigin(request, env)) {
    return jsonResponse({ ok: false, error: "forbidden_origin" }, 403);
  }

  let body;
  try {
    body = await request.json();
  } catch {
    return jsonResponse({ ok: false, error: "invalid_json" }, 400);
  }

  const venueId = String(body?.venueId || "warehouse").trim().toLowerCase();
  if (!VALID_VENUES.has(venueId)) {
    return jsonResponse({ ok: false, error: "invalid_venue" }, 400);
  }

  const score = Math.round(Number(body?.score));
  const vibe = Math.max(0, Math.min(100, Math.round(Number(body?.vibe) || 0)));
  if (!Number.isFinite(score) || score <= 0 || score > 2500000) {
    return jsonResponse({ ok: false, error: "invalid_score" }, 400);
  }

  const gradeRaw = String(body?.grade || "C").trim().toUpperCase();
  const grade = VALID_GRADES.has(gradeRaw) ? gradeRaw : "C";
  const name = sanitizeName(body?.name);
  const mode = String(body?.mode || "night").slice(0, 16);

  const entry = {
    id: `${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`,
    name,
    venueId,
    score,
    grade,
    vibe,
    mode,
    ts: Date.now(),
  };

  const kv = env.LEADERBOARD_KV;
  if (!kv || typeof kv.get !== "function" || typeof kv.put !== "function") {
    return jsonResponse({ ok: true, mode: "local_only", entry, entries: [] });
  }

  const current = await readVenueList(kv, venueId);
  current.push(entry);
  current.sort((a, b) => (b.score || 0) - (a.score || 0) || (b.vibe || 0) - (a.vibe || 0));
  const trimmed = current.slice(0, MAX_ENTRIES_PER_VENUE);
  await kv.put(kvKey(venueId), JSON.stringify(trimmed));

  const rank = trimmed.findIndex((e) => e.id === entry.id) + 1;
  return jsonResponse({ ok: true, mode: "global", entry, rank: rank > 0 ? rank : null, entries: trimmed });
}
