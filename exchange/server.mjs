import {serveLocal} from '../local-workspace/server.mjs';
import {registerBoard} from '../local-workspace/board-server.mjs';
serveLocal('exchange',new URL('./migrations/001-init.sql',import.meta.url),(app,db)=>{
  registerBoard(app,db,{"kind":"exchange","samples":["Physics field kit","Laptop stand"]});
});
