// The contaminant list a run uses: the file mycomap.org publishes, read the
// same way the tool reads it; which list a run takes (a named file, the one
// init downloaded, the built-in copy); and that the analysis checks GenBank
// hits against that list, not the engine's own.
//   node --import tsx --test tool/contaminantList.test.ts
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { CONTAMINANT_GENERA } from "../src/contaminantGenera";
import { contaminantListFileName, contaminantListFileText, readContaminantListFile, contaminantListNames } from "../src/contaminantListFile";
import type { BlastHit } from "../src/analysisRules";
import { builtInContaminantList, chooseContaminantList } from "./contaminantList";
import { BUILT_IN_CONTAMINANT_LIST } from "./contaminantListBuiltIn";
import { newestContaminantList } from "./dataFolder";
import { InputError } from "./fasta";
import { builtInModuleText, refreshBuiltInList } from "./release/contaminantList";
import { analyseOne } from "./run";

const ENTRIES = [
  { name: "Aspergillus", list: "contaminant" as const, rank: "genus" },
  { name: "Pleosporales", list: "contaminant" as const, rank: "order" },
  { name: "Fusarium", list: "contaminant" as const, rank: "genus" },
  { name: "Trichoderma", list: "never" as const, rank: "genus" },
];

function inTemp<T>(fn: (dir: string) => T): T {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "mmv contaminants "));
  try {
    return fn(dir);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
}

test("a list file reads back as written, the same list always giving the same bytes; the rules take every contaminant, and the never list is kept", () => {
  const text = contaminantListFileText({ flow: "macrofungi", version: "db-7", changedAt: "2026-12-09T21:48:00.000Z", entries: [...ENTRIES].reverse() });
  assert.equal(contaminantListFileText({ flow: "macrofungi", version: "db-7", changedAt: "2026-12-09T21:48:00.000Z", entries: ENTRIES }), text, "sorted: the order kept does not change the file");
  const file = readContaminantListFile(text);
  assert.equal(file.version, "db-7");
  assert.deepEqual(contaminantListNames(file), ["Aspergillus", "Fusarium", "Pleosporales"]);
  assert.ok(!text.includes("appliesTo"), "the file names no rule set: every contaminant is used");
  assert.deepEqual(file.neverContaminants, [{ name: "Trichoderma", rank: "genus" }]);
  assert.equal(contaminantListFileName("macrofungi", "db-7"), "mycomap_contaminants_macrofungi_db-7.json");
  assert.equal(file.flow, "macrofungi");
});

test("a file that is not a contaminant list is refused in words", () => {
  const good = JSON.parse(contaminantListFileText({ flow: "macrofungi", version: "db-2", changedAt: null, entries: ENTRIES }));
  const refused = (change: (j: any) => void, why: RegExp) => {
    const j = structuredClone(good);
    change(j);
    assert.throws(() => readContaminantListFile(JSON.stringify(j)), why);
  };
  assert.throws(() => readContaminantListFile("<html>"), /not a JSON file/);
  refused((j) => { j.format = "something-else"; }, /not a MycoMap contaminant list/);
  refused((j) => { j.version = "3"; }, /not db-<n>/);
  refused((j) => { j.flow = "lichen"; }, /its flow "lichen" is not one of macrofungi/);
  refused((j) => { delete j.flow; }, /its flow "none"/);
  refused((j) => { j.contaminants[0].name = "Drop table; --"; }, /not a taxon name/);
  refused((j) => { j.contaminants[0].rank = "kingdom"; }, /is not genus, family, order or other/);
  refused((j) => { j.contaminants = []; }, /names no contaminant/);
});

test("a run takes a file named with --contaminant-list first, then the newest one init downloaded, then the copy built into this release", () => inTemp((dir) => {
  const write = (version: string) => {
    const file = path.join(dir, contaminantListFileName("macrofungi", version));
    fs.writeFileSync(file, contaminantListFileText({ flow: "macrofungi", version, changedAt: "2026-12-09T00:00:00.000Z", entries: ENTRIES }));
    return file;
  };
  const nine = write("db-9");
  const ten = write("db-10");
  assert.equal(newestContaminantList([ten, nine, path.join(dir, "notes.json")]), ten, "db-10 is newer than db-9 (by number, not by letters)");
  assert.equal(newestContaminantList([path.join(dir, "x.json")]), null);
  assert.equal(newestContaminantList([nine, path.join(dir, "mycomap_contaminants_lichen_db-40.json")]), nine, "only the macrofungi flow's list: the tool runs the macrofungi rules");

  const downloaded = chooseContaminantList(ten, null);
  assert.deepEqual([downloaded.version, downloaded.source, downloaded.file], ["db-10", "downloaded by init", "mycomap_contaminants_macrofungi_db-10.json"]);
  assert.deepEqual(downloaded.names, ["Aspergillus", "Fusarium", "Pleosporales"], "every contaminant, never a never-name");
  const named = chooseContaminantList(ten, nine);
  assert.deepEqual([named.version, named.source], ["db-9", "named with --contaminant-list"]);
  const builtIn = chooseContaminantList(null, null);
  assert.deepEqual([builtIn.source, builtIn.file], ["built into this release", null]);
  assert.deepEqual(builtIn, builtInContaminantList());

  assert.throws(() => chooseContaminantList(null, path.join(dir, "missing.json")), (e: unknown) => e instanceof InputError && /There is no contaminant list/.test(e.message));
  fs.writeFileSync(ten, "{ broken");
  assert.throws(() => chooseContaminantList(ten, null), (e: unknown) => e instanceof InputError && /mycomap_contaminants_macrofungi_db-10\.json is not a contaminant list a run can use: it is not a JSON file\. Run mycomap-validation init again/.test(e.message));
}));

test("the built-in copy is a list the tool reads, and has Pleosporaceae and Pleosporales", () => {
  const list = builtInContaminantList();
  assert.match(list.version, /^db-\d+$/);
  for (const name of ["Pleosporaceae", "Pleosporales", ...CONTAMINANT_GENERA]) assert.ok(list.names.includes(name), `${name} is in the built-in list`);
});

test("before a release, the built-in copy is refreshed from mycomap.org's newest list, and a list it cannot read changes nothing", async () => {
  const text = contaminantListFileText({ flow: "macrofungi", version: "db-12", changedAt: "2026-12-20T10:00:00.000Z", entries: ENTRIES });
  const asked: string[] = [];
  let written: string | null = null;
  const fetch = (async (url: string) => { asked.push(String(url)); return new Response(text); }) as unknown as typeof globalThis.fetch;
  const version = await refreshBuiltInList({ fetch, write: (_f, t) => { written = t; } });
  assert.equal(version, "db-12");
  assert.deepEqual(asked, ["https://mycomap.org/api/downloads/contaminant-list/macrofungi.json"]);
  // The module holds the file as published, and gives it back unchanged.
  const held = /export const BUILT_IN_CONTAMINANT_LIST = `([\s\S]*)`;/.exec(written!)?.[1];
  assert.equal(held, text);
  assert.equal(builtInModuleText(BUILT_IN_CONTAMINANT_LIST), fs.readFileSync(new URL("./contaminantListBuiltIn.ts", import.meta.url), "utf8").replace(/\r\n/g, "\n"), "the module in the tool is what the refresh writes (a Windows checkout may hold it with CRLF)");

  written = null;
  const bad = (async () => new Response("<html>gateway</html>")) as unknown as typeof globalThis.fetch;
  await assert.rejects(refreshBuiltInList({ fetch: bad, write: (_f, t) => { written = t; } }), /not a JSON file/);
  const down = (async () => new Response("", { status: 503 })) as unknown as typeof globalThis.fetch;
  await assert.rejects(refreshBuiltInList({ fetch: down, write: (_f, t) => { written = t; } }), /answered 503/);
  assert.equal(written, null, "nothing written");
});

/** GenBank hits all titled as one name, as the weekly database's titles read. */
function genbankHits(title: string) {
  const hits: BlastHit[] = Array.from({ length: 5 }, (_, i) => ({
    num: i + 1, def: `${title} isolate ${i + 1} internal transcribed spacer 1`, accession: `OQ00000${i}`, id: `OQ00000${i}`, len: 560,
    identity: 99.5, alignLen: 560, queryLen: 560, queryCoverage: 100,
    hsps: [{ identity: 557, alignLen: 560, queryFrom: 1, queryTo: 560, hitFrom: 1, hitTo: 560, evalue: 0, bitScore: 1000 } as any],
  }));
  return { queryLen: 560, hits };
}

test("the analysis checks GenBank hits against the run's list, not the engine's own", async () => {
  const s = { id: "spec-1", bases: "A".repeat(560), recordName: "Russula emetica", readCount: 40, record: null } as any;
  const mycomap = { queryLen: 560, hits: [] };
  const ncbi = genbankHits("Pleosporales sp.");
  const withList = await analyseOne(s, mycomap, ncbi, new Map(), new Map(), true, ["Aspergillus", "Pleosporales"]);
  assert.equal(withList.result.flaggedContaminant, true, "Pleosporales is on the run's list");
  const engineOwn = await analyseOne(s, mycomap, ncbi, new Map(), new Map(), true);
  assert.equal(engineOwn.result.flaggedContaminant, false, "the engine's own list has no Pleosporales");
  const without = await analyseOne(s, mycomap, genbankHits("Aspergillus niger"), new Map(), new Map(), true, ["Pleosporales"]);
  assert.equal(without.result.flaggedContaminant, false, "a name taken off the list no longer flags");
});
