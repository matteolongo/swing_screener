# T-008 — Settings YAML cache misses a rewrite within the same mtime tick on Windows (spec)

Approved by the user: "Sì, aggiungi T-008".

## Evidence and root cause
- `tests/settings/test_io.py::test_cached_yaml_file_reloads_when_file_changes` fails 3/3 in isolation on Windows 10
  (passes intermittently inside the full suite): after `save({"alpha": 1})` and an external `dump_yaml_file(...)`,
  `load()` still returns `{"alpha": 1}`.
- `CachedYamlFile.load()` invalidated on `st_mtime_ns` only. NTFS stamps mtime from a coarse clock: measured on this
  machine, two `dump_yaml_file` calls back to back share the same `st_mtime_ns` in **109 of 200** pairs.
- Impact in the app: a settings/strategy YAML rewritten shortly after the last cached read (e.g. two quick saves,
  or a save from another process/worker) can be served stale until the next write.
- `(st_mtime_ns, st_size, st_ino)` collided **0 of 200**: `dump_yaml_file` replaces the file, which gets a new file id.

## Scope
Invalidate on `(st_mtime_ns, st_size, st_ino)`: still one `stat()` per load. No content hash (would re-read the file on
every load, defeating the cache). No sleeps in tests.

## Out of scope
An in-place rewrite by an external editor with identical size within the same clock tick (no file-id change) —
not produced by the app, which always writes via replace.

## Acceptance criteria
1. The failing test passes 10/10 in isolation.
2. New test: 50 save + external rewrite pairs, each reloaded. New test: unchanged file is served from cache (no re-read).
3. New tests fail on the old code; full pytest green.

## Risk
Low (AGENTS.md: bug fix without signal changes; no data provider, results or user data changed).
