from html import escape


def page(title, intro, body, color="#006b59"):
    return f"""<!doctype html><html lang=en><meta charset=utf-8>
<meta name=viewport content="width=device-width,initial-scale=1"><title>{escape(title)}</title>
<style>
*{{box-sizing:border-box}}body{{font:16px/1.55 system-ui;background:#f1f4f8;color:#182536;margin:auto;max-width:980px;padding:4vw}}
main,section{{background:white;border:1px solid #d9e2ea;border-radius:18px;padding:clamp(14px,3vw,32px);margin-bottom:18px}}
small,h2{{color:{color}}}small{{letter-spacing:2px;font-weight:700}}h1{{font-size:clamp(26px,5vw,44px);margin:.2em 0;letter-spacing:-.04em}}
label{{display:block;margin:12px 0}}input,select,button,a{{font:inherit;max-width:100%;padding:9px;border:1px solid #cad6dc;border-radius:8px}}
button,a{{display:inline-block;background:{color};color:white;padding:10px 16px;cursor:pointer;text-decoration:none;margin:5px 0}}
button:hover,a:hover{{filter:brightness(.82)}}pre{{white-space:pre-wrap}}p,pre,section{{overflow-wrap:anywhere}}iframe{{width:100%;height:320px;border:0}}
</style><main><small>LOCAL WORKSPACE</small><h1>{escape(title)}</h1><p>{intro}</p>{body}</main></html>"""
