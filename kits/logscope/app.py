import streamlit as st
from analysis import SAMPLE, parse, patterns
from polars.exceptions import PolarsError

st.set_page_config(page_title="LogScope", layout="wide")
st.title("LogScope")
st.caption("Group recurring incidents across services. Use redacted CSV files only.")
st.download_button("Example CSV", SAMPLE, "example.csv")
upload = st.file_uploader("Logs up to 2 MB", type="csv")
try:
    logs = parse(upload.getvalue() if upload else SAMPLE)
except (ValueError, PolarsError):
    st.error("Check the example for timestamp format, severity and column order. No missing fields allowed.")
    st.stop()
levels = st.multiselect("Severity", ["ERROR", "WARN", "INFO"], ["ERROR", "WARN"])
service = st.selectbox("Service", [None, *sorted(logs["service"].unique())], format_func=lambda v: v or "All services")
if service:
    logs = logs.filter(logs["service"] == service)
report = patterns(logs, levels)
a,b = st.columns(2)
a.metric("Events", report["events"].sum())
b.metric("Patterns", report.height)
st.dataframe(report, hide_index=True)
st.download_button("Download patterns", report.write_json(), "patterns.json", "application/json")
