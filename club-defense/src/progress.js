/**
 * Persistent campaign progression store for ÜTIL // CLUB DEFENSE.
 * Tracks cleared venues (warehouse -> bunker -> mutator -> friedkreuz),
 * custom mixtape unlock (after clearing full Night 01: warehouse TRK 01–04),
 * and CORRODED vault bonus eligibility (after clearing ALL 4 venues).
 */
import { VENUE_ORDER } from "./venues.js";

const PROGRESS_KEY = "util_cd_progress_v1";

function defaultProgress() {
  return {
    clearedVenues: {
      warehouse: false,
      bunker: false,
      mutator: false,
      friedkreuz: false,
    },
    customUnlocked: false,
    bestVenueScores: {},
    corrodedUnlocked: false,
    lastVenueId: "warehouse",
  };
}

export function isLocalDev() {
  if (typeof window === "undefined" || !window.location) return false;
  const host = window.location.hostname;
  const search = window.location.search || "";
  if (search.includes("test_locked=1")) return false;
  return host === "localhost" || host === "127.0.0.1" || host === "::1" || host === "[::1]";
}

export function loadProgress() {
  try {
    if (isLocalDev()) {
      const storedRaw = localStorage.getItem(PROGRESS_KEY);
      let lastVenueId = "warehouse";
      let bestVenueScores = {};
      if (storedRaw) {
        const p = JSON.parse(storedRaw);
        if (p && typeof p === "object") {
          if (typeof p.lastVenueId === "string" && VENUE_ORDER.includes(p.lastVenueId)) {
            lastVenueId = p.lastVenueId;
          }
          if (p.bestVenueScores && typeof p.bestVenueScores === "object") {
            bestVenueScores = { ...p.bestVenueScores };
          }
        }
      }
      return {
        clearedVenues: {
          warehouse: true,
          bunker: true,
          mutator: true,
          friedkreuz: true,
        },
        customUnlocked: true,
        bestVenueScores,
        corrodedUnlocked: true,
        lastVenueId,
      };
    }
    const raw = localStorage.getItem(PROGRESS_KEY);
    if (!raw) return defaultProgress();
    const parsed = JSON.parse(raw);
    const base = defaultProgress();
    if (parsed && typeof parsed === "object") {
      if (parsed.clearedVenues && typeof parsed.clearedVenues === "object") {
        VENUE_ORDER.forEach((id) => {
          base.clearedVenues[id] = Boolean(parsed.clearedVenues[id]);
        });
      }
      base.customUnlocked = Boolean(parsed.customUnlocked || base.clearedVenues.warehouse);
      if (parsed.bestVenueScores && typeof parsed.bestVenueScores === "object") {
        base.bestVenueScores = { ...parsed.bestVenueScores };
      }
      base.corrodedUnlocked = Boolean(
        parsed.corrodedUnlocked || VENUE_ORDER.every((id) => base.clearedVenues[id])
      );
      if (typeof parsed.lastVenueId === "string" && VENUE_ORDER.includes(parsed.lastVenueId)) {
        base.lastVenueId = parsed.lastVenueId;
      }
    }
    return base;
  } catch {
    return defaultProgress();
  }
}

export function saveProgress(prog) {
  try {
    localStorage.setItem(PROGRESS_KEY, JSON.stringify(prog));
  } catch (_) {}
}

export function isVenueUnlocked(venueId, prog = loadProgress()) {
  const idx = VENUE_ORDER.indexOf(venueId);
  if (idx <= 0) return true; // warehouse is always open
  const prevId = VENUE_ORDER[idx - 1];
  return Boolean(prog.clearedVenues[prevId]);
}

export function isAllVenuesCleared(prog = loadProgress()) {
  return VENUE_ORDER.every((id) => Boolean(prog.clearedVenues[id]));
}

export function isCustomUnlocked(prog = loadProgress()) {
  return Boolean(prog.customUnlocked || prog.clearedVenues.warehouse);
}

export function markVenueCleared(venueId, totalScore = 0) {
  if (isLocalDev()) return loadProgress();
  const prog = loadProgress();
  if (VENUE_ORDER.includes(venueId)) {
    prog.clearedVenues[venueId] = true;
    const prevBest = Number(prog.bestVenueScores[venueId] || 0);
    if (totalScore > prevBest) {
      prog.bestVenueScores[venueId] = Math.round(totalScore);
    }
  }
  if (prog.clearedVenues.warehouse) {
    prog.customUnlocked = true;
  }
  if (VENUE_ORDER.every((id) => prog.clearedVenues[id])) {
    prog.corrodedUnlocked = true;
  }
  saveProgress(prog);
  return prog;
}

export function setLastVenue(venueId) {
  if (!VENUE_ORDER.includes(venueId)) return;
  const prog = loadProgress();
  prog.lastVenueId = venueId;
  saveProgress(prog);
}
