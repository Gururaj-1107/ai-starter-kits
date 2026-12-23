// Only reviewed catalog strings reach the prompt. Never interpolate pasted output.
export const rules=[
 ['Python',/ModuleNotFoundError|No matching distribution|requires a different python|No module named|externally-managed-environment/i,'requirements.txt','Use the documented virtual environment and install its pinned requirements.','python -m pip check'],
 ['Java',/JAVA_HOME|UnsupportedClassVersionError|release version .* not supported|Could not resolve dependencies for project|invalid target release/i,'pom.xml or README.md','Match the documented JDK and check Maven dependencies if used.','javac -version'],
 ['Go',/go\.mod file not found|missing go\.sum|go: requires go|no required module provides|go: updates to go\.mod/i,'go.mod','Check the module directory and Go version. Follow the documented setup.','go version'],
 ['Runtime',/EBADENGINE|unsupported engine|requires Node|node version mismatch|NODE_MODULE_VERSION/i,'.nvmrc and package.json','Match the declared Node version before reinstalling.','node --version'],
 ['Dependency',/ERESOLVE|cannot find module|ERR_MODULE_NOT_FOUND|cannot find package|missing peer/i,'package.json and package-lock.json','Check the dependency name and locked version. Use npm ci in a clean checkout.','npm ls --depth=0'],
 ['Port',/EADDRINUSE|address already in use|port is occupied|port is already allocated|bind failed/i,'.env.example','Choose a free port and update the local app origin.','npm start'],
 ['Environment',/BETTER_AUTH_SECRET|DATABASE_URL is required|missing environment|invalid env|POSTGRES_PASSWORD/i,'.env.example','Compare required names locally. Never paste credentials into prompts.','npm run'],
 ['Database',/ECONNREFUSED|password authentication failed|database does not exist|unable to open database|SQLITE_CANTOPEN/i,'compose.yaml or local storage configuration','Check database service availability, local path and connection settings.','npm test'],
 ['Schema',/no such table|no such column|relation .{1,100}does not exist|pending migration|schema drift/i,'migrations and README.md','Back up data and compare applied migrations with the expected schema.','npm test'],
 ['Container',/docker daemon|docker: command not found|dockerDesktopLinuxEngine|compose is not|Cannot connect to Docker/i,'compose.yaml','Confirm Docker is installed and the engine is running.','docker compose version'],
 ['Script',/Missing script|command not found: vite|not a recognized command|npm error enoent|package.json not found/i,'package.json','Open the extracted project root and inspect the declared scripts.','npm run'],
 ['Build',/TS\d{4}:|Failed to resolve import|unexpected token|Module not found|Build failed/i,'tsconfig.json and the failing source module','Check file casing, import paths and the first compiler diagnostic.','npm run build'],
 ['Storage',/ENOSPC|EACCES|SQLITE_READONLY|read-only file system|permission denied/i,'runtime data directory','Check free space and write permissions for the configured data directory.','npm test']
];
export function diagnose(log,runtime=""){
 const language=rules.slice(0,3).find(([,pattern])=>pattern.test(log.slice(0,32000)));
 return (language?[language]:rules).filter(([,pattern])=>pattern.test(log.slice(0,32000))).map(([title,,files,action,check])=>{
 if(runtime&&check.startsWith('npm')){
  files='README.md and the runtime configuration';
  if(['Script','Dependency','Build'].includes(title))action='Check the documented setup and dependencies for this runtime.';
  check=runtime.startsWith('Go')?'go test ./...':'python verify.py';
 }
 return {
 title,files,action,check,prompt:'Investigate a possible '+title.toLowerCase()+' failure. Inspect '+files+' first. '+action+' Preserve user data. Verify in an isolated copy with '+check+' if available and report remaining uncertainties.'
 }});
}
