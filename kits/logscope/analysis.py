import polars as pl
from io import BytesIO

SAMPLE = b"""time,level,service,message
2026-01-02T10:10:01,ERROR,orders,Timeout
2026-01-02T10:10:02,INFO,orders,Ready
2026-01-02T10:11:00,ERROR,orders,Timeout
2026-01-02T10:12:03,WARN,cache,Retry
"""


def parse(raw):
    if not raw or len(raw) > 2_000_000:
        raise ValueError("Choose a nonempty CSV under 2 MB")
    df = pl.read_csv(BytesIO(raw), infer_schema=False)
    if df.columns != ["time", "level", "service", "message"] or not df.height:
        raise ValueError("Expected time,level,service,message with at least one record")
    df = df.with_columns(pl.all().str.strip_chars())
    if any(df.null_count().row(0)) or df.filter(pl.any_horizontal(pl.all() == "")).height:
        raise ValueError("Complete each field")
    if not df["level"].is_in(["ERROR", "WARN", "INFO"]).all():
        raise ValueError("Use ERROR, WARN or INFO")
    return df.with_columns(pl.col("time").str.strptime(pl.Datetime, "%Y-%m-%dT%H:%M:%S"))


def patterns(df, levels):
    return (df.filter(pl.col("level").is_in(levels))
            .group_by("level", "service", "message")
            .agg(pl.len().alias("events"), pl.col("time").max().alias("last_seen"))
            .sort(["events", "last_seen"], descending=True))
