import os
from io import BytesIO
from flask import Flask, request, send_file
from PIL import Image
from pypdf import PdfReader, PdfWriter
from reportlab.pdfgen.canvas import Canvas
from layout import page

app = Flask(__name__)
app.config.update(MAX_CONTENT_LENGTH=8000000, MAX_FORM_PARTS=16)
Image.MAX_IMAGE_PIXELS = 12000000
intro = "Up to 8 files · 8 MB total · 80 pages · PNG or JPEG up to 12 MP. No saved archive. Use trusted files only."
form = """<form method=post enctype=multipart/form-data>
<label>Documents <input type=file name=docs accept=".pdf,.png,.jpg,.jpeg" multiple></label>
<label>Action <select name=action><option>Preview</option><option>Build PDF</option><option>Extract text</option></select></label>
<label>Page order across files <input name=order placeholder="All pages or 3,1,2"></label>
<label>Clockwise rotation <select name=angle><option>0</option><option>90</option><option>180</option><option>270</option></select></label>
<button>Process files</button> <button formaction="/sample">Load sample</button></form>"""


def sample():
    buf = BytesIO()
    canvas = Canvas(buf)
    canvas.setTitle("Studio notes")
    for text in ["Design brief", "Delivery checklist"]:
        canvas.drawString(50,720,text)
        canvas.showPage()
    canvas.save()
    return buf.getvalue()


def process(files, action, order, angle):
    if not 1 <= len(files) <= 8 or angle not in (0,90,180,270):
        raise ValueError
    pages, info = [], []
    for data in files:
        if not data.startswith(b"%PDF"):
            with Image.open(BytesIO(data), formats=["JPEG","PNG"]) as im:
                if im.width*im.height > 12000000:
                    raise ValueError
                buf = BytesIO()
                im.convert("RGB").save(buf,"PDF")
                data = buf.getvalue()
        reader = PdfReader(BytesIO(data), strict=True)
        if reader.is_encrypted or not 1 <= len(reader.pages) <= 80-len(pages):
            raise ValueError
        pages.extend(reader.pages)
        info.append(f"{(reader.metadata or {}).get('/Title') or 'Untitled'} · {len(reader.pages)} pages")
    if action == "Preview":
        return "\n".join(info), None
    ids = [int(s)-1 for s in order.split(",")] if order.strip() else list(range(len(pages)))
    if len(ids)>80 or any(i<0 or i>=len(pages) for i in ids):
        raise ValueError
    if action == "Extract text":
        return "\n".join(pages[i].extract_text() for i in ids).encode(), "notes.txt"
    if action != "Build PDF":
        raise ValueError
    writer = PdfWriter()
    for i in ids:
        writer.add_page(pages[i]).rotate(angle)
    out = BytesIO()
    writer.write(out)
    return out.getvalue(), "bundle.pdf"


@app.get("/")
def home():
    return page("DocumentForge",intro,form,"#984023")


@app.post("/")
@app.post("/sample")
def upload():
    from html import escape
    try:
        files = [sample()] if request.path=="/sample" else [f.read() for f in request.files.getlist("docs")]
        data, name = process(files,request.form["action"],request.form["order"],int(request.form["angle"]))
    except Exception:
        return page("DocumentForge",intro,form+"<p role=alert>Check file types, limits and page numbers. Encrypted PDFs are unsupported.</p>"),400
    if name:
        return send_file(BytesIO(data),download_name=name,as_attachment=True)
    return page("DocumentForge",intro,form+"<h2>Document preview</h2><pre>"+escape(data)+"</pre>","#984023")


if __name__ == "__main__":
    app.run(port=int(os.getenv("PORT",5053)))
