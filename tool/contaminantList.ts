// The contaminant list a run uses: the macrofungi flow's, since the tool runs
// the macrofungi rules. mycomap.org keeps the list (admins edit it; each change
// is a new version, db-<n>) and publishes each version as a
// file, which `init` downloads with the databases (src/contaminantListFile.ts
// says what is in it). A run uses, first that found:
//
//   1. a file named with --contaminant-list (e.g. an older version, to repeat
//      a published run: https://mycomap.org/api/downloads/contaminant-list/macrofungi/db-2.json);
//   2. the newest one init downloaded into the data folder;
//   3. the copy built into this release (contaminantListBuiltIn.ts), taken
//      from mycomap.org before the release.
//
// The run's stamp says which version it used and where it came from, and
// results.csv and records.csv carry the version in their contaminant_list column.
import fs from "node:fs";
import path from "node:path";
import { readContaminantListFile, contaminantListNames, type ContaminantListFile, type ContaminantListFlow } from "../src/contaminantListFile";
import { BUILT_IN_CONTAMINANT_LIST } from "./contaminantListBuiltIn";
import { InputError } from "./fasta";

export type ContaminantListSource = "downloaded by init" | "named with --contaminant-list" | "built into this release";

/** What a run's stamp says about its contaminant list. */
export interface ContaminantListStamp {
  flow: ContaminantListFlow;
  version: string;
  changedAt: string | null;
  source: ContaminantListSource;
  /** The file's name; null for the built-in copy. */
  file: string | null;
  /** The names the rules checked each hit's title for. */
  names: string[];
}

function used(list: ContaminantListFile, source: ContaminantListSource, file: string | null): ContaminantListStamp {
  if (list.flow !== "macrofungi") throw new Error(`it is the ${list.flow} list, and the tool runs the macrofungi rules`);
  return { flow: list.flow, version: list.version, changedAt: list.changedAt, source, file, names: contaminantListNames(list) };
}

/** The copy built into this release. */
export function builtInContaminantList(): ContaminantListStamp {
  return used(readContaminantListFile(BUILT_IN_CONTAMINANT_LIST), "built into this release", null);
}

/** How results name a list: "macrofungi db-3". */
export function contaminantListLabel(list: Pick<ContaminantListStamp, "flow" | "version"> | undefined): string | null {
  return list ? `${list.flow ?? "macrofungi"} ${list.version}` : null;
}

/** A list file, read and checked; an InputError says what is wrong in words. */
export function contaminantListFromFile(file: string, source: ContaminantListSource): ContaminantListStamp {
  let text: string;
  try {
    text = fs.readFileSync(file, "utf8");
  } catch (error) {
    throw new InputError(`The contaminant list ${file} could not be read: ${(error as Error).message}`);
  }
  try {
    return used(readContaminantListFile(text), source, path.basename(file));
  } catch (error) {
    const fix = source === "downloaded by init" ? "Run mycomap-validation init again to download it afresh." : "Download one from https://mycomap.org/api/downloads/contaminant-list/macrofungi.json.";
    throw new InputError(`${path.basename(file)} is not a contaminant list a run can use: ${(error as Error).message}. ${fix}`);
  }
}

/** The list for a run: the named file, else the one init downloaded, else the built-in copy. */
export function chooseContaminantList(downloaded: string | null, named: string | null): ContaminantListStamp {
  if (named) {
    if (!fs.existsSync(named)) throw new InputError(`There is no contaminant list ${named}.`);
    return contaminantListFromFile(named, "named with --contaminant-list");
  }
  if (downloaded) return contaminantListFromFile(downloaded, "downloaded by init");
  return builtInContaminantList();
}
