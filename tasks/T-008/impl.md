# T-008 — implementation
- `src/swing_screener/settings/io.py`: `_file_signature(path)` → `(st_mtime_ns, st_size, st_ino)` or None;
  `CachedYamlFile` stores `_signature` instead of `_mtime_ns` in `load()` and `save()`.
- `tests/settings/test_io.py`: `test_cached_yaml_file_sees_rewrites_that_share_an_mtime`,
  `test_cached_yaml_file_serves_cache_when_unchanged`.
