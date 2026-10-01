# DHRISTI synthetic investigation fixtures (Task 4)

> All data in this fixture set is synthetic and created solely for testing,
> demonstration, and evaluation. It does not represent real persons, cases,
> communications, financial activity, or government records.

## Why this exists

Later DHRISTI tasks (FIR/report extraction, entity resolution, temporal
graph construction, NEXUS cross-case analysis, evidence-gap / contradiction
/ next-lead reasoning, and evaluation) all need a corpus where the correct
answer is already known in advance. This dataset provides that corpus,
plus a machine-readable `ground_truth.json` describing exactly which
relationships, aliases, and patterns were deliberately planted — so later
components can be evaluated against a real answer key instead of guesswork.

This task builds **only** the fixture data, the deterministic generator,
and validation logic. It does **not** implement extraction, entity
resolution, graph construction, NEXUS, anomaly detection, GraphRAG, or any
UI, and it does **not** write anything into the production
`pramana.*`/`trinetra.*` database tables. Ground truth is evaluation
metadata, kept entirely separate from the application's real schema.

## Two states: `initial/` and `with_new_evidence/`

`raw/` contains two complete, parallel snapshots of the same synthetic
investigation universe:

```
data/synthetic/raw/initial/            <- STATE A
data/synthetic/raw/with_new_evidence/  <- STATE B
```

They are byte-identical in every file **except** `cctv_events.csv`, where
`with_new_evidence/` contains exactly one additional row (`CCTV-0106` at
the time this README was generated — check `ground_truth.json` for the
current id, since it shifts if the corpus is regenerated with different
volumes). That one row places `PER-017` (the person who uses `PHONE-012`)
together with `VEH-009` at a specific place and time — the new evidence
that fills the planted gap between `PHONE-012` and `VEH-009`.

This lets a later task load both states and demonstrate, concretely, what
changed and why — not just that "more data" exists. See
`ground_truth.json`'s `evidence_gap_and_fill` key for the exact before/after
description, and `scripts/synthetic_data_lib.py::diff_states()` for the
programmatic diff both states are checked against.

## Identifier conventions

Stable, deterministic IDs — never random UUIDs — so tests and evaluation
can reference specific entities by name:

| Prefix | Meaning |
|---|---|
| `CASE-1xx` | Case |
| `PER-0xx` | Person |
| `PHONE-0xx` | Phone |
| `VEH-0xx` | Vehicle |
| `LOC-0xx` | Location |
| `ACC-0xx` | Financial account |
| `FIR-0xx` | FIR / report |
| `CDR-0xxx` | Call-detail record |
| `TXN-0xxx` | Financial transaction |
| `CCTV-0xxx` | CCTV event |
| `STMT-0xx` | Statement |

## Planted ground-truth scenarios

All described precisely, with real entity/record IDs, in
`ground_truth/ground_truth.json`. Summary:

- **Alias / surface forms** — `PER-017` ("Ravi Kumar") appears in FIR
  narratives as "Ravi Kumar", "R. Kumar", and "Ravi K."
- **Same name, different entity** — `PER-021` and `PER-028` are both named
  "Arun Sharma" but are deliberately distinct people (different DOB,
  different home location). Ground truth explicitly marks them as
  non-mergeable.
- **Bridge entity** — `PHONE-015` is the only phone outside the two
  planted clusters that touches both clusters. No other phone has a
  direct cluster_a<->cluster_b call, and no other phone touches cluster_a
  in one call and cluster_b in a different call — background traffic is
  constrained so a non-bridge phone may reach at most one of the two
  clusters.
- **Cross-case vehicle (NEXUS signal)** — `VEH-009` appears in both
  `CASE-101` and `CASE-103`, in distinct CCTV events, not a duplicated row.
- **Planted temporal pattern** — `PHONE-012` places five calls within a
  12-minute late-night window (`synthetic_unusual_sequence` — never
  described as evidence of wrongdoing).
- **Planted financial pattern** — a transfer chain
  `ACC-004 → ACC-011 → ACC-017`.
- **Contradiction** — two CCTV records place `VEH-009` at the same
  timestamp but at two different locations. Both records are kept; neither
  is silently corrected.
- **Evidence gap and fill** — see "Two states" above.

## Regenerating the corpus

From the repository root:

```bash
python scripts/generate_synthetic_data.py            # (re)generate all fixtures
python scripts/generate_synthetic_data.py --validate  # check referential integrity + every planted scenario
python scripts/generate_synthetic_data.py --check     # confirm regeneration is byte-identical (determinism)
```

The generator uses a fixed seed and pure Python standard library only (no
Faker, no network access, no database). Running it twice produces
byte-identical output.

## How later tasks should consume these fixtures

- FIR/report extraction: read `raw/*/fir_reports.csv` and the matching
  `.txt` files under `raw/*/fir_reports/`.
- Structured ingestion (CDR, financial, CCTV): read the corresponding CSVs
  directly — column names are documented in
  `scripts/synthetic_data_lib.py`'s `_CSV_COLUMNS`.
- Evaluation: compare extraction/resolution/graph output against
  `ground_truth/ground_truth.json` for each planted scenario.
- Do **not** insert this data into the live `pramana`/`trinetra` schemas
  as if it were real application data — it is fixture/test data, consumed
  by pipelines, not by the production API.

This dataset is for **development, testing, demonstration, and evaluation
only.**
