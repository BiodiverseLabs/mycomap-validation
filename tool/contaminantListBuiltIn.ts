// The contaminant list built into this release: a copy of mycomap.org's
// macrofungi list (db-3), used by a run only when init has not downloaded one.
// Written by tool/release/contaminantList.ts before each release: do not edit
// it by hand (pnpm --filter @workspace/validation-engine contaminant-list).
export const BUILT_IN_CONTAMINANT_LIST = `{
  "format": "mycomap-contaminant-list/1",
  "title": "MycoMap macrofungi auto-validation contaminant list",
  "flow": "macrofungi",
  "version": "db-3",
  "changedAt": "2026-12-10T04:58:16.132Z",
  "contaminants": [
    {
      "name": "Alternaria",
      "rank": "genus"
    },
    {
      "name": "Aspergillus",
      "rank": "genus"
    },
    {
      "name": "Aureobasidium",
      "rank": "genus"
    },
    {
      "name": "Botrytis",
      "rank": "genus"
    },
    {
      "name": "Candida",
      "rank": "genus"
    },
    {
      "name": "Cercomonas",
      "rank": "genus"
    },
    {
      "name": "Cladosporium",
      "rank": "genus"
    },
    {
      "name": "Epicoccum",
      "rank": "genus"
    },
    {
      "name": "Fusarium",
      "rank": "genus"
    },
    {
      "name": "Kodamaea",
      "rank": "genus"
    },
    {
      "name": "Mortierella",
      "rank": "genus"
    },
    {
      "name": "Mortierellales",
      "rank": "order"
    },
    {
      "name": "Mucor",
      "rank": "genus"
    },
    {
      "name": "Penicillium",
      "rank": "genus"
    },
    {
      "name": "Pleosporaceae",
      "rank": "family"
    },
    {
      "name": "Pleosporales",
      "rank": "order"
    },
    {
      "name": "Saccharomycetaceae",
      "rank": "family"
    },
    {
      "name": "Saccharomycetales",
      "rank": "order"
    },
    {
      "name": "Verticillium",
      "rank": "genus"
    },
    {
      "name": "Wallemia",
      "rank": "genus"
    }
  ],
  "neverContaminants": [
    {
      "name": "Hypocreaceae",
      "rank": "family"
    },
    {
      "name": "Hypomyces",
      "rank": "genus"
    },
    {
      "name": "Morchella",
      "rank": "genus"
    },
    {
      "name": "Peziza",
      "rank": "genus"
    },
    {
      "name": "Schizophyllum",
      "rank": "genus"
    },
    {
      "name": "Trichoderma",
      "rank": "genus"
    }
  ]
}
`;
