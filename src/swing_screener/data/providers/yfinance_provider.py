"""Yfinance market data provider - wraps existing market_data.py logic."""

from __future__ import annotations

from datetime import date, datetime, timedelta, timezone
from pathlib import Path
from typing import Iterator, Optional
import hashlib
import json
import logging
import os
import re
import threading
import uuid
import pandas as pd
import yfinance as yf

from .base import MarketDataCachePolicy, MarketDataProvider
from ..market_data import fetch_ticker_metadata
from swing_screener.data.circuit_breaker import CircuitBreaker, get_breaker
from swing_screener.data.source_health import (
    DataSourceHealth,
    SourceDescriptor,
    ProbeResult,
    record_fallback,
)
from swing_screener.data.providers._probe import ohlcv_canary_probe
from swing_screener.utils import normalize_tickers
from swing_screener.utils.date_helpers import market_today

logger = logging.getLogger(__name__)

# yf.download keeps per-call results in module globals (yfinance.shared._DFS,
# _ERRORS, _TRACEBACKS) and resets them on every call, so two downloads running
# at once in this process corrupt each other. Every yf.download must hold this.
YF_DOWNLOAD_LOCK = threading.Lock()


def _record_breaker_open(breaker: CircuitBreaker) -> None:
    logger.warning(
        "Market data circuit %s opened after %s consecutive failures; "
        "provider calls paused for %ss (last error: %s)",
        breaker.name,
        breaker.failure_threshold,
        int(breaker.cooldown_sec),
        breaker.snapshot()["last_error"],
    )
    record_fallback(
        domain="market_data",
        from_provider=breaker.name,
        reason=(
            f"circuit open after {breaker.failure_threshold} consecutive failures; "
            f"calls paused for {int(breaker.cooldown_sec)}s"
        ),
    )


class YfinanceProvider(MarketDataProvider):
    """
    Yahoo Finance market data provider.

    Self-contained provider with integrated caching logic.
    Fetches OHLCV data from Yahoo Finance and caches to parquet files.
    """

    _THREAD_SAFE_BATCH_SIZE = 20
    _RETRY_CHUNK_SIZE = 10

    def __init__(
        self,
        cache_dir: str = ".cache/market_data",
        auto_adjust: bool = True,
        progress: bool = False,
        same_day_cache_ttl_minutes: float = 480.0,
    ):
        """
        Initialize Yfinance provider.

        Args:
            cache_dir: Directory for parquet cache files
            auto_adjust: Use adjusted prices (default: True)
            progress: Show download progress bar (default: False)
            same_day_cache_ttl_minutes: Max age of a cache file reused for
                requests whose end date is today or later (default: 480)
        """
        self.cache_dir = Path(cache_dir)
        self.auto_adjust = auto_adjust
        self.progress = progress
        self.same_day_cache_ttl_minutes = float(same_day_cache_ttl_minutes)
        self._last_fetch_used_stale_cache = False
        self._breaker = get_breaker("yfinance", on_open=_record_breaker_open)

        # Create cache directory
        self.cache_dir.mkdir(parents=True, exist_ok=True)
        self._configure_yf_tz_cache()

    def _slice_window(
        self,
        frame: Optional[pd.DataFrame],
        start_date: str,
        end_exclusive: str,
    ) -> Optional[pd.DataFrame]:
        """Trim a cached frame (which may cover a wider window) to the request."""
        if (
            frame is None
            or frame.empty
            or not isinstance(frame.index, pd.DatetimeIndex)
        ):
            return frame
        start_ts = pd.Timestamp(start_date, tz=frame.index.tz)
        end_ts = pd.Timestamp(end_exclusive, tz=frame.index.tz)
        return frame.loc[(frame.index >= start_ts) & (frame.index < end_ts)]

    def _ticker_cache_dir(self) -> Path:
        return self.cache_dir / "by_ticker"

    def _cache_interval_token(self, interval: str) -> str:
        token = str(interval or "1d").strip().lower() or "1d"
        return re.sub(r"[^A-Za-z0-9._-]", "_", token)

    def _ticker_cache_path(self, ticker: str, interval: str = "1d") -> Path:
        """Per-ticker parquet path, so universe membership changes never
        invalidate other tickers' cached data."""
        safe = re.sub(r"[^A-Za-z0-9._-]", "_", ticker)
        if safe != ticker:
            safe = f"{safe}__{hashlib.sha1(ticker.encode('utf-8')).hexdigest()[:8]}"
        interval_token = self._cache_interval_token(interval)
        interval_suffix = (
            "" if interval_token == "1d" else f"__interval={interval_token}"
        )
        return (
            self._ticker_cache_dir()
            / f"{safe}__adj={int(self.auto_adjust)}{interval_suffix}.parquet"
        )

    def _ticker_index_path(self) -> Path:
        return self._ticker_cache_dir() / "index.json"

    def _index_key(self, ticker: str, interval: str = "1d") -> str:
        key = f"{ticker}|adj={int(self.auto_adjust)}"
        interval_token = self._cache_interval_token(interval)
        if interval_token != "1d":
            key = f"{key}|interval={interval_token}"
        return key

    def _load_ticker_index(self) -> dict:
        """Coverage index: ticker key -> {start, end} of the cached window."""
        try:
            payload = json.loads(self._ticker_index_path().read_text(encoding="utf-8"))
            return payload if isinstance(payload, dict) else {}
        except (OSError, ValueError):
            return {}

    def _save_ticker_index(self, index: dict) -> None:
        path = self._ticker_index_path()
        tmp = path.with_name(f".{path.name}.tmp-{uuid.uuid4().hex}")
        try:
            path.parent.mkdir(parents=True, exist_ok=True)
            tmp.write_text(json.dumps(index, ensure_ascii=False), encoding="utf-8")
            tmp.replace(path)
        except OSError as exc:
            logger.warning("Failed to persist OHLCV cache index %s: %s", path, exc)
            try:
                tmp.unlink(missing_ok=True)
            except OSError as rm_exc:
                logger.debug("Failed to remove temp cache index %s: %s", tmp, rm_exc)

    def _store_per_ticker_cache(
        self,
        df: pd.DataFrame,
        tickers: list[str],
        start_date: str,
        end_for_coverage: str,
        interval: str = "1d",
    ) -> None:
        """Persist each downloaded ticker's columns to its own parquet and
        extend the coverage window recorded in the index.

        A backfill whose window ends before the cached head leaves the head
        untouched, so the file keeps its previous modification time instead
        of recertifying head freshness it did not verify. Only a download
        reaching (or extending) the head advances file recency.
        """
        if df is None or df.empty or not isinstance(df.columns, pd.MultiIndex):
            return
        self._ticker_cache_dir().mkdir(parents=True, exist_ok=True)
        index = self._load_ticker_index()
        present = set(map(str, df.columns.get_level_values(1)))
        # Exclusive coverage end -> inclusive downloaded window end.
        download_end = (
            date.fromisoformat(end_for_coverage) - timedelta(days=1)
        ).isoformat()
        dirty = False
        for ticker in tickers:
            if ticker not in present:
                continue
            sub = df.loc[:, df.columns.get_level_values(1) == ticker]
            if sub.dropna(how="all").empty:
                continue
            path = self._ticker_cache_path(ticker, interval)
            preserve_ns: tuple[int, int] | None = None
            if path.exists():
                existing = self._read_cached_ohlcv(path, [ticker])
                if existing is not None and not existing.empty:
                    try:
                        old_head = pd.Timestamp(existing.index.max()).date()
                    except (TypeError, ValueError):
                        old_head = None
                    if old_head is not None and download_end < old_head.isoformat():
                        stat = path.stat()
                        preserve_ns = (stat.st_atime_ns, stat.st_mtime_ns)
                    merged = pd.concat([existing, sub])
                    merged = merged.loc[
                        ~merged.index.duplicated(keep="last")
                    ].sort_index()
                    sub = merged
            self._write_cached_ohlcv(path, sub)
            if preserve_ns is not None:
                try:
                    os.utime(path, ns=preserve_ns)
                except OSError as exc:
                    logger.debug(
                        "Failed to preserve cache mtime %s: %s", path, exc
                    )
            key = self._index_key(ticker, interval)
            entry = index.get(key) if isinstance(index.get(key), dict) else {}
            old_start = str(entry.get("start")) if entry.get("start") else None
            old_end = str(entry.get("end")) if entry.get("end") else None
            index[key] = {
                "start": min(start_date, old_start) if old_start else start_date,
                "end": max(end_for_coverage, old_end) if old_end else end_for_coverage,
            }
            dirty = True
        if dirty:
            self._save_ticker_index(index)

    def _configure_yf_tz_cache(self) -> None:
        """Point yfinance timezone cache to a writable project-local directory."""
        if not hasattr(yf, "set_tz_cache_location"):
            return

        tz_cache_dir = self.cache_dir / "yfinance_tz_cache"
        try:
            tz_cache_dir.mkdir(parents=True, exist_ok=True)
            yf.set_tz_cache_location(str(tz_cache_dir))
        except (
            Exception
        ) as exc:  # pragma: no cover - defensive, depends on host FS perms
            logger.warning(
                "Failed to configure yfinance tz cache at %s: %s", tz_cache_dir, exc
            )

    def get_source_health(self) -> DataSourceHealth:
        if self._breaker.state != "closed":
            warnings = ["unofficial_provider", "circuit_open"]
            if self._last_fetch_used_stale_cache:
                warnings.append("stale_cache_fallback")
            return DataSourceHealth(
                provider="yfinance",
                domain="market_data",
                status="failed",
                quality_score=0.0,
                delay_policy="circuit_open",
                warnings=warnings,
            )
        if self._last_fetch_used_stale_cache:
            return DataSourceHealth(
                provider="yfinance",
                domain="market_data",
                status="degraded",
                quality_score=0.45,
                delay_policy="stale_cache_fallback",
                warnings=["unofficial_provider", "stale_cache_fallback"],
            )
        return DataSourceHealth(
            provider="yfinance",
            domain="market_data",
            status="ok",
            quality_score=0.65,
            delay_policy="delayed_or_eod",
            warnings=["unofficial_provider"],
        )

    def _read_cached_ohlcv(
        self, cache_file: Path, tickers: list[str]
    ) -> pd.DataFrame | None:
        """
        Read cached OHLCV parquet defensively.

        If cache is corrupted/invalid, remove it so subsequent reads do not loop forever.
        """
        try:
            cached = pd.read_parquet(cache_file)
            return self._clean_ohlcv(cached, tickers)
        except Exception as exc:
            logger.warning("Invalid OHLCV cache detected at %s: %s", cache_file, exc)
            try:
                cache_file.unlink(missing_ok=True)
            except Exception as remove_exc:
                logger.warning(
                    "Failed to remove invalid OHLCV cache %s: %s",
                    cache_file,
                    remove_exc,
                )
            return None

    def _write_cached_ohlcv(self, cache_file: Path, df: pd.DataFrame) -> None:
        """
        Persist OHLCV cache atomically to avoid partial/corrupted parquet files.
        """
        tmp_file = cache_file.with_name(f".{cache_file.name}.tmp-{uuid.uuid4().hex}")
        try:
            df.to_parquet(tmp_file)
            tmp_file.replace(cache_file)
        except Exception as exc:
            logger.warning("Failed writing OHLCV cache %s: %s", cache_file, exc)
            try:
                tmp_file.unlink(missing_ok=True)
            except Exception as rm_exc:
                logger.debug(
                    "Failed to remove temp OHLCV cache %s: %s", tmp_file, rm_exc
                )

    def _iter_chunks(self, tickers: list[str], size: int) -> Iterator[list[str]]:
        """Yield fixed-size chunks from a ticker list."""
        for i in range(0, len(tickers), size):
            yield tickers[i : i + size]

    def _download_raw(
        self,
        tickers: list[str],
        start_date: str,
        end_date: Optional[str],
        interval: str = "1d",
        threads: Optional[bool] = None,
    ) -> pd.DataFrame:
        """
        Download raw data from yfinance.

        For larger batches, disable yfinance threading to avoid sporadic failures in
        multi-ticker requests.
        """
        use_threads = (
            threads
            if threads is not None
            else len(tickers) <= self._THREAD_SAFE_BATCH_SIZE
        )
        with YF_DOWNLOAD_LOCK:
            return yf.download(
                tickers,
                start=start_date,
                end=end_date,
                interval=interval,
                auto_adjust=self.auto_adjust,
                progress=self.progress,
                group_by="column",
                threads=use_threads,
            )

    def _download_batch(
        self,
        tickers: list[str],
        start_date: str,
        end_date: Optional[str],
        interval: str = "1d",
        threads: Optional[bool] = None,
        empty_is_failure: bool = False,
    ) -> pd.DataFrame:
        """Download and normalize one ticker batch, returning empty frame on failure.

        Every download passes through the provider circuit breaker: while it is
        open no request is sent. An empty multi-ticker result counts as a
        failure (yfinance reports outages as empty frames); an empty
        single-ticker result is inconclusive (the symbol may be delisted)
        unless ``empty_is_failure`` says the provider already looks down.
        """
        if not self._breaker.allow():
            logger.debug(
                "yfinance circuit open; skipped download of %s tickers", len(tickers)
            )
            return pd.DataFrame()
        try:
            df = self._download_raw(
                tickers, start_date, end_date, interval=interval, threads=threads
            )
        except Exception as exc:
            self._breaker.record_failure(f"{type(exc).__name__}: {exc}")
            logger.warning(
                "yfinance download failed for %s tickers (%s): %s",
                len(tickers),
                ",".join(tickers[:5]),
                exc,
            )
            return pd.DataFrame()

        if df is None or df.empty:
            if len(tickers) > 1 or empty_is_failure:
                self._breaker.record_failure(f"empty result for {len(tickers)} tickers")
            else:
                self._breaker.record_neutral()
            return pd.DataFrame()
        self._breaker.record_success()

        try:
            return self._standardize_columns(df, tickers)
        except ValueError as exc:
            logger.warning(
                "Failed to normalize yfinance columns for %s tickers (%s): %s",
                len(tickers),
                ",".join(tickers[:5]),
                exc,
            )
            return pd.DataFrame()

    def _empty_download_message(self) -> str:
        snap = self._breaker.snapshot()
        if snap["state"] != "closed":
            return (
                "Market data unavailable: yfinance paused after repeated failures "
                f"(circuit {snap['state']}, retry after {snap['open_until'] or 'next probe'})."
            )
        return "Download empty. Check tickers or connection."

    def _merge_ohlcv_frames(
        self, base: pd.DataFrame, extra: pd.DataFrame
    ) -> pd.DataFrame:
        """Merge two normalized OHLCV frames and deduplicate overlapping columns."""
        if base is None or base.empty:
            return extra
        if extra is None or extra.empty:
            return base
        merged = pd.concat([base, extra], axis=1)
        merged = merged.loc[:, ~merged.columns.duplicated()]
        return merged.sort_index(axis=1)

    def _missing_close_tickers(self, df: pd.DataFrame, tickers: list[str]) -> list[str]:
        """Return tickers with missing or all-NaN Close series."""
        if df is None or df.empty:
            return list(tickers)
        if "Close" not in df.columns.get_level_values(0):
            return list(tickers)

        close = df["Close"]
        missing: list[str] = []
        for ticker in tickers:
            if ticker not in close.columns:
                missing.append(ticker)
                continue
            if close[ticker].dropna().empty:
                missing.append(ticker)
        return missing

    def _download_sequential(
        self,
        tickers: list[str],
        start_date: str,
        end_date: Optional[str],
        interval: str = "1d",
        empty_is_failure: bool = False,
    ) -> pd.DataFrame:
        """Download tickers one-by-one as a fallback when bulk calls fail."""
        out = pd.DataFrame()
        for ticker in tickers:
            if self._breaker.is_open():
                break
            single = self._download_batch(
                [ticker], start_date, end_date, interval=interval, threads=False,
                empty_is_failure=empty_is_failure,
            )
            out = self._merge_ohlcv_frames(out, single)
        return out

    def _retry_missing_tickers(
        self,
        tickers: list[str],
        start_date: str,
        end_date: Optional[str],
        interval: str = "1d",
    ) -> pd.DataFrame:
        """
        Retry missing tickers in smaller batches, then one-by-one for stubborn symbols.
        """
        out = pd.DataFrame()
        for chunk in self._iter_chunks(tickers, self._RETRY_CHUNK_SIZE):
            if self._breaker.is_open():
                break
            chunk_df = self._download_batch(
                chunk, start_date, end_date, interval=interval, threads=False
            )
            out = self._merge_ohlcv_frames(out, chunk_df)

            still_missing = self._missing_close_tickers(chunk_df, chunk)
            if still_missing:
                out = self._merge_ohlcv_frames(
                    out,
                    self._download_sequential(
                        still_missing, start_date, end_date, interval=interval
                    ),
                )
        return out

    def _standardize_columns(
        self, df: pd.DataFrame, tickers: list[str]
    ) -> pd.DataFrame:
        """Standardize column format to (field, ticker) MultiIndex."""
        if not isinstance(df.columns, pd.MultiIndex):
            t = tickers[0]
            df.columns = pd.MultiIndex.from_product([df.columns, [t]])
            return df

        fields = {"Open", "High", "Low", "Close", "Adj Close", "Volume"}

        lvl0 = set(map(str, df.columns.get_level_values(0).unique()))
        lvl1 = set(map(str, df.columns.get_level_values(1).unique()))

        if lvl0.issubset(fields):
            # (field, ticker)
            return df

        if lvl1.issubset(fields):
            # (ticker, field) -> swap to (field, ticker)
            df.columns = df.columns.swaplevel(0, 1)
            return df.sort_index(axis=1)

        # fallback: try to infer by checking intersection sizes
        if len(lvl0 & fields) > len(lvl1 & fields):
            return df
        if len(lvl1 & fields) > len(lvl0 & fields):
            df.columns = df.columns.swaplevel(0, 1)
            return df.sort_index(axis=1)

        raise ValueError(
            "Unable to infer MultiIndex level order (field, ticker) vs (ticker, field)."
        )

    def _clean_ohlcv(self, df: pd.DataFrame, tickers: list[str]) -> pd.DataFrame:
        """
        Clean and standardize OHLCV data.

        - Keeps only Open/High/Low/Close/Volume
        - Removes rows that are completely NaN
        - Sorts index by date
        - Ensures each ticker has all required columns (fills missing with NaN)
        """
        df = df.copy()
        df = df.sort_index()
        df = df.loc[~df.index.duplicated(keep="last")]

        # Keep only standard OHLCV fields
        keep_fields = ["Open", "High", "Low", "Close", "Volume"]
        existing_fields = [
            f for f in keep_fields if f in df.columns.get_level_values(0)
        ]
        df = df.loc[:, df.columns.get_level_values(0).isin(existing_fields)]

        # Ensure all ticker columns are present
        cols = []
        for f in existing_fields:
            for t in tickers:
                cols.append((f, t))
        df = df.reindex(columns=pd.MultiIndex.from_tuples(cols))

        # Drop rows that are completely NaN
        df = df.dropna(how="all")
        return df

    def _cache_is_fresh(
        self,
        cache_file: Path,
        max_age_sec: Optional[float],
        cache_policy: MarketDataCachePolicy | None = None,
    ) -> bool:
        """A cache file is fresh when no max age applies or its mtime is within it."""
        try:
            modified_at = datetime.fromtimestamp(
                cache_file.stat().st_mtime, tz=timezone.utc
            )
        except OSError:
            return False
        if (
            cache_policy is not None
            and cache_policy.fresh_after_utc is not None
            and modified_at < cache_policy.fresh_after_utc.astimezone(timezone.utc)
        ):
            return False
        if max_age_sec is None:
            return True
        return (
            datetime.now(timezone.utc).timestamp() - modified_at.timestamp()
            <= max_age_sec
        )

    def _fetch_ohlcv_with_config(
        self,
        tickers: list[str],
        start_date: str,
        end_date: Optional[str],
        interval: str = "1d",
        use_cache: bool = True,
        force_refresh: bool = False,
        allow_cache_fallback_on_error: bool = True,
        cache_policy: MarketDataCachePolicy | None = None,
        cache_max_age_sec: Optional[float] = None,
    ) -> pd.DataFrame:
        """
        Internal method to fetch OHLCV with optional None end_date for backward compatibility.

        Caching is per ticker: each symbol satisfied by its cached coverage
        window is served from disk; only the misses are downloaded.
        """
        # Normalize tickers
        tks = normalize_tickers(tickers)

        # Determine actual end date for yfinance call
        actual_end = end_date if end_date else None
        end_for_coverage = end_date or (market_today() + timedelta(days=1)).isoformat()

        cached_frames: list[pd.DataFrame] = []
        stale_fallback: dict[str, Path] = {}
        misses: list[str] = []
        read_cache = use_cache and not force_refresh
        index = (
            self._load_ticker_index()
            if (read_cache or allow_cache_fallback_on_error)
            else {}
        )
        for ticker in tks:
            path = self._ticker_cache_path(ticker, interval)
            entry = index.get(self._index_key(ticker, interval))
            covered = (
                isinstance(entry, dict)
                and str(entry.get("start") or "9999") <= start_date
                and str(entry.get("end") or "0000") >= end_for_coverage
                and path.exists()
            )
            if not covered:
                misses.append(ticker)
                continue
            if not read_cache or not self._cache_is_fresh(
                path, cache_max_age_sec, cache_policy
            ):
                # Covering but unusable directly (cache reads disabled, forced
                # refresh, or past TTL): keep as error fallback only.
                stale_fallback[ticker] = path
                misses.append(ticker)
                continue
            frame = self._slice_window(
                self._read_cached_ohlcv(path, [ticker]), start_date, end_for_coverage
            )
            if frame is None or frame.empty:
                misses.append(ticker)
                continue
            cached_frames.append(frame)

        df = pd.DataFrame()
        if misses:
            # Download from Yahoo Finance (bulk first, then targeted retries)
            df = self._download_batch(misses, start_date, actual_end, interval=interval)

            if (df is None or df.empty) and len(misses) > 1 and not self._breaker.is_open():
                logger.warning(
                    "Bulk yfinance download returned no data for %s tickers; retrying sequentially.",
                    len(misses),
                )
                record_fallback(
                    domain="market_data",
                    from_provider="yfinance",
                    reason="bulk download empty; retrying sequentially",
                    fell_back_to="yfinance-sequential",
                    tickers=list(misses[:20]),
                )
                # The whole batch came back empty: the provider looks down, so
                # empty single-ticker results count towards the breaker.
                df = self._download_sequential(
                    misses, start_date, actual_end, interval=interval,
                    empty_is_failure=True,
                )

            if df is None or df.empty:
                df = pd.DataFrame()
                _pre_stale_len_1 = len(cached_frames)
                _served_stale_tickers_1: list[str] = []
                if allow_cache_fallback_on_error:
                    for ticker, path in stale_fallback.items():
                        frame = self._slice_window(
                            self._read_cached_ohlcv(path, [ticker]),
                            start_date,
                            end_for_coverage,
                        )
                        if frame is not None and not frame.empty:
                            cached_frames.append(frame)
                            _served_stale_tickers_1.append(ticker)
                if len(cached_frames) > _pre_stale_len_1:
                    self._last_fetch_used_stale_cache = True
                    record_fallback(
                        domain="market_data",
                        from_provider="yfinance",
                        reason="serving stale cache after download failure",
                        fell_back_to="stale_cache",
                        tickers=_served_stale_tickers_1[:20],
                    )
                if not cached_frames:
                    raise RuntimeError(self._empty_download_message())
            else:
                missing_tickers = self._missing_close_tickers(df, misses)
                if missing_tickers and len(misses) > 1 and not self._breaker.is_open():
                    logger.warning(
                        "yfinance missing close data for %s/%s tickers; retrying missing symbols.",
                        len(missing_tickers),
                        len(misses),
                    )
                    retry_df = self._retry_missing_tickers(
                        missing_tickers, start_date, actual_end, interval=interval
                    )
                    df = self._merge_ohlcv_frames(df, retry_df)

                    remaining_missing = self._missing_close_tickers(df, misses)
                    if remaining_missing:
                        logger.warning(
                            "yfinance still missing close data for %s tickers after retries (%s).",
                            len(remaining_missing),
                            ",".join(remaining_missing[:10]),
                        )

                # Tickers that still have no data but hold stale cached coverage
                # are better served stale than dropped.
                _pre_stale_len = len(cached_frames)
                _served_stale_tickers: list[str] = []
                if allow_cache_fallback_on_error and stale_fallback:
                    for ticker in self._missing_close_tickers(df, misses):
                        path = stale_fallback.get(ticker)
                        if path is None:
                            continue
                        frame = self._slice_window(
                            self._read_cached_ohlcv(path, [ticker]),
                            start_date,
                            end_for_coverage,
                        )
                        if frame is not None and not frame.empty:
                            cached_frames.append(frame)
                            _served_stale_tickers.append(ticker)
                if len(cached_frames) > _pre_stale_len:
                    self._last_fetch_used_stale_cache = True
                    record_fallback(
                        domain="market_data",
                        from_provider="yfinance",
                        reason="serving stale cache after download failure",
                        fell_back_to="stale_cache",
                        tickers=_served_stale_tickers[:20],
                    )

                if use_cache:
                    self._store_per_ticker_cache(
                        df, misses, start_date, end_for_coverage, interval=interval
                    )

        out = df
        for frame in cached_frames:
            out = self._merge_ohlcv_frames(out, frame)
        out = self._slice_window(out, start_date, end_for_coverage)
        if out is None or out.empty:
            raise RuntimeError(self._empty_download_message())

        result = self._clean_ohlcv(out, tks)
        result.attrs["stale_cache_fallback"] = self._last_fetch_used_stale_cache
        return result

    def fetch_ohlcv(
        self,
        tickers: list[str],
        start_date: str,
        end_date: str,
        interval: str = "1d",
        use_cache: bool = True,
        force_refresh: bool = False,
        allow_cache_fallback_on_error: bool = True,
        cache_policy: MarketDataCachePolicy | None = None,
    ) -> pd.DataFrame:
        """
        Fetch OHLCV data from Yahoo Finance.

        Args:
            tickers: List of ticker symbols
            start_date: Start date in YYYY-MM-DD format
            end_date: End date in YYYY-MM-DD format (inclusive)
            interval: Bar interval (default: "1d", yfinance supports 1m, 2m, 5m, 15m, 30m, 60m, 90m, 1h, 1d, 5d, 1wk, 1mo, 3mo)
            use_cache: Enable caching (default: True)
            force_refresh: Force refresh even if cache exists (default: False)
            allow_cache_fallback_on_error: Use cached data if download fails (default: True)

        Returns:
            DataFrame with MultiIndex columns (field, ticker)

        Raises:
            ValueError: If invalid tickers
            RuntimeError: If download fails

        Note:
            Yfinance's end parameter is exclusive, so we add 1 day to ensure
            end_date is included in the results.
        """
        self._last_fetch_used_stale_cache = False
        # Yfinance end param is exclusive - add 1 day to include end_date.
        request_end = date.fromisoformat(end_date)
        end_date_adjusted = (request_end + timedelta(days=1)).isoformat()
        today = market_today()
        # Historical windows never change, so their cache never expires. For
        # "today/live-edge" requests, reuse the cache only within a short TTL
        # so repeated runs are fast but post-close bars still show up.
        cache_max_age_sec: Optional[float] = None
        if request_end >= today:
            cache_max_age_sec = self.same_day_cache_ttl_minutes * 60.0

        # Delegate to internal method
        return self._fetch_ohlcv_with_config(
            tickers,
            start_date,
            end_date_adjusted,
            interval,
            use_cache,
            force_refresh,
            allow_cache_fallback_on_error,
            cache_max_age_sec=cache_max_age_sec,
            cache_policy=cache_policy,
        )

    def fetch_latest_price(self, ticker: str) -> float:
        """
        Get latest price for a ticker from Yahoo Finance.

        Args:
            ticker: Ticker symbol

        Returns:
            Latest price as float

        Raises:
            ValueError: If invalid ticker
            ConnectionError: If download fails
        """
        try:
            tk = yf.Ticker(ticker)
            info = tk.fast_info
            # Try regularMarketPrice first, then previousClose
            price = getattr(info, "last_price", None)
            if price is None or pd.isna(price):
                # Fallback to previous close
                price = getattr(info, "previous_close", None)
            if price is None or pd.isna(price):
                raise ValueError(f"No price data available for {ticker}")
            return float(price)
        except Exception as e:
            raise ConnectionError(
                f"Failed to fetch latest price for {ticker}: {e}"
            ) from e

    def get_ticker_info(self, ticker: str) -> dict:
        """
        Get ticker metadata from Yahoo Finance.

        Args:
            ticker: Ticker symbol

        Returns:
            Dictionary with metadata (name, sector, industry, market_cap)

        Raises:
            ValueError: If invalid ticker
            ConnectionError: If download fails
        """
        try:
            # Use existing fetch_ticker_metadata for consistency
            df = fetch_ticker_metadata([ticker], use_cache=True)
            row = df.loc[ticker]

            # Get additional info from yfinance Ticker
            tk = yf.Ticker(ticker)
            info = tk.get_info()

            return {
                "name": row.get("name")
                or info.get("shortName")
                or info.get("longName"),
                "sector": info.get("sector"),
                "industry": info.get("industry"),
                "market_cap": info.get("marketCap"),
                "currency": row.get("currency"),
                "exchange": row.get("exchange"),
            }
        except Exception as e:
            raise ConnectionError(
                f"Failed to fetch ticker info for {ticker}: {e}"
            ) from e

    def is_market_open(self) -> bool:
        """
        Check if market is open.

        Returns:
            False (yfinance provides historical data only)

        Note:
            Yfinance is a historical data provider and doesn't provide
            real-time market status. Always returns False.
        """
        return False

    def get_provider_name(self) -> str:
        """
        Get provider name.

        Returns:
            "yfinance"
        """
        return "yfinance"

    @classmethod
    def describe(cls) -> SourceDescriptor:
        return SourceDescriptor(
            id="yfinance",
            display_name="Yahoo Finance",
            domain="market_data",
            role="primary",
            requires=None,
            configured=True,
            probeable=True,
            canary_market="us",
        )

    @classmethod
    def probe(cls, canary: str) -> ProbeResult:
        return ohlcv_canary_probe(cls(), canary, "yfinance")
