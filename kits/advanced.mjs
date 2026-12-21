export const advancedKits = [
  {
    id:'booking',example:'2027-04-12 / SITE-42 / Reserved',name:'Inspection Booking Desk',stack:'Java / Spring Boot / PostgreSQL',genre:'Operations',domain:'Inspections',workflow:'Daily reservations',keywords:'inspection booking scheduling inspector reserve appointments',
    description:'Reserve inspection days, resolve booking conflicts and reopen cancelled slots.',runtime:'JDK 17, Maven 3.9 and Docker Compose',port:8085,storage:'inspections Docker volume',
    files:['pom.xml','compose.yaml','src/main/java/desk/Desk.java','src/main/resources/schema.sql','src/main/resources/application.properties','src/main/resources/static/index.html'],
    test:'docker compose up -d --wait\nmvn package',run:'mvn spring-boot:run',
    sample:'Reserve a day with reference SITE-42. A second reservation on that day should conflict. Cancel and reserve again. Stop PostgreSQL with docker compose down when finished.',
    design:'A PostgreSQL primary key enforces one booking per day across concurrent requests. The Spring API and database bind to loopback for a single operator.',
    tasks:[['Filter the booking list by month','Return only slots in the selected calendar month and preserve chronological order.','src/main/java/desk/Desk.java, src/main/resources/static/index.html']]
  },
  {
    id:'reconcile',example:'B / 900 vs 950 cents / Amount mismatch',name:'Import Reconciliation Desk',stack:'Python / Streamlit / Polars / Parquet',genre:'Data & Reporting',domain:'Data operations',workflow:'Ledger reconciliation',keywords:'batch import accounting data quality audit transactions csv ledger transaction matching bank statements reconcile',
    description:'Match two transaction ledgers by ID and export amount differences and missing records.',runtime:'Python 3.13',port:8501,storage:'downloaded Parquet report',
    files:['app.py','reconcile.py','test_reconcile.py','requirements.txt','ledger.csv','import.csv'],test:'python -m unittest -v',run:'python -m streamlit run app.py --server.address 127.0.0.1 --server.port 8501',
    sample:'Open the sample comparison. B differs by 50 cents, C is missing and D exists only in the import. Download the three-row Parquet report.',
    design:'Polars joins two ledgers on unique IDs. Monetary amounts are integer cents. Streamlit keeps uploaded data in memory.',
    tasks:[['Add a status filter','Filter both the displayed rows and the downloaded report. Preserve the full report by default.','app.py, reconcile.py, test_reconcile.py']]
  },
  {
    id:'verify',example:'verify sample manifest.json → All release files match.',name:'Release Artifact Verifier',stack:'Go / SHA-256 / JSON',genre:'Developer Tools',domain:'Release engineering',workflow:'Artifact integrity',keywords:'release build drift filesystem checksum audit manifest cli',
    description:'Snapshot release files and detect changed, extra or missing artifacts in a second copy.',runtime:'Go 1.22 or later',port:0,storage:'manifest.json',
    files:['go.mod','main.go','main_test.go','sample/release.txt'],test:'go test ./...',run:'go run . create sample manifest.json\ngo run . verify sample manifest.json',
    sample:'Create a manifest, edit sample/release.txt, then repeat the verify command. It should report the changed file and exit unsuccessfully.',
    design:'The CLI streams regular files through SHA-256 and stores relative paths. Keep the trusted manifest outside the directory being checked.',
    tasks:[['Add a machine-readable difference report','Report missing, changed and unexpected paths as separate JSON arrays while retaining failure exit codes.','main.go, main_test.go']]
  }
];
