import { createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import type { Stats } from "@document-vault/contract";
import type { Db } from "../../platform/db";
import { listDocTypes } from "../doc-types/doc-types.service";
import { type DocumentsDeps, libraryTotals } from "../documents/documents.service";
import { listPersons } from "../persons/persons.service";
import { findApiKeySeed, saveApiKeySeed } from "./stats.repo";

/**
 * The vault's numbers for a home dashboard, and the API key it reads them
 * with (ADR 20). The key opens the stats route and nothing else: no other
 * route or procedure looks at it. The admin can see it again at any time, so
 * it is not stored as a hash; it is not stored at all, but worked out from a
 * random seed in the database and the vault's secret in the data folder.
 */

export interface StatsDeps {
  db: Db;
  documents: DocumentsDeps;
  /** The vault's secret from the data folder, which the key is worked out from. */
  secret: string;
  /** PUBLIC_URL and LOCAL_URL, those that are set, for the links to documents. */
  allowedOrigins: readonly string[];
}

/** How many of the newest documents the stats list. */
const RECENT = 5;

/** How many days the stats count added documents for, today included. */
const DAYS = 7;

/** The key, or null before the admin makes one. */
export function currentApiKey(deps: StatsDeps): string | null {
  const seed = findApiKeySeed(deps.db);
  return seed === undefined ? null : keyFrom(deps.secret, seed);
}

/** Makes a new key; the one before stops working at once. */
export function generateApiKey(deps: StatsDeps): string {
  const seed = randomBytes(32).toString("base64url");
  saveApiKeySeed(deps.db, seed);
  return keyFrom(deps.secret, seed);
}

/** Whether a dashboard sent the current key, compared in constant time. */
export function isApiKey(deps: StatsDeps, presented: string): boolean {
  const key = currentApiKey(deps);
  if (key === null) return false;
  const given = Buffer.from(presented);
  const expected = Buffer.from(key);
  return given.length === expected.length && timingSafeEqual(given, expected);
}

/** "dv_" and 43 more characters: an HMAC of the seed under the vault's secret. */
function keyFrom(secret: string, seed: string): string {
  return `dv_${createHmac("sha256", secret).update(`api key: ${seed}`).digest("base64url")}`;
}

/**
 * The stats as a dashboard reads them. Days follow the server's time zone
 * (TZ). Links open each document on the address the dashboard asked, when it
 * is one of the vault's own, or else on the vault's first own address.
 */
export function readStats(deps: StatsDeps, request: { now: Date; origin: string }): Stats {
  const days = lastDays(request.now);
  const totals = libraryTotals(deps.documents, { addedSince: days.start, newest: RECENT });
  const perDay = new Map(days.dates.map((date) => [date, 0]));
  for (const addedAt of totals.added) {
    const date = localDate(addedAt);
    const count = perDay.get(date);
    if (count !== undefined) perDay.set(date, count + 1);
  }
  const origin = deps.allowedOrigins.includes(request.origin)
    ? request.origin
    : (deps.allowedOrigins[0] ?? request.origin);

  return {
    documents: totals.documents,
    storageBytes: totals.storageBytes,
    processing: totals.processing,
    addedLast7Days: [...perDay].map(([date, count]) => ({ date, count })),
    recent: totals.newest.map((document) => ({
      id: document.id,
      title: document.title,
      addedAt: document.createdAt.toISOString(),
      url: new URL(`/documents/${encodeURIComponent(document.id)}`, origin).href,
    })),
    tags: totals.tags,
    types: listDocTypes({ db: deps.db }).length,
    people: listPersons({ db: deps.db }).length,
  };
}

/** The last DAYS calendar days, today last, and the moment the first of them began. */
function lastDays(now: Date): { start: Date; dates: string[] } {
  const day = (offset: number) => new Date(now.getFullYear(), now.getMonth(), now.getDate() - offset);
  const dates = Array.from({ length: DAYS }, (_, index) => localDate(day(DAYS - 1 - index)));
  return { start: day(DAYS - 1), dates };
}

/** A moment's calendar date in the server's time zone, as YYYY-MM-DD. */
function localDate(at: Date): string {
  const pad = (value: number) => String(value).padStart(2, "0");
  return `${at.getFullYear()}-${pad(at.getMonth() + 1)}-${pad(at.getDate())}`;
}
