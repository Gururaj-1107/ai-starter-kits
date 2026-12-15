import os
from pathlib import Path
import duckdb
from fastapi import FastAPI, UploadFile
from fastapi.responses import HTMLResponse, Response
from layout import page


def dashboard(title, intro, analyze, color):
    app = FastAPI()
    db = duckdb.connect("workspace.duckdb")
    db.execute("CREATE TABLE IF NOT EXISTS latest(id INTEGER PRIMARY KEY, data BLOB)")
    controls = """<form method=post enctype=multipart/form-data>
    <label>CSV file <input type=file name=file accept=".csv"></label>
    <button>Analyze CSV</button> <button formaction="/sample">Load sample</button></form>"""

    def latest():
        row = db.execute("SELECT data FROM latest WHERE id=1").fetchone()
        return row[0] if row else None

    def show(data=None, save=False):
        try:
            result = analyze(data)[0] if data else "<p>Start with the sample or upload your CSV.</p>"
        except (ValueError, OverflowError):
            return HTMLResponse(page(title, intro, controls + "<p role=alert>Invalid CSV. Check the sample format and limits. Previous data retained.</p>", color), 400)
        if save:
            db.execute("INSERT OR REPLACE INTO latest VALUES (1, ?)", [data])
        return HTMLResponse(page(title, intro, controls + result, color))

    app.state.latest = latest
    @app.get("/")
    async def home():
        return show(latest())

    @app.post("/sample")
    async def sample():
        return show(Path("samples/example.csv").read_bytes(), True)

    @app.post("/")
    async def upload(file: UploadFile):
        data = await file.read(256001)
        if not data or len(data)>256000:
            return HTMLResponse("Choose a nonempty CSV under 256 KB. <a href='/'>Return</a>", 400)
        return show(data, True)

    @app.get("/export")
    async def export():
        data = latest()
        if not data:
            return Response(status_code=404)
        return Response(analyze(data)[1], media_type="text/csv",
                        headers={"Content-Disposition":"attachment; filename=results.csv"})
    return app


def run(app, port):
    import uvicorn
    uvicorn.run(app, host="127.0.0.1", port=int(os.getenv("PORT", port)), timeout_graceful_shutdown=3)
