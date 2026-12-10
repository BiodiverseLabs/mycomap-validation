// The contaminant list as a file: what mycomap.org publishes for each version
// of a flow's list (/api/downloads/contaminant-list/<flow>/db-<n>.json), what
// `mycomap-validation init` downloads beside the databases, and what a run
// records it used. mycomap.org writes it with contaminantListFileText and the
// tool reads it with readContaminantListFile, so the two cannot drift apart.
//
// Each validation flow has its own list: macrofungi now; lichens and slime
// molds get theirs when their flows exist, since a lichen's photobiont or a
// slime mold's bacteria are not contaminants there. Admins edit a flow's list
// on mycomap.org; every change is a new version of that flow's list, db-<n>.
// The file says which names the rules treat as contaminants and which they
// never do, and nothing about who changed it.
//
// The rules this package runs (rules 1.4, runDeterministicAnalysis) use every
// contaminant: a hit whose title names one is a contaminant
// (isContaminantName). The never-contaminant list names real targets
// (Trichoderma, Morchella, …) that no contaminant may catch; mycomap.org's
// Error Scan reads it, and it is published with each version so a run's list
// is on record whole. Rules 1.4 do not read it yet.

export const CONTAMINANT_LIST_FORMAT = "mycomap-contaminant-list/1";

/** The validation flows that have a contaminant list. */
export const CONTAMINANT_LIST_FLOWS = ["macrofungi"] as const;
export type ContaminantListFlow = typeof CONTAMINANT_LIST_FLOWS[number];

export function isContaminantListFlow(value: unknown): value is ContaminantListFlow {
  return (CONTAMINANT_LIST_FLOWS as readonly unknown[]).includes(value);
}

export type ContaminantListRank = "genus" | "family" | "order" | "other";
const RANKS: readonly string[] = ["genus", "family", "order", "other"];

export interface ContaminantListFile {
  format: typeof CONTAMINANT_LIST_FORMAT;
  title: string;
  /** The validation flow the list is for. */
  flow: ContaminantListFlow;
  /** db-<n>: the flow's list's version on mycomap.org. */
  version: string;
  /** When that version was made (ISO 8601); null when not known. */
  changedAt: string | null;
  /** The names the rules treat as contaminants. */
  contaminants: Array<{ name: string; rank: ContaminantListRank }>;
  /** Real targets the list must never catch (read by mycomap.org's Error Scan; not yet by the rules). */
  neverContaminants: Array<{ name: string; rank: ContaminantListRank }>;
}

/** One row of the list as mycomap.org keeps it. */
export interface ContaminantListFileEntry {
  name: string;
  list: "contaminant" | "never";
  rank: string;
}

const TITLE: Record<ContaminantListFlow, string> = { macrofungi: "MycoMap macrofungi auto-validation contaminant list" };
const VERSION = /^db-\d+$/;
const NAME = /^[A-Z][A-Za-z-]*( [A-Za-z][A-Za-z.-]*)*$/;

const byName = (a: { name: string }, b: { name: string }) => a.name.toLowerCase().localeCompare(b.name.toLowerCase());

/** The file's name for a version: mycomap_contaminants_macrofungi_db-3.json. */
export function contaminantListFileName(flow: ContaminantListFlow, version: string): string {
  return `mycomap_contaminants_${flow}_${version}.json`;
}

/** The flow and version a file name holds, or null: "mycomap_contaminants_macrofungi_db-3.json" → macrofungi, 3. */
export function contaminantListFileOf(fileName: string): { flow: ContaminantListFlow; number: number } | null {
  const m = /^mycomap_contaminants_([a-z_]+)_db-(\d+)\.json$/.exec(fileName);
  return m && isContaminantListFlow(m[1]) ? { flow: m[1], number: Number(m[2]) } : null;
}

/**
 * The file for one version of the list, exactly as published: names sorted,
 * so the same list always gives the same bytes (and checksum).
 */
export function contaminantListFileText(input: { flow: ContaminantListFlow; version: string; changedAt: string | null; entries: readonly ContaminantListFileEntry[] }): string {
  if (!isContaminantListFlow(input.flow)) throw new Error(`"${input.flow}" is not a validation flow with a contaminant list`);
  if (!VERSION.test(input.version)) throw new Error(`"${input.version}" is not a list version (db-<n>)`);
  const file: ContaminantListFile = {
    format: CONTAMINANT_LIST_FORMAT,
    title: TITLE[input.flow],
    flow: input.flow,
    version: input.version,
    changedAt: input.changedAt,
    contaminants: input.entries
      .filter((e) => e.list === "contaminant")
      .map((e) => ({ name: e.name, rank: (RANKS.includes(e.rank) ? e.rank : "other") as ContaminantListRank }))
      .sort(byName),
    neverContaminants: input.entries
      .filter((e) => e.list === "never")
      .map((e) => ({ name: e.name, rank: (RANKS.includes(e.rank) ? e.rank : "other") as ContaminantListRank }))
      .sort(byName),
  };
  return `${JSON.stringify(file, null, 2)}\n`;
}

/** Reads a contaminant list file; an Error says in words what is wrong with it. */
export function readContaminantListFile(text: string): ContaminantListFile {
  let json: any;
  try {
    json = JSON.parse(text);
  } catch {
    throw new Error("it is not a JSON file");
  }
  if (json?.format !== CONTAMINANT_LIST_FORMAT) throw new Error(`it is not a MycoMap contaminant list (format "${json?.format ?? "none"}", not "${CONTAMINANT_LIST_FORMAT}")`);
  if (!isContaminantListFlow(json.flow)) throw new Error(`its flow "${json.flow ?? "none"}" is not one of ${CONTAMINANT_LIST_FLOWS.join(", ")}`);
  if (typeof json.version !== "string" || !VERSION.test(json.version)) throw new Error(`its version "${json.version}" is not db-<n>`);
  if (json.changedAt !== null && (typeof json.changedAt !== "string" || Number.isNaN(Date.parse(json.changedAt)))) throw new Error(`its changedAt "${json.changedAt}" is not a date`);
  if (!Array.isArray(json.contaminants) || !Array.isArray(json.neverContaminants)) throw new Error("it has no contaminants or neverContaminants list");
  const checked = (e: any, where: string) => {
    if (typeof e?.name !== "string" || !NAME.test(e.name)) throw new Error(`${where} has a name that is not a taxon name: "${e?.name}"`);
    if (!RANKS.includes(e.rank)) throw new Error(`${e.name}'s rank "${e.rank}" is not genus, family, order or other`);
    return e;
  };
  const contaminants = json.contaminants.map((e: any) => {
    checked(e, "contaminants");
    return { name: e.name, rank: e.rank };
  });
  const neverContaminants = json.neverContaminants.map((e: any) => {
    checked(e, "neverContaminants");
    return { name: e.name, rank: e.rank };
  });
  if (contaminants.length === 0) throw new Error("it names no contaminant");
  return { format: CONTAMINANT_LIST_FORMAT, title: typeof json.title === "string" ? json.title : TITLE[json.flow as ContaminantListFlow], flow: json.flow, version: json.version, changedAt: json.changedAt, contaminants, neverContaminants };
}

/** The names the rules check hit titles for: every contaminant. */
export function contaminantListNames(file: ContaminantListFile): string[] {
  return file.contaminants.map((e) => e.name);
}
