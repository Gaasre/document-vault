import type { SnippetPart } from "@document-vault/contract";

/**
 * How the vault compares words when searching (ADR 11). The same
 * `normalizeText` runs on everything indexed and on every query, so "Straße"
 * finds "strasse", "resume" finds "Résumé" and an Arabic word is found with or
 * without its short vowels or a variant of its letters.
 */

/** A word, as SQLite's unicode61 tokenizer splits text once it is normalized: letters and digits. */
const WORD = /[\p{L}\p{N}\p{Co}]+/gu;

/** The most words of a query that count; a long paste still searches quickly. */
const MAX_TERMS = 12;

/**
 * Folds text for comparing: lowercase, without accents or Arabic short vowels
 * and tatweel, with ligatures, Arabic letter variants and Arabic-Indic digits
 * written one way.
 */
export function normalizeText(text: string): string {
  return (
    text
      .toLowerCase()
      // Splits é into e and its accent, ﬁ into f and i, and أ into ا and its hamza.
      .normalize("NFKD")
      // Accents, Arabic short vowels, hamza and madda marks, and the tatweel that stretches a word.
      .replace(/[\p{M}ـ]/gu, "")
      .replace(/ß/g, "ss")
      .replace(/æ/g, "ae")
      .replace(/œ/g, "oe")
      .replace(/ٱ/g, "ا") // alef wasla → alef
      .replace(/ى/g, "ي") // alef maksura → yeh
      .replace(/ة/g, "ه") // teh marbuta → heh
      .replace(/[٠-٩۰-۹]/g, (digit) => String((digit.codePointAt(0) ?? 0) & 0xf))
  );
}

/** The normalized words of what someone typed, each once, in order. */
export function searchTerms(query: string): string[] {
  return [...new Set(normalizeText(query).match(WORD) ?? [])].slice(0, MAX_TERMS);
}

/**
 * The FTS5 query for the terms: every word must be found, the last one as the
 * start of a word, so results come while typing. Terms hold only letters and
 * digits, so quoting them leaves no room for FTS5 syntax.
 */
export function matchExpression(terms: readonly string[]): string {
  return terms.map((term, index) => `"${term}"${index === terms.length - 1 ? "*" : ""}`).join(" ");
}

/** Characters of context kept before and after the first match. */
const BEFORE = 40;
const AFTER = 90;

/**
 * Where the terms appear in a document's text: the words around the first
 * match, as the text spells them, with every match in that stretch marked.
 * Null when no term appears.
 */
export function snippetOf(text: string, terms: readonly string[]): SnippetPart[] | null {
  const last = terms.at(-1);
  const matches = (word: string) => {
    const normalized = normalizeText(word);
    return terms.includes(normalized) || (last !== undefined && normalized.startsWith(last));
  };

  // Words as written, marks included, so a fully vowelled Arabic word stays one word.
  const words = [...text.matchAll(/[\p{L}\p{N}\p{M}\p{Co}ـ]+/gu)];
  const first = words.find((word) => matches(word[0]));
  if (first === undefined) return null;

  const start = wordStartBefore(text, first.index - BEFORE);
  const end = wordEndAfter(text, first.index + first[0].length + AFTER);
  const parts: SnippetPart[] = [];
  const push = (piece: string, match: boolean) => {
    const flat = piece.replace(/\s+/g, " ");
    const previous = parts.at(-1);
    if (previous && previous.match === match) previous.text += flat;
    else if (flat) parts.push({ text: flat, match });
  };

  push(start > 0 ? "…" : "", false);
  let at = start;
  for (const word of words) {
    if (word.index < start || word.index + word[0].length > end || !matches(word[0])) continue;
    push(text.slice(at, word.index), false);
    push(word[0], true);
    at = word.index + word[0].length;
  }
  push(text.slice(at, end), false);
  push(end < text.length ? "…" : "", false);

  const [head] = parts;
  if (head && !head.match) head.text = head.text.trimStart();
  const tail = parts.at(-1);
  if (tail && !tail.match) tail.text = tail.text.trimEnd();
  return parts;
}

/** Where the word around `index` starts: just after the whitespace before it, or 0. */
function wordStartBefore(text: string, index: number): number {
  for (let at = Math.max(0, index); at > 0; at -= 1) if (/\s/.test(text.charAt(at - 1))) return at;
  return 0;
}

/** Where the word around `index` ends: at the whitespace after it, or the end of the text. */
function wordEndAfter(text: string, index: number): number {
  for (let at = index; at < text.length; at += 1) if (/\s/.test(text.charAt(at))) return at;
  return text.length;
}
