/**
 * Client Leaderboard store for ÜTIL // CLUB DEFENSE.
 * Always persists top scores locally in localStorage AND syncs with
 * Cloudflare Pages `/api/leaderboard` (KV-backed global rankings) when available.
 */

const LOCAL_KEY = "util_cd_leaderboard_v1";
const TAG_KEY = "util_cd_callsign_v1";
const MAX_LOCAL = 40;

export function sanitizeCallsign(raw) {
  const clean = String(raw || "")
    .toUpperCase()
    .replace(/[^A-Z0-9_\-. ]/g, "")
    .trim()
    .slice(0, 12);
  return clean || "OPERATOR";
}

export function loadSavedCallsign() {
  try {
    return sanitizeCallsign(localStorage.getItem(TAG_KEY) || "OPERATOR");
  } catch {
    return "OPERATOR";
  }
}

export function saveCallsign(name) {
  const clean = sanitizeCallsign(name);
  try {
    localStorage.setItem(TAG_KEY, clean);
  } catch (_) {}
  return clean;
}

export function loadLocalLeaderboard() {
  try {
    const raw = localStorage.getItem(LOCAL_KEY);
    if (!raw) return [];
    const arr = JSON.parse(raw);
    return Array.isArray(arr) ? arr : [];
  } catch {
    return [];
  }
}

function saveLocalLeaderboard(list) {
  try {
    localStorage.setItem(LOCAL_KEY, JSON.stringify(list.slice(0, MAX_LOCAL)));
  } catch (_) {}
}

function addLocalEntry(entry) {
  const list = loadLocalLeaderboard();
  list.push(entry);
  list.sort((a, b) => (b.score || 0) - (a.score || 0) || (b.vibe || 0) - (a.vibe || 0));
  const trimmed = list.slice(0, MAX_LOCAL);
  saveLocalLeaderboard(trimmed);
  return trimmed;
}

export async function fetchLeaderboard(venueFilter = "all") {
  const filter = venueFilter || "all";
  const localAll = loadLocalLeaderboard();
  const localFiltered = filter === "all"
    ? localAll
    : localAll.filter((e) => e.venueId === filter);

  try {
    const res = await fetch(`/api/leaderboard?venue=${encodeURIComponent(filter)}`, {
      method: "GET",
      headers: { Accept: "application/json" },
    });
    if (res.ok) {
      const data = await res.json();
      if (data?.ok && data.mode === "global" && Array.isArray(data.entries)) {
        return { mode: "global", entries: data.entries };
      }
    }
  } catch (_) {
    // Pure static local server -> fall back cleanly to localStorage
  }

  return {
    mode: "local",
    entries: localFiltered
      .slice()
      .sort((a, b) => (b.score || 0) - (a.score || 0) || (b.vibe || 0) - (a.vibe || 0))
      .slice(0, 25),
  };
}

export async function submitLeaderboardScore({ name, venueId, score, grade, vibe, mode = "night" }) {
  const cleanName = saveCallsign(name);
  const roundedScore = Math.max(0, Math.round(Number(score) || 0));
  const roundedVibe = Math.max(0, Math.min(100, Math.round(Number(vibe) || 0)));
  if (roundedScore <= 0) {
    return { ok: false, mode: "local", reason: "zero_score" };
  }

  const localEntry = {
    id: `loc_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
    name: cleanName,
    venueId: venueId || "warehouse",
    score: roundedScore,
    grade: grade || "C",
    vibe: roundedVibe,
    mode,
    ts: Date.now(),
  };

  addLocalEntry(localEntry);

  try {
    const res = await fetch("/api/leaderboard", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        name: cleanName,
        venueId: localEntry.venueId,
        score: roundedScore,
        grade: localEntry.grade,
        vibe: roundedVibe,
        mode,
      }),
    });
    if (res.ok) {
      const data = await res.json();
      if (data?.ok && data.mode === "global") {
        return { ok: true, mode: "global", rank: data.rank || null, entry: data.entry || localEntry };
      }
    }
  } catch (_) {
    // Offline static server — local entry already persisted cleanly!
  }

  const ranked = loadLocalLeaderboard()
    .filter((e) => e.venueId === localEntry.venueId)
    .sort((a, b) => (b.score || 0) - (a.score || 0));
  const rank = ranked.findIndex((e) => e.id === localEntry.id) + 1;
  return { ok: true, mode: "local", rank: rank > 0 ? rank : null, entry: localEntry };
}
