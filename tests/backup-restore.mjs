import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {createHash,randomBytes} from 'node:crypto';
import {createReadStream} from 'node:fs';
import {mkdtemp,readdir,readFile,writeFile,rm} from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';

const dsn=process.env.POSEWEAR_MYSQL_DSN||'',data=process.env.POSEWEAR_DATA,binary=process.env.POSEWEAR_TEST_BINARY;
const match=/^(.*)@tcp\(([^)]+)\)\/([^?]+)(?:\?.*)?$/.exec(dsn);
assert.ok(match&&data&&binary,'Set an isolated MySQL DSN, data volume and compiled Go test binary');
const credential=match[1],colon=credential.indexOf(':'),address=match[2],portStart=address.lastIndexOf(':');
const user=colon<0?credential:credential.slice(0,colon),password=colon<0?'':credential.slice(colon+1);
const host=address.slice(0,portStart),port=address.slice(portStart+1),source=match[3];
assert.match(source,/^[A-Za-z0-9_]+$/);
const restore='posewear_test_restore_'+randomBytes(6).toString('hex');
const temp=await mkdtemp(path.join(os.tmpdir(),'posewear-restore-'));
const env={...process.env,MYSQL_PWD:password};
const args=['--protocol=TCP','-h',host,'-P',port,'-u',user,'--default-character-set=utf8mb4'];
function run(command,argv,options={}){
  const result=spawnSync(command,argv,{env,timeout:60000,maxBuffer:128*1024*1024,...options});
  if(result.error)throw result.error;
  // Keep SQL and credentials out of diagnostics.
  if(result.status!==0)throw Error(path.basename(command)+' failed with status '+result.status);
  return result.stdout;
}
const mysql=process.env.POSEWEAR_TEST_MYSQL_CLI||'mysql',dump=process.env.POSEWEAR_TEST_MYSQLDUMP||'mysqldump';
const dumpArgs=['--single-transaction','--routines','--skip-comments','--skip-dump-date','--set-gtid-purged=OFF','--column-statistics=0'];
async function manifest(root){
  const result={};
  async function walk(dir){
    for(const entry of await readdir(dir,{withFileTypes:true})){
      const file=path.join(dir,entry.name);
      assert.ok(!entry.isSymbolicLink(),'Backup must not follow symlinks');
      if(entry.isDirectory())await walk(file);
      else{
        const digest=createHash('sha256');
        for await(const chunk of createReadStream(file))digest.update(chunk);
        result[path.relative(root,file).replaceAll('\\','/')]=digest.digest('hex');
      }
    }
  }
  for(const name of ['media','releases','shared'])await walk(path.join(root,name));
  for(const name of ['private-media','history-media']){
    try{await walk(path.join(root,name))}catch(error){if(error.code!=='ENOENT')throw error}
  }
  result['current.json']=createHash('sha256').update(await readFile(path.join(root,'current.json'))).digest('hex');
  return result;
}
try{
  const sql=run(dump,[...args,...dumpArgs,source]);
  run(mysql,[...args,'-e','CREATE DATABASE `'+restore+'` CHARACTER SET utf8mb4']);
  run(mysql,[...args,restore],{input:sql});
  const restoredSQL=run(dump,[...args,...dumpArgs,restore]);
  // SHOW CREATE may expand implicit CHARACTER SET clauses after a restore.
  // Compare actual column/index semantics and every serialized data row instead.
  const rows=bytes=>bytes.toString().split('\n').filter(line=>line.startsWith('INSERT ')).join('\n');
  assert.equal(createHash('sha256').update(rows(restoredSQL)).digest('hex'),createHash('sha256').update(rows(sql)).digest('hex'),'Restored row data differs');
  for(const [table,fields,order] of [
    ['COLUMNS','TABLE_NAME,COLUMN_NAME,ORDINAL_POSITION,COLUMN_TYPE,IS_NULLABLE,COLUMN_DEFAULT,EXTRA,CHARACTER_SET_NAME,COLLATION_NAME','TABLE_NAME,ORDINAL_POSITION'],
    ['STATISTICS','TABLE_NAME,INDEX_NAME,NON_UNIQUE,SEQ_IN_INDEX,COLUMN_NAME,SUB_PART,INDEX_TYPE','TABLE_NAME,INDEX_NAME,SEQ_IN_INDEX']
  ]){
    const schema=database=>run(mysql,[...args,'--batch','--skip-column-names','-e',`SELECT ${fields} FROM information_schema.${table} WHERE TABLE_SCHEMA='${database}' ORDER BY ${order}`]);
    assert.equal(schema(restore).toString(),schema(source).toString(),'Restored '+table+' differs');
  }
  const originalFiles=await manifest(data),archive=path.join(temp,'site.tar'),restored=path.join(temp,'restored');
  const {mkdir}=await import('node:fs/promises');await mkdir(restored);
  const directories=['media','releases','shared','current.json'];
  for(const name of ['private-media','history-media'])if(Object.keys(originalFiles).some(file=>file.startsWith(name+'/')))directories.push(name);
  run('tar',['-cf',archive,'-C',data,...directories]);
  run('tar',['-xf',archive,'-C',restored]);
  assert.deepEqual(await manifest(restored),originalFiles,'Restored files differ');
  const current=JSON.parse(await readFile(path.join(restored,'current.json'),'utf8'));
  run(binary,['catalog','check',path.join(restored,'releases',current.version)]);
  const report={checkedAt:new Date().toISOString(),sqlBytes:sql.length,restoredFiles:Object.keys(originalFiles).length,release:current.version,sqlDigestMatch:true,fileDigestsMatch:true,catalogCheck:true};
  await writeFile(process.env.BACKUP_REPORT||'.local/backup-restore-report.json',JSON.stringify(report,null,2));
  console.log(JSON.stringify(report,null,2));
}finally{
  assert.match(restore,/^posewear_test_restore_[a-f0-9]{12}$/);
  run(mysql,[...args,'-e','DROP DATABASE IF EXISTS `'+restore+'`']);
  await rm(temp,{recursive:true,force:true});
}
