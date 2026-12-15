import csv
from io import BytesIO, StringIO
import pandas as pd
import plotly.graph_objects as go
from sklearn.linear_model import LinearRegression
from sklearn.metrics import mean_absolute_error
from dashboard import dashboard, run


def analyze(data):
    if any(len(row)!=2 for row in csv.reader(StringIO(data.decode('utf-8-sig')))):
        raise ValueError
    frame = pd.read_csv(BytesIO(data), index_col=False)
    if list(frame) != ["date", "units"] or not 21 <= len(frame) <= 3650:
        raise ValueError
    dates = pd.to_datetime(frame.date, format="%Y-%m-%d")
    if dates.isna().any() or not dates.diff().iloc[1:].eq(pd.Timedelta(days=1)).all():
        raise ValueError
    units = pd.to_numeric(frame.units)
    if not units.between(0, 1000000).all() or (units % 1).any():
        raise ValueError
    n = len(frame)
    model = LinearRegression()
    x = [[i] for i in range(n+7)]
    model.fit(x[:n-7], units[:-7])
    score = mean_absolute_error(units[-7:], model.predict(x[n-7:n]).clip(0))
    baseline = mean_absolute_error(units[-7:], units[-14:-7])
    model.fit(x[:n], units)
    future = pd.date_range(dates.iloc[-1], periods=8)[1:]
    predicted = model.predict(x[n:]).clip(0).round(1)
    fig = go.Figure()
    fig.add_scatter(x=dates, y=units, name="Sales", line_color="#156559")
    fig.add_scatter(x=future, y=predicted, name="Forecast", line_color="#d15a27")
    fig.update_layout(height=300, margin=dict(t=16,b=32,l=42,r=12), legend=dict(orientation="h"))
    report = f"""<h2>Next 7 days</h2><p>{predicted.sum():.1f} units predicted</p>
    Holdout MAE in units · Linear trend {score:.2f} · Previous week {baseline:.2f}"""
    return (report + fig.to_html(full_html=False, config={"displayModeBar": False})
            + '<a href="/export">Download forecast</a>',
            pd.DataFrame({"date":future,"forecast":predicted}).to_csv(index=False))


if __name__ == "__main__":
    run(dashboard("DemandLens", "One product per file · 21–3650 consecutive days · date,units · up to 1 million units per day. Upload replaces local history.", analyze, "#006b59"), 5051)
