import {serveLocal} from '../local-workspace/server.mjs';
import {registerBoard} from '../local-workspace/board-server.mjs';
serveLocal('shiftboard',new URL('./migrations/001-init.sql',import.meta.url),(app,db)=>{
  registerBoard(app,db,{"kind":"shiftboard","samples":["Welcome desk","Station guides"]});
});
