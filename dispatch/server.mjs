import {serveLocal} from '../local-workspace/server.mjs';
import {registerBoard} from '../local-workspace/board-server.mjs';
serveLocal('dispatch',new URL('./migrations/001-init.sql',import.meta.url),(app,db)=>{
  registerBoard(app,db,{"kind":"dispatch","samples":["North lift inspection","West gate repair"]});
});
