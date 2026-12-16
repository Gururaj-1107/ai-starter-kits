import { inspectArchive } from '../site/project-import.mjs';
import { archiveBytes, manifestSchema } from './contract.mjs';

const utf8 = new TextDecoder('utf-8', { fatal: true });
const forbidden = /(?:^|\/)(?:\.github\/workflows|\.gitlab-ci\.yml|\.dev\.vars(?:\..*)?|\.aws|\.azure|\.kube|\.docker\/config\.json)(?:\/|$)/i;

function parse(bytes, name) {
  try { return JSON.parse(utf8.decode(bytes)); }
  catch { throw new Error(`${name} must be valid UTF-8 JSON.`); }
}

export function inspectCommunityPackage(bytes) {
  if (bytes.byteLength > archiveBytes) throw new Error('Choose a project ZIP of 16 MiB or smaller.');
  const files = inspectArchive(bytes);
  for (const path of files.keys()) {
    if (forbidden.test(path)) throw new Error(`Remove ${path}. Submit project files and example configuration only.`);
  }
  for (const path of ['starterkit.json', 'README.md', 'LICENSE']) {
    if (!files.get(path)?.length) throw new Error(`Add ${path} at the root of the ZIP.`);
  }
  if (!/permission is hereby granted[\s\S]*the software is provided ["“]as is/i.test(utf8.decode(files.get('LICENSE')))) {
    throw new Error('Include the MIT license text in LICENSE.');
  }
  const manifest=manifestSchema.parse(parse(files.get('starterkit.json'),'starterkit.json'));
  if(manifest.schemaVersion===2){
    for(const path of ['PROJECT.md','AGENTS.md','prompts/task-1.md']){
      if(!files.get(path)?.length)throw Error('Include '+path+' in the ZIP.');
    }
    if(!['requirements.txt','go.mod','pom.xml','package-lock.json','Cargo.lock','pyproject.toml'].some(path=>files.has(path)))
      throw Error('Include a dependency manifest at the root.');
    return manifest;
  }
  const compose = ['compose.yaml', 'compose.yml', 'docker-compose.yaml', 'docker-compose.yml'].find((path) => files.get(path)?.length);
  if (!compose) throw new Error('Add a Docker Compose file at the root of the ZIP.');
  const packagePaths = [...files.keys()].filter((path) => /(?:^|\/)package\.json$/.test(path));
  const reacts = packagePaths.some((path) => {
    const pkg = parse(files.get(path), path);
    return pkg?.dependencies?.react || pkg?.devDependencies?.react;
  });
  if (!reacts || ![...files.keys()].some((path) => /(?:^|\/)package-lock\.json$/.test(path))) {
    throw new Error('Include a React package.json and a committed npm lockfile.');
  }
  return manifest;
}
