from io import BytesIO
import polars as pl
import streamlit as st
from reconcile import compare, load

st.title("Import reconciliation")
st.write("Compare transaction IDs and integer amounts in cents. Sample ledgers are loaded below.")
left = st.file_uploader("Reference ledger", type="csv")
right = st.file_uploader("Import batch", type="csv")
try:
    report = compare(load(left or "ledger.csv"), load(right or "import.csv"))
except (ValueError, pl.exceptions.PolarsError) as error:
    st.error(str(error))
else:
    st.dataframe(report)
    buffer = BytesIO()
    report.write_parquet(buffer)
    st.download_button("Download discrepancies", buffer.getvalue(), "discrepancies.parquet")
