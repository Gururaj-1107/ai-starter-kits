import {covered} from '../catalog/coverage.mjs';
import {sha256} from './project-version.mjs';
export async function mismatches(files,hashes){
 const paths=new Set([...files.keys()].filter(covered));
 const different=Object.keys(hashes).filter(p=>!paths.has(p));
 for(const path of paths)if(!Object.hasOwn(hashes,path)||await sha256(files.get(path))!==hashes[path])different.push(path);
 if(!paths.size)different.push('No supported source files');
 return different;
}
