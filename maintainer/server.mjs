import {serveLocal} from '../local-workspace/server.mjs';
import {registerBoard} from '../local-workspace/board-server.mjs';
serveLocal('maintainer',new URL('./migrations/001-init.sql',import.meta.url),(app,db)=>{
  registerBoard(app,db,{"kind":"maintainer","samples":["Version 1.4","Version 1.5"]});
});
