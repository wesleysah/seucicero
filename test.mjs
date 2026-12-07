import {test} from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {spawn} from 'node:child_process';
import {randomBytes} from 'node:crypto';
test('login inicial, sessão persistente, acesso compartilhado e conflito de versão',async t=>{
 const dir=await mkdtemp(join(tmpdir(),'seucicero-test-')),origin='http://127.0.0.1:17857',temp=randomBytes(16).toString('hex'),pass=randomBytes(20).toString('hex');
 const child=spawn(process.execPath,['server.mjs'],{env:{...process.env,PORT:'17857',APP_ORIGIN:origin,DATA_DIR:dir,INITIAL_USERS_JSON:JSON.stringify({teste:temp,outro:temp})},stdio:['ignore','pipe','inherit']});
 t.after(async()=>{child.kill();await rm(dir,{recursive:true,force:true})});
 await new Promise((resolve,reject)=>{child.stdout.once('data',resolve);child.once('exit',()=>reject(Error('Servidor encerrou')))});
 const get=(path,cookie='')=>fetch(origin+path,{redirect:'manual',headers:{cookie}});
 const post=(path,values,cookie='')=>fetch(origin+path,{method:'POST',redirect:'manual',headers:{origin,cookie},body:new URLSearchParams(values)});
 const enter=async name=>{const login=await post('/entrar',{user:name,password:temp,remember:'on'});assert.equal(login.headers.get('location'),'/senha');let cookie=login.headers.get('set-cookie').split(';')[0];assert.equal((await get('/api/escala',cookie)).status,403);const changed=await post('/senha',{password:pass,confirm:pass},cookie);assert.equal(changed.status,303);assert.match(changed.headers.get('set-cookie'),/Max-Age=2592000/);return changed.headers.get('set-cookie').split(';')[0]};
 assert.equal((await get('/api/escala')).status,401);const a=await enter('teste'),b=await enter('outro');
 const put=(cookie,version)=>fetch(origin+'/api/escala',{method:'PUT',headers:{origin,cookie,'content-type':'application/json'},body:JSON.stringify({version,empresas:[{id:'c',nome:'Teste',func:[],feriados:[],ajustes:{}}]})});
 assert.equal((await put(a,0)).status,200);assert.equal((await put(b,0)).status,409);assert.equal((await(await get('/api/escala',b)).json()).empresas[0].nome,'Teste');assert.equal((await get('/pdf-worker.gz',b)).status,200);await post('/sair',{},a);assert.equal((await get('/api/escala',a)).status,401);
});
