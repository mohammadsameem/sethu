# Indian scheme catalog

## Coverage and attribution

The [local snapshot](myscheme.jsonl) is adapted from **SmartDuke Technologies · [schemefit.com](https://schemefit.com)**, [Indian Government Schemes Dataset 2026](https://huggingface.co/datasets/smartduketech/indian-government-schemes-2025/tree/a1bbf7b20778f4e82ed35e09b187bf4fd86a1a29), published under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). The code license is separate from this data license.

The original scheme descriptions come from [myScheme](https://www.myscheme.gov.in/), Digital India Corporation, Ministry of Electronics and Information Technology, Government of India. See the [portal copyright policy](https://www.myscheme.gov.in/copyright-policy). The snapshot was collected on **5 July 2026**. Sethu is independent of the portal and dataset publisher.

The importer uses the English scheme name, issuing region, category, ministry or department, description, eligibility text, benefits, document requirements, application steps and myScheme identifier. It standardizes whitespace and headings, formats simple document lists as checklists and omits empty sections. It skips extracted personal eligibility flags and separate application URLs. The official record link is built from a validated portal slug.

| Source | Entries |
| --- | ---: |
| Source rows | 4,693 |
| After consolidating one duplicate | 4,692 |
| Additional Sethu guides | 3 |
| Total shown in Sethu | 4,695 |

- The two GBPUAT undergraduate fee waiver listings `free-ug-students-only` and `freeship-ug-students-only` describe the same benefit. The latter has a clearer list of benefits.
- Sethu keeps the existing Markdown summaries for PM-KISAN, PM-JAY and Ujjwala to preserve saved IDs, checklist labels and conversation links. The other three original guides cover the National Scholarship Portal, PMAY as a whole and Sukanya Samriddhi Yojana.
- Four source rows had no detail text. The [ESDP](schemes/esdp.md), [Diu marriage assistance](schemes/fafmftcwd.md), [individual VISVAS](schemes/visvasi.md) and [VPBY](schemes/vpby.md) guides cite their own government sources. The Diu guide covers that district only.
- The final library includes 687 central entries and 4,008 state and union territory entries. Some records describe components, general information or older programmes. A listing does not imply that enrolment is open. Regional labels identify the administration in the snapshot. The catalog cannot establish individual eligibility or complete coverage of all active schemes.

## Rebuild the pinned snapshot

The checked-in file works offline. To reproduce it from the source CSV, run these commands in the project root after `npm ci`.

```sh
npm run import:schemes
npm test
```

An existing copy of the same CSV works with `npm run import:schemes -- path/to/Schemes.csv`. The [importer](../scripts/import-schemes.ts) checks the SHA-256 digest before parsing, verifies the date, URL patterns, counts and uniqueness, then writes one JSON object per line. The app reads this file at runtime. Restart the local server after changes.

Before importing a newer release, review its license, fields and coverage. Update the revision and checksum in the importer, the snapshot date in [shared.ts](../src/shared.ts), the duplicate mapping, local overrides, tests and counts. Check that bookmarks still resolve to the same schemes. Review differences in benefits and application windows against the linked government sources.
