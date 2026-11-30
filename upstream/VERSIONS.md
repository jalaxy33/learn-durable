# README sources

Snapshots downloaded 2026-11-30.

| File | Source | What it is |
|---|---|---|
| `pi-durable-README.v1.7.0.md` | tag `v1.7.0` (2026-11-27) | matches npm `@earendil-works/pi-durable@1.7.0`; current reference |
| `pi-durable-README.main.md` | `main` @ 2026-11-30 | identical to `v1.7.0` at this time; kept to track main |
| `pi-durable-README.v1.6.1.md` | tag `v1.6.1` (2026-11-25) | earlier release, kept for the diff |
| `pi-durable-README.v1.6.0.md` | tag `v1.6.0` (2026-11-20) | earlier release, kept for the diff |

## 1.6.1 → 1.7.0

**durable has no changes.** The CHANGELOG's `1.7.0` section is empty, and the README is
byte-identical to `v1.6.1` (same 100,019 characters, same 48 examples; the examples are
unchanged too). The release bumps the version in step with Pi and moves the dependency to
`@earendil-works/chord@1.7.0`.

`@earendil-works/chord@1.7.0` does have breaking changes, all outside what this project's
material touches:

1. Remote contracts lost variants: `grantable(...)` members plus `flags`, served with `admit`
   that allows with `allow({ granted, ...data })`.
2. A named query's argument schema is JSON only: a `bytes()` leaf is refused at declaration,
   and non-strict-JSON arguments are refused `invalid/args`.
3. `openStore()` / `importStore()` resolve with `ChordStore` (was the `Store` interface).
4. A link's `bound` entry carries `granted` instead of `variant`; remote contract fingerprints
   changed.
5. `SyncFileSystem` gained `flushFile()`; `useVariant`/`TuiScope.variant` are now
   `useLive`/`TuiScope.live`.
6. Added `self.follow(over, attach)` for following a changing source.

Our only Chord-facing example (35) uses `local`, `defineTable`, `defineFacet`, `self.table/tx/open`
and `store.export/lastSeq`; it does not annotate the store type, so it still compiles. All 36
lab examples pass on 1.7.0.

## 1.6.0 → 1.6.1

The tagged-union cleanup that was "Unreleased" on main became 1.6.1. v1.6.0 and
v1.6.1 are 1154 lines each with 10 diff hunks. Every difference is the shape of a
return value; no mechanism changed.

1. Parks: `{ sleep: {...} }` / `{ wait: {...} }` -> `{ kind: "sleep", ... }` / `{ kind: "wait", ... }`
2. `SignalState`: `{ value }` / `{ expired: true }` -> `{ kind: "value", value }` / `{ kind: "expired" }`
3. `onYield` result: `{ continue }` -> `{ kind: "continue", continue }`
4. `submit(tx, draft)` -> `admit(tx, draft)` (transaction form only; `submit(draft, context)` unchanged)
5. `beforeCompact` results: `{ decline: true }` / `{ summary }` -> `{ kind: "decline" }` / `{ kind: "summary", summary }`
6. `Wrap`: tagged with `kind: "tool" | "section"`
7. `Storage.commit()` `CommitResult`: tagged `stored` / `refused`
8. `handle.submit(tx, draft)` -> `handle.admit(tx, draft)` in the afterRun hook notes

Two unrelated fixes ship with 1.6.1: `NodeExecutionEnv` finds Git for Windows
through `git.exe` on `PATH` instead of falling back to the WSL `bash.exe`, and the
Node environment's text line reader no longer rescans an unfinished line after
every read (long lines were quadratic).
