import polars as pl

def load(source):
    frame = pl.read_csv(source, infer_schema=False)
    if frame.columns != ["id", "cents"] or frame.is_empty():
        raise ValueError("Expected a nonempty CSV with columns id,cents.")
    frame = frame.with_columns(pl.col("id").str.strip_chars(), pl.col("cents").cast(pl.Int64))
    if frame.null_count().row(0) != (0, 0) or frame["id"].eq("").any() or frame["id"].is_duplicated().any():
        raise ValueError("Each row needs a unique ID and integer cents.")
    return frame

def compare(left, right):
    return (left.join(right, on="id", how="full", coalesce=True, suffix="_import")
            .with_columns(pl.when(pl.col("cents").is_null()).then(pl.lit("only in import"))
                          .when(pl.col("cents_import").is_null()).then(pl.lit("missing from import"))
                          .when(pl.col("cents") != pl.col("cents_import")).then(pl.lit("amount mismatch"))
                          .otherwise(pl.lit("matched")).alias("status"))
            .filter(pl.col("status") != "matched").sort("id"))
