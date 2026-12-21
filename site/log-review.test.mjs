import test from 'node:test';
import assert from 'node:assert/strict';
import {diagnose} from './log-review.mjs';
const fixtures={
 Python:['ModuleNotFoundError','No matching distribution','requires a different python','No module named','externally-managed-environment'],
 Java:['JAVA_HOME','UnsupportedClassVersionError','release version 17 not supported','Could not resolve dependencies for project','invalid target release'],
 Go:['go.mod file not found','missing go.sum','go: requires go','no required module provides','go: updates to go.mod'],
 Runtime:['EBADENGINE','Unsupported engine','requires Node >=24','Node version mismatch','NODE_MODULE_VERSION 130'],
 Dependency:['ERESOLVE','Cannot find module x','ERR_MODULE_NOT_FOUND','cannot find package','missing peer dependency'],
 Port:['EADDRINUSE','address already in use','Port is occupied','port is already allocated','bind failed'],
 Environment:['BETTER_AUTH_SECRET','DATABASE_URL is required','missing environment variable','invalid env','POSTGRES_PASSWORD missing'],
 Database:['ECONNREFUSED','password authentication failed','database does not exist','unable to open database file','SQLITE_CANTOPEN'],
 Schema:['no such table','no such column','relation users does not exist','pending migrations','Schema drift'],
 Container:['docker daemon unavailable','docker: command not found','dockerDesktopLinuxEngine','compose is not installed','Cannot connect to Docker'],
 Script:['Missing script','command not found: vite','not a recognized command','npm error enoent','package.json not found'],
 Build:['error TS2001: x','Failed to resolve import','Unexpected token','Module not found','Build failed'],
 Storage:['ENOSPC','EACCES','SQLITE_READONLY','read-only file system','permission denied']
};
for(const [title,cases] of Object.entries(fixtures))test('Bounded log diagnosis / '+title,()=>{
 for(const log of cases){
  const result=diagnose(log+' account=privateMarker');
  assert.ok(result.some(r=>r.title===title));
  assert.ok(!JSON.stringify(result).includes('privateMarker'));
 }
 assert.deepEqual(diagnose('Completed successfully.'),[]);
});
