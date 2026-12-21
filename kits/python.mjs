const make=(id,name,port,stack,domain,workflow,description,design,sample,tasks)=>({
  id,name,port,stack:'Python / '+stack,domain,workflow,description,design,sample,
  genre:id==='route'?'Operations':'Data & Reporting', keywords:({route:'fleet optimization delivery vehicles routing ',demand:'forecast sales inventory prediction ',forge:'PDF pages split merge '}[id]||'')+(domain+' '+workflow+' '+stack).toLowerCase(),
  runtime:'Python 3.13',storage:id==='forge'?'memory only':'workspace.duckdb',
  files:['app.py','layout.py','requirements.txt','tests/__init__.py','tests/test_app.py',
    ...(id==='forge'?['samples/create.py']:['dashboard.py','samples/example.csv'])],
  test:'python -m unittest -v',run:'python app.py',
  tasks:tasks.map(([title,check])=>[title,check,'app.py, tests/test_app.py'])
});
export const pythonKits=[
 make('demand','DemandLens',5051,'FastAPI / Pandas / scikit-learn / DuckDB / Plotly','Retail analytics','Demand forecasting',
 'Forecast seven days of sales, compare trend and seasonal errors and download predictions.',
 'Use samples/example.csv. The final week is held out for evaluation before refitting. Keep one daily series per upload.',
 'Load sample. Check the seven-day chart and export seven rows starting 2026-02-12.',[
 ['Add rolling evaluation','Compare three non-overlapping weekly holdouts without training on future dates.'],
 ['Offer a seasonal forecast','Repeat the last week in date order and label the selected model in exports.'],
 ['Show forecast residuals','Display signed errors for all seven held-out days.']]),
 make('route','RouteWise',5052,'FastAPI / OR-Tools / Folium / DuckDB','Logistics','Delivery route optimization',
 'Assign deliveries to two vehicles, compare distances and export stops in order.',
 'Use samples/example.csv. Stop zero is the depot. Each vehicle carries ten units. The solver uses geographic distance, not roads. The optional map loads external scripts and tiles. Use synthetic locations.',
 'Load sample. Verify no unassigned stops and both vehicles return to zero.',[
 ['Support three vehicles','Include the third route in the chart, map and CSV without exceeding capacity.'],
 ['Explain missed stops','Show load and remaining vehicle capacities for each unassigned stop.'],
 ['Add route totals','Show kilometres per vehicle and verify the sum before rounding.']]),
 make('forge','DocumentForge',5053,'Flask / pypdf / Pillow / ReportLab','Document processing','PDF merge split rotate images',
 'Preview PDF metadata, reorder pages, combine images and PDFs, or extract embedded text.',
 'Run python samples/create.py for demo.pdf. Use trusted files only. No OCR or disk archive. Select a subset to split a document. Limits are 8 files, 8 MB, 12 MP per image and 80 pages.',
 'Load sample. Preview two pages, choose Build PDF and enter 2,1 to reverse them.',[
 ['Allow page ranges','Accept 2-4,1 in order and reject reversed or out-of-bounds ranges.'],
 ['Add page numbers','Number output pages after reordering without changing input files.'],
 ['Export individual pages','Return one numbered PDF per selected page inside a ZIP.']])
];
