// Type specimens and agreeing NCBI records in the analysis's confidence
// (validation engine 2.4.0; Steve, 2026-12-17, sequence 920835: "Types need to
// count high", and seven NCBI records of one name, none dissenting, "only
// counted as plus 9"). These tests use only the engine, so they go with it to
// the public MycoMap Validation repository; the server's side (the Types
// search, auto-validation, the public page) is in validationEngineTypeScoring.test.ts.
import { describe, test } from "node:test";
import assert from "node:assert/strict";
import { replayCase } from "../src/caseReplay";
import {
  computeConfidenceScore, ncbiMatchBonus, typeConfidenceAdjustment,
  type TypeEvidence, type TypeEvidenceMatch,
} from "../src/analysisRules";
import { buildCase, range } from "./support/analysisCaseFixtures";

const type = (name: string, identity: number, over: Partial<TypeEvidenceMatch> = {}): TypeEvidenceMatch => ({
  name, status: "holotype", bearsName: true, source: "ncbi", ref: `NR_${Math.round(identity * 1000)}`, identity, ...over,
});
const searched = (own: TypeEvidenceMatch | null, rival: TypeEvidenceMatch | null = null): TypeEvidence => ({ searched: true, own, rival });

const scoreInput = (over: Partial<Parameters<typeof computeConfidenceScore>[0]> = {}): Parameters<typeof computeConfidenceScore>[0] => ({
  validatedHitCount: 3,
  ncbiConsensusSpecies: null, ncbiConsensusCount: 0, ncbiTotalWithSpecies: 0,
  localSpecies: "Hohenbuehelia canadensis", localConsensusCount: 3, localTotalWithSpecies: 3,
  lowIdentityMatches: [], familyMismatch: false, sourceRic: 200, sourceSpeciesName: null,
  ...over,
});

describe("agreeing NCBI records count more", () => {
  test("seven NCBI records of the analysis's name, none dissenting, add 22 (they added 9)", () => {
    assert.equal(ncbiMatchBonus(7, 7).points, 22);
    const b = computeConfidenceScore(scoreInput({ ncbiConsensusSpecies: "Hohenbuehelia canadensis", ncbiConsensusCount: 7, ncbiTotalWithSpecies: 7 }));
    assert.equal(b.ncbiAdjustment, 22);
    assert.equal(b.ncbiMatchType, "match");
    assert.match(b.ncbiReason, /7\/7 records.*\+22%/);
  });
  test("the bonus grows with each agreeing record and is full at ten", () => {
    assert.deepEqual([1, 2, 3, 5, 7, 10, 30].map((n) => ncbiMatchBonus(n, n).points), [7, 11, 14, 19, 22, 25, 25]);
  });
  test("dissent weighs twice: the points are times the agreeing share squared", () => {
    assert.equal(ncbiMatchBonus(37, 40).points, 21);
    assert.equal(ncbiMatchBonus(5, 10).points, 6);
    assert.equal(ncbiMatchBonus(0, 10).points, 0);
  });
  test("NCBI disagreeing is scored as before", () => {
    const b = computeConfidenceScore(scoreInput({ ncbiConsensusSpecies: "Hohenbuehelia grisea", ncbiConsensusCount: 7, ncbiTotalWithSpecies: 7 }));
    assert.equal(b.ncbiAdjustment, -7);
  });
});

describe("types in the confidence", () => {
  test("a holotype of the analysis's name at 99.5% or more adds 25", () => {
    const t = typeConfidenceAdjustment(searched(type("Hohenbuehelia canadensis", 99.8)), 99.6);
    assert.equal(t.typeAdjustment, 25);
    assert.equal(t.typeMatchType, "own_names");
    assert.match(t.typeReason, /holotype of Hohenbuehelia canadensis \(NR_99800\) matches at 99.8%/);
  });
  test("a type of the name that does not name it (a paratype, or 99 to 99.5%) adds 10; under 99% nothing", () => {
    assert.equal(typeConfidenceAdjustment(searched(type("A b", 99.9, { status: "paratype", bearsName: false })), 99.9).typeAdjustment, 10);
    assert.equal(typeConfidenceAdjustment(searched(type("A b", 99.2)), 99.9).typeAdjustment, 10);
    assert.equal(typeConfidenceAdjustment(searched(type("A b", 98.9)), 99.9).typeAdjustment, 0);
    assert.equal(typeConfidenceAdjustment(searched(null), 99.9).typeMatchType, "none");
  });
  test("a holotype of another species clearly closer than every record and type of the name takes 25 off", () => {
    const t = typeConfidenceAdjustment(searched(type("A b", 99.5), type("A c", 99.9)), 99.6);
    assert.equal(t.typeAdjustment, -25);
    assert.equal(t.typeMatchType, "rival_closer");
    assert.match(t.typeReason, /holotype of A c .* 99.9%, closer than anything of this name \(99.6%\)/);
  });
  test("a rival type within 0.1 points is no rival: the name's own type still counts", () => {
    assert.equal(typeConfidenceAdjustment(searched(type("A b", 99.6), type("A c", 99.7)), 99.6).typeAdjustment, 25);
  });
  test("holotypes of two species level at the top move nothing, whichever is the analysis's name", () => {
    const tie = (a: TypeEvidenceMatch, b: TypeEvidenceMatch): TypeEvidence => ({ searched: true, own: a, rival: b, closestNaming: [b, a] });
    const ownAndRival = typeConfidenceAdjustment(tie(type("A b", 99.6), type("A c", 99.7)), 99.6);
    assert.deepEqual([ownAndRival.typeAdjustment, ownAndRival.typeMatchType], [0, "tied"]);
    assert.match(ownAndRival.typeReason, /Types of 2 species match within 0.1 points: A c \(holotype, 99.7%\), A b \(holotype, 99.6%\)/);
    const twoRivals = { searched: true, own: null, rival: type("A c", 100), closestNaming: [type("A c", 100), type("A d", 99.95)] };
    assert.equal(typeConfidenceAdjustment(twoRivals, 99.5).typeAdjustment, 0);
  });
  test("one species alone at the top is no tie", () => {
    const e: TypeEvidence = { searched: true, own: type("A b", 99.9), rival: null, closestNaming: [type("A b", 99.9)] };
    assert.equal(typeConfidenceAdjustment(e, 99.9).typeAdjustment, 25);
  });
  test("a rival is not held against a name whose own closeness is not known", () => {
    assert.equal(typeConfidenceAdjustment(searched(null, type("A c", 99.9)), null).typeAdjustment, 0);
  });
  test("a search that could not run moves nothing and says why", () => {
    const t = typeConfidenceAdjustment({ searched: false, own: null, rival: null, note: "the search failed" }, 99.6);
    assert.deepEqual([t.typeAdjustment, t.typeMatchType], [0, "not_searched"]);
    assert.match(t.typeReason, /the search failed/);
  });
  test("the type's points are in the final score", () => {
    const without = computeConfidenceScore(scoreInput());
    const withType = computeConfidenceScore(scoreInput({ typeEvidence: searched(type("Hohenbuehelia canadensis", 99.8)), bestRecordIdentity: 99.7 }));
    assert.equal(withType.typeAdjustment, 25);
    assert.equal(withType.finalScore, Math.min(100, without.finalScore + 25));
  });
  test("a score made without the types (older analyses, replays of older cases) has no Types fields", () => {
    const b = computeConfidenceScore(scoreInput());
    assert.equal("typeAdjustment" in b, false);
  });
  test("eDNA is not scored on types", () => {
    const b = computeConfidenceScore(scoreInput({ isEdna: true, typeEvidence: searched(type("Hohenbuehelia canadensis", 99.8)), bestRecordIdentity: 99.7 }));
    assert.equal("typeAdjustment" in b, false);
  });
  test("the low-identity cap still holds with a type's points", () => {
    const lowIdentityMatches = [{ identity: 95, source: "local" as const }, { identity: 95.5, source: "local" as const }];
    const b = computeConfidenceScore(scoreInput({ validatedHitCount: 20, lowIdentityMatches, typeEvidence: searched(type("Hohenbuehelia canadensis", 99.8)), bestRecordIdentity: 99.7 }));
    assert.equal(b.capApplied, true);
    assert.equal(b.finalScore, 45, "the cap for two deep hits is 45, types included");
  });
});

describe("the analysis asks the Types database", () => {
  const families = { Hohenbuehelia: "Pleurotaceae", "Hohenbuehelia canadensis": "Pleurotaceae", "Hohenbuehelia grisea": "Pleurotaceae" };
  const SEQ = "920835";
  // 920835: one validated MycoBLAST record at 99.2%, seven NCBI records of the same name.
  const seq920835 = (ncbiIdentity = 100) => buildCase({
    sequenceId: SEQ, source: { name: "Hohenbuehelia grisea", rank: "species" },
    local: [{ accession: "700001", name: "Hohenbuehelia canadensis", identity: 99.2 }],
    ncbi: range(7).map((i) => ({ accession: `OQ80${i}`, name: "Hohenbuehelia canadensis", identity: ncbiIdentity })),
    families,
  });
  const withTypes = (built: ReturnType<typeof seq920835>, species: string, evidence: TypeEvidence) => ({
    ...built, calls: { ...built.calls, typeEvidence: [{ asked: JSON.stringify([SEQ, species, [SEQ]]), answer: evidence }] },
  });

  test("920835 without types: NCBI's seven records now add 22, so 30 + 22 + 5 = 57 (was 44)", async () => {
    const { result } = await replayCase(seq920835());
    assert.equal(result.finalSpecies, "Hohenbuehelia canadensis");
    assert.equal(result.confidenceBreakdown?.ncbiAdjustment, 22);
    assert.equal(result.finalConfidence, 57);
    assert.equal(result.confidenceBreakdown?.typeAdjustment, undefined, "a case with no Types answer is scored without them");
  });
  test("920835 with a holotype of its name at 99.8%: 82, and the step says why", async () => {
    const { result } = await replayCase(withTypes(seq920835(), "Hohenbuehelia canadensis", searched(type("Hohenbuehelia canadensis", 99.8))));
    assert.equal(result.confidenceBreakdown?.typeAdjustment, 25);
    assert.equal(result.finalConfidence, 82);
    const details = result.steps.flatMap((s) => s.details ?? []);
    assert.ok(details.some((d) => /^Types: \+25% \(The holotype of Hohenbuehelia canadensis/.test(d)), details.join("\n"));
  });
  test("with a holotype of another species closer than every record of the name, 25 comes off", async () => {
    // The NCBI records of the name match at 99.6%; the other species' holotype at 100%.
    const { result } = await replayCase(withTypes(seq920835(99.6), "Hohenbuehelia canadensis", searched(null, type("Hohenbuehelia grisea", 100))));
    assert.equal(result.confidenceBreakdown?.typeAdjustment, -25);
    assert.equal(result.finalConfidence, 57 - 25);
  });
  test("a rival type no closer than the name's own NCBI records takes nothing off", async () => {
    const { result } = await replayCase(withTypes(seq920835(100), "Hohenbuehelia canadensis", searched(null, type("Hohenbuehelia grisea", 100))));
    assert.equal(result.confidenceBreakdown?.typeAdjustment, 0);
    assert.equal(result.finalConfidence, 57);
  });
});

