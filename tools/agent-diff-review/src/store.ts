// Review adapter; canonical codex-undo owns snapshots, blobs, locking and GC.
import { randomBytes } from 'node:crypto';
import { readFileSync, renameSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join, resolve } from 'node:path';
import { Store as SnapshotStore, projectKey as canonicalKey, sha256, type FileEntry, type Manifest as SnapshotManifest } from '../../codex-undo/src/store.js';
export { sha256 };
export type { FileEntry };
export type Source=string;
export type Kind='prompt'|'manual';
export interface Baseline { id:number; time:string; label:string; source:Source; kind:Kind; session?:string; turn?:string; files:number }
export type Manifest=Omit<SnapshotManifest,'kind'> & {kind:Kind};
// Kept bytes belong to the review sidecar, not an immutable Undo snapshot.
export type KeptEntry={h:string;content?:string}|{deleted:true};
export type KeptMap=Record<string,Record<string,KeptEntry>>;
export interface ReviewComment {id:string;path:string;line:number;endLine?:number;text:string;code?:string;time:string}
export function defaultStoreRoot(env:NodeJS.ProcessEnv=process.env):string {return resolve(env.CODEX_UNDO_HOME||env.AGENT_DIFF_REVIEW_HOME||join(homedir(),'.codex-undo'));}
export function projectKey(root:string):string {return canonicalKey(root);}
export function atomicWrite(path:string,data:Buffer|string):void {const tmp=`${path}.${process.pid}.${randomBytes(4).toString('hex')}.tmp`;writeFileSync(tmp,data);renameSync(tmp,path);}
function readJson<T>(path:string,fallback:T):T {try{return JSON.parse(readFileSync(path,'utf8')) as T;}catch{return fallback;}}
export class Store {
  readonly core:SnapshotStore;
  readonly root:string;readonly dir:string;readonly blobs:string;readonly manifests:string;
  readonly indexFile:string;readonly lockDir:string;readonly keptFile:string;readonly commentsFile:string;readonly reviewedFile:string;
  constructor(readonly projectRoot:string,storeRoot=defaultStoreRoot()) {
    this.core=new SnapshotStore(projectRoot,storeRoot);this.root=this.core.root;this.dir=this.core.dir;this.blobs=this.core.blobs;
    this.manifests=this.core.snaps;this.indexFile=this.core.indexFile;this.lockDir=this.core.lockDir;
    this.keptFile=join(this.dir,'review-kept.json');this.commentsFile=join(this.dir,'review-comments.json');this.reviewedFile=join(this.dir,'reviewed.json');
  }
  init():void {this.core.init();}
  exists():boolean {return this.core.exists();}
  withLock<T>(fn:()=>T,waitMs=5000):T {return this.core.withLock(fn,waitMs);}
  blobPath(h:string):string {return this.core.blobPath(h);}
  hasBlob(h:string):boolean {return this.core.hasBlob(h);}
  putBlob(b:Buffer,h=sha256(b)):string {return this.core.putBlob(b,h);}
  getBlob(h:string):Buffer {return this.core.getBlob(h);}
  manifestPath(id:number):string {return this.core.manifestPath(id);}
  hasManifest(id:number):boolean {return this.core.hasManifest(id);}
  readManifest(id:number):Manifest {const m=this.core.readManifest(id);return {...m,kind:m.kind==='turn'?'prompt':'manual'};}
  readIndex():Baseline[] {
    const turns=this.core.readTurns().filter(t=>!t.restore);
    const latestTurn=new Map<number,typeof turns[number]>();
    for(const turn of turns) latestTurn.set(turn.snap,turn);
    return this.core.readIndex().filter(e=>e.kind!=='safety'&&(e.kind!=='tool'||turns.some(t=>t.snap===e.id))).map(e=>{
      const turn=latestTurn.get(e.id);
      return {id:e.id,time:e.time,label:turn?.label??e.label,source:turn?.source??e.source,kind:turn?'prompt':e.kind==='turn'?'prompt':'manual',session:turn?turn.session:e.session,turn:turn?turn.turn:e.turn,files:e.files};
    });
  }
  readKept():KeptMap {const raw=readJson<KeptMap>(this.keptFile,{}),out:KeptMap={};for(const [id,per]of Object.entries(raw))if(this.hasManifest(Number(id)))out[id]=per;return out;}
  writeKept(k:KeptMap):void {this.init();atomicWrite(this.keptFile,JSON.stringify(k));}
  readReviewed():number {const n=readJson<{base?:number}>(this.reviewedFile,{}).base;return typeof n==='number'&&n>=0?n:0;}
  writeReviewed(base:number):void {this.init();atomicWrite(this.reviewedFile,JSON.stringify({base,time:new Date().toISOString()})+'\n');}
  // Legacy helpers retained for internal data tests; no public comment route.
  readComments():ReviewComment[] {const c=readJson<unknown>(this.commentsFile,[]);return Array.isArray(c)?c.filter(x=>x&&typeof x.text==='string'&&typeof x.path==='string'):[];}
  writeComments(c:ReviewComment[]):void {this.init();atomicWrite(this.commentsFile,JSON.stringify(c)+'\n');}
  removeBaselines(ids:Set<number>) {const r=this.core.removeSnapshots(ids);this.writeKept(this.readKept());return {baselines:r.snapshots,blobs:r.blobs,bytes:r.bytes};}
  diskUsage():number {return this.core.diskUsage().bytes;}
  logError(msg:string):void {this.core.logError(msg);}
}
