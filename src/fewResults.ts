/**
 * Too few BLAST results (Steve, 2026-12-15; sequence 656541): a sequence for
 * which NCBI and MycoBLAST, both run, list 20 results or fewer between them is
 * not the specimen, and is marked non-target.
 *
 * A fungus's barcode always has distant relatives to list: NCBI gives 50 or
 * 100, by how the search was run, and MycoBLAST 50 for nearly every sequence. One that gets a handful is a
 * fragment, a chimera or something else's DNA.
 *
 * The two lists are counted together, not each on its own. Over the 149,000
 * analyses stored on 2026-10-07, "NCBI alone has 20 or fewer" took in records
 * such as an Amanita fulva at 100 (an empty NCBI answer beside 50 MycoBLAST
 * hits), and "MycoBLAST alone" took in 1,900 sequences, 220 of them at a
 * confidence of 70 or more (most of those eDNA). Together, 20 or fewer took in
 * 445 sequences of specimens, none at 70 or more and none the only read of a
 * validated record.
 *
 * Every row either page lists is counted, the sequence's own included. The
 * numbers are read from the analysis's Preparation step, which is written only
 * once both reports have been read, so an analysis that was still waiting for
 * one of them has none, and analyses stored before this rule have them too.
 */
import type { AnalysisResult } from "./analysisRules";
import { isVerdictText } from "./autovalidationNames";

/** This many results or fewer, NCBI and MycoBLAST together, is too few. */
export const FEW_BLAST_RESULTS_MAX = 20;

export interface BlastResultCounts { ncbi: number; mycoblast: number }

/** The Preparation step's two lines about how many results each search listed. */
export function blastResultCountLines(counts: BlastResultCounts): string[] {
  return [`NCBI: ${counts.ncbi} hits`, `MycoBLAST: ${counts.mycoblast} hits`];
}

/** How many results each search listed; null unless both were run and read. */
export function blastResultCountsOf(analysis: Pick<AnalysisResult, "steps"> | null | undefined): BlastResultCounts | null {
  const step = analysis?.steps?.find((s) => s.step === "Preparation" && s.status === "pass");
  const count = (line: RegExp): number | null => {
    for (const detail of step?.details ?? []) {
      const found = detail.match(line);
      if (found) return Number(found[1]);
    }
    return null;
  };
  const ncbi = count(/^NCBI: (\d+) hits$/);
  const mycoblast = count(/^MycoBLAST: (\d+) hits$/);
  return ncbi === null || mycoblast === null ? null : { ncbi, mycoblast };
}

export function hasTooFewBlastResults(counts: BlastResultCounts | null): counts is BlastResultCounts {
  return counts !== null && counts.ncbi + counts.mycoblast <= FEW_BLAST_RESULTS_MAX;
}

/** What the read is called once set aside: its own name when the analysis gave one, else why it has none. */
export function fewResultsName(finalSpecies: string | null | undefined, counts: BlastResultCounts): string {
  const name = finalSpecies?.trim();
  if (name && !isVerdictText(name)) return `Non-Target: ${name}`;
  return counts.ncbi + counts.mycoblast === 0 ? "Non-Target: No BLAST hits" : "Non-Target: Few BLAST hits";
}

export function fewResultsStep(counts: BlastResultCounts): AnalysisResult["steps"][number] {
  const total = counts.ncbi + counts.mycoblast;
  return {
    step: "Too Few BLAST Results",
    status: "fail",
    message: `Flagged as non-target: NCBI and MycoBLAST were both run and list ${total} result${total === 1 ? "" : "s"} between them (${FEW_BLAST_RESULTS_MAX} or fewer)`,
    details: [
      ...blastResultCountLines(counts),
      "Flagged as non-target - excluded from final determination",
    ],
  };
}
