/**
 * Moulds, yeasts and other organisms that grow on or in a collection, or in
 * the laboratory, and turn up in its sequences: the deterministic analysis's
 * contaminant list. A sequence of one of these on a specimen is a biological
 * contaminant; any other organism's sequence on the wrong specimen is a mix-up.
 *
 * This is the list as the engine ships it. mycomap.org keeps its own list in
 * its database, edited by admins (Auto-validation, "Contaminant list"), and
 * hands it to the analysis through `AnalysisPorts.contaminantNames`; a run
 * without that port (a replay of a case recorded before it existed, or anyone
 * else) uses this one.
 */
export const CONTAMINANT_GENERA = ["Candida", "Kodamaea", "Aspergillus", "Verticillium", "Saccharomycetales", "Saccharomycetaceae", "Wallemia", "Cladosporium", "Aureobasidium", "Cercomonas", "Mortierellales", "Mortierella"];

let activeNames: readonly string[] = CONTAMINANT_GENERA;

/**
 * Sets the list `isContaminantName` reads by default. The server calls it each
 * time it loads its own list; nothing else needs to.
 */
export function setActiveContaminantNames(names: readonly string[]): void {
  activeNames = [...names];
}

/** The list `isContaminantName` reads by default. */
export function activeContaminantNames(): readonly string[] {
  return activeNames;
}

/** Whether a name's first word is on the contaminant list. */
export const isContaminantName = (name: string | null | undefined, names: readonly string[] = activeNames): boolean => {
  const first = String(name ?? "").trim().split(/\s+/)[0]?.toLowerCase() ?? "";
  return Boolean(first) && names.some(genus => genus.toLowerCase() === first);
};
