// Before a release: copies mycomap.org's macrofungi contaminant list into the tool, as
// the list a run uses when init has not downloaded one
// (tool/contaminantListBuiltIn.ts).
//
//   pnpm --filter @workspace/validation-engine contaminant-list
//
// It reads https://mycomap.org/api/downloads/contaminant-list/macrofungi.json (or the
// address given with --from), checks it is a list the tool can read, and
// writes it in. Commit the change with the release.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { readContaminantListFile } from "../../src/contaminantListFile";

export const LATEST_CONTAMINANT_LIST = "https://mycomap.org/api/downloads/contaminant-list/macrofungi.json";
export const BUILT_IN_FILE = fileURLToPath(new URL("../contaminantListBuiltIn.ts", import.meta.url));

/** The built-in module for a list file: the file's text, as it was published. */
export function builtInModuleText(fileText: string): string {
  const list = readContaminantListFile(fileText);
  if (list.flow !== "macrofungi") throw new Error(`it is the ${list.flow} list, not the macrofungi one`);
  // A template literal holds the JSON as it is; a name can hold neither ` nor ${ (readContaminantListFile checks names).
  if (fileText.includes("`") || fileText.includes("${")) throw new Error("the list holds characters the built-in copy cannot");
  return [
    "// The contaminant list built into this release: a copy of mycomap.org's",
    `// macrofungi list (${list.version}), used by a run only when init has not downloaded one.`,
    "// Written by tool/release/contaminantList.ts before each release: do not edit",
    "// it by hand (pnpm --filter @workspace/validation-engine contaminant-list).",
    `export const BUILT_IN_CONTAMINANT_LIST = \`${fileText.endsWith("\n") ? fileText : `${fileText}\n`}\`;`,
    "",
  ].join("\n");
}

export async function refreshBuiltInList(opts: { from?: string; fetch?: typeof fetch; write?: (file: string, text: string) => void } = {}): Promise<string> {
  const url = opts.from ?? LATEST_CONTAMINANT_LIST;
  const response = await (opts.fetch ?? fetch)(url, { headers: { Accept: "application/json" } });
  if (!response.ok) throw new Error(`${url} answered ${response.status}`);
  const text = await response.text();
  const module = builtInModuleText(text);
  (opts.write ?? ((f, t) => fs.writeFileSync(f, t)))(BUILT_IN_FILE, module);
  return readContaminantListFile(text).version;
}

const invoked = !!process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (invoked) {
  const at = process.argv.indexOf("--from");
  refreshBuiltInList({ from: at >= 0 ? process.argv[at + 1] : undefined })
    .then((version) => console.log(`The built-in contaminant list is now ${version} (${BUILT_IN_FILE}). Commit it with the release.`))
    .catch((error) => { console.error(`Nothing changed: ${(error as Error).message}`); process.exitCode = 1; });
}
