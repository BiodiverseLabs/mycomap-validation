// The second pass at 99% (analysis.ts, "Secondary 99% loop") names a read after
// the nearest species when nothing matches at 99.5%. For a species known from
// one or two specimens that can be its neighbour: the BLAST may be older than
// the second specimen, and a specimen's own reads never count for it. So when
// that pass is the only evidence, and the record already goes by another
// species, a person decides (rules v1.4, 2026-12-16).
//
// inat:255735966 (Entoloma sp. 'CA68'): 99.80% to the other CA68 specimen,
// 99.1 to 99.3% to CA37. Its BLASTs were run before that specimen was
// sequenced, so the second pass named it CA37 at 42 to 51%, MycoMap Vision
// agreed with the genus, and CA37 was written over CA68.
import { SECONDARY_IDENTITY_THRESHOLD } from "./analysisRules";
import { parseSpeciesName, reachesSpecies, speciesKey } from "./autovalidationNames";
import { canonicalGenus, canonicalSpeciesName } from "./autovalidationTaxonomy";

/**
 * Whether an analysis took its name from the second pass: the threshold its
 * MycoBLAST consensus was reached at, or, in an analysis from before that was
 * kept, the score's own words. Null when the analysis doesn't say (the pages
 * can post a summary without it).
 */
export function namedBySecondPass(analysis: Record<string, any> | null | undefined): boolean | null {
  if (!analysis) return null;
  const threshold = analysis.localConsensusThreshold;
  if (typeof threshold === "number" && Number.isFinite(threshold)) return threshold === SECONDARY_IDENTITY_THRESHOLD;
  const base = analysis.confidenceBreakdown?.baseReason;
  if (typeof base === "string" && base) return /halved: secondary threshold/i.test(base);
  return null;
}

/** The rank words iNaturalist leaves out: "Amanita muscaria flavivolvata" is "Amanita muscaria var. flavivolvata". */
const RANK_WORD = /\s(?:var|subsp|ssp|f|fo|forma|subvar)\.?(?=\s)/gi;

/** One key per species whatever the style of the name, or null when the name does not reach species. */
function speciesNameKey(name: string | null | undefined): { key: string; binomial: boolean } | null {
  const parsed = parseSpeciesName(canonicalSpeciesName(String(name ?? "").replace(RANK_WORD, "")));
  if (!reachesSpecies(parsed)) return null;
  return { key: speciesKey(parsed, canonicalGenus(parsed.genus)), binomial: parsed.kind === "binomial" };
}

/** The same species, or one is the other's variety: "Amanita muscaria" and "Amanita muscaria var. flavivolvata". */
function sameSpecies(a: { key: string; binomial: boolean }, b: { key: string; binomial: boolean }): boolean {
  if (a.key === b.key) return true;
  return a.binomial && b.binomial && (a.key.startsWith(`${b.key} `) || b.key.startsWith(`${a.key} `));
}

/**
 * The species the record already goes by when none of its names agrees with
 * `species`, or null. Names that don't reach species ("Entoloma", a section, a
 * family) say nothing against the DNA. One agreeing name is enough to go on.
 */
export function otherSpeciesOnRecord(species: string, recordNames: readonly string[]): string[] {
  const dna = speciesNameKey(species);
  if (!dna) return [];
  const others = new Map<string, string>();
  for (const name of recordNames) {
    const named = speciesNameKey(name);
    if (!named) continue;
    if (sameSpecies(named, dna)) return [];
    if (!others.has(named.key)) others.set(named.key, name.trim());
  }
  return [...others.values()];
}

/** Why the record is held, for the person who decides it. */
export function secondPassHoldReason(species: string, recordNames: readonly string[]): string {
  return `The DNA matches "${species}" only at ${SECONDARY_IDENTITY_THRESHOLD}%, not at 99.5%, and the record already goes by ${recordNames.map((n) => `"${n}"`).join(" and ")}. `
    + `It may be a neighbouring species. Held for a person: run BLAST again if the search is old, then check which name is closer.`;
}

/** Nothing is written over a name that could not be read. */
export const RECORD_NAMES_UNREAD_TEXT = `The DNA matches only at ${SECONDARY_IDENTITY_THRESHOLD}%, and the record's current name could not be read to compare. Nothing was written; run it again.`;
