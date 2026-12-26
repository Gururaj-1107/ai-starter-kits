import {studio14} from './studio14.mjs';
const py='app.py, test_app.py',go='main.go, main_test.go',java='src/main/java/desk/Desk.java, check.py';
export const studio15=[
 {id:'wastewise',name:'WasteWise',port:8073,storage:'waste.duckdb',domain:'Waste management',workflow:'Waste diversion trends',
 keywords:'waste diversion recycling landfill compost categories trends reporting audit sustainability',
 description:'Track kilograms of compost, recycling and landfill waste by day and export diversion trends.',
 design:'Replace a daily reading by submitting the same date. Diversion is the percentage of total weight recycled or composted. Use nonnegative kilograms with a positive daily total.',
 example:'75% diverted',sample:'Save the sample reading and check the 75% diversion rate. Add another date, compare the daily trend and download CSV. Try a negative value.',
 tasks:[['Compare diversion by week','Compute the weighted weekly percentage from daily totals.',py],['Add audit notes','Keep notes on resubmission of an existing date.',py],['Add a diversion target','Highlight days below target with text labels.','index.html']]},
 {id:'accessmap',name:'AccessMap',port:8074,storage:'places.db',domain:'Inclusive design',workflow:'Accessibility directory',
 keywords:'accessibility directory accessible locations venues wheelchair access observations review ramps',
 description:'Record accessibility observations for places and filter reviewed entries by access feature.',
 design:'Single-user demo. Entries are unverified until a local reviewer marks them reviewed. Keep private addresses out of the directory. No geolocation or map keys.',
 example:'Library · Ramp · Pending',sample:'Add the Library observation. Review it, filter for Ramp and reload. Check that another feature hides the entry.',
 tasks:[['Add review dates to accessibility observations','Keep the first review timestamp on repeat review.',py],['Filter by venue name','Search without case sensitivity.',py],['Add a print view','Only include filtered places.','index.html']]},
 {id:'roomsync',name:'RoomSync',port:8100,storage:'rooms.db',genre:'Operations',domain:'Office scheduling',workflow:'Meeting room reservations',
 keywords:'meeting room booking reservation overlap availability conference calendar scheduling',
 description:'Find free rooms and prevent simultaneous bookings for overlapping meeting times.',
 design:'All times use the same office clock. Bookings use a single date and half-open time intervals. SQLite serializes the overlap check and insert. Use fictitious meeting names.',
 example:'Atlas · Planning',sample:'Reserve Atlas and retry the same time. Confirm the conflict, book Cedar instead, then cancel a booking and recheck availability.',
 tasks:[['Add a buffer between room reservations','Reject bookings starting less than ten minutes after another meeting.',go],['Add room capacities','Reject a meeting above capacity.',go],['Display a room timeline','Show consecutive slots without gaps.','index.html']]},
 {id:'repairloop',name:'RepairLoop',port:8103,storage:'repairloop Docker volume',domain:'Workshop operations',workflow:'Repair tickets',
 keywords:'repair tickets technician assignments workshop repair orders spare parts consumption service history',
 description:'Assign technicians, consume spare parts and close repair orders with a persistent history.',
 design:'Local workshop demo with one shared stock of ten kits. Locked orders prevent double assignment and a conditional stock update prevents negative inventory. PostgreSQL uses port 55442. Run python check.py against a disposable server.',
 example:'Camera · Open',sample:'Open a Camera ticket, assign Sam, use a kit and close it. Confirm the four history entries after restarting. Closed tickets cannot use more parts.',
 tasks:[['Track technician assignment history for reassignments','Keep the previous technician in the history.',java],['Record part restocks','Reject zero and negative restock quantities.',java],['Filter completed repairs','Keep ticket history available after filtering.','src/main/resources/static/index.html']]}
].map((kit,index)=>({...studio14[index],...kit}));
