/**
 * A name folded for comparing, so "Tax 2025", "tax 2025" and a copy pasted
 * with a different Unicode form count as one. The server stores it beside
 * persons', types' and tags' names to keep them unique.
 */
export function foldName(name: string): string {
  return name.normalize("NFKC").toLowerCase();
}
