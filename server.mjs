import http from 'node:http';
import {gzipSync} from 'node:zlib';
import {readFile} from 'node:fs/promises';
import {randomBytes} from 'node:crypto';
import {db,digest,hash,verify,validLogin} from './db.mjs';
const origin=new URL(process.env.APP_ORIGIN).origin;
const secure=origin.startsWith('https://');
if(!secure&&!['localhost','127.0.0.1'].includes(new URL(origin).hostname))throw Error('Configure APP_ORIGIN com HTTPS.');
const cookieName=secure?'__Host-seucicero':'seucicero';
const flags='; Path=/; HttpOnly; SameSite=Lax'+(secure?'; Secure':'');
const fallback=await hash(randomBytes(30).toString('hex'));
const bootstrap=process.env.INITIAL_USERS_JSON;
if (bootstrap) {
 const { createUser } = await import('./db.mjs');
 for (const [id, pass] of Object.entries(JSON.parse(bootstrap))) {
  const user = db.prepare('SELECT password, temporary FROM users WHERE id=?').get(id);
  if (!user) {
   await createUser(id, pass);
   continue;
  }
  if (!user.temporary) continue;
  if (typeof pass !== 'string' || pass.length < 8 || pass.length > 200)
   throw Error('Confira a senha inicial (8 a 200 caracteres).');
  if (await verify(pass, user.password)) continue;
  const updatedHash = await hash(pass);
  db.exec('BEGIN IMMEDIATE');
  try {
   const update = db.prepare('UPDATE users SET password=? WHERE id=? AND temporary=1 AND password=?')
    .run(updatedHash, id, user.password);
   if (update.changes) db.prepare('DELETE FROM sessions WHERE user=?').run(id);
   db.exec('COMMIT');
  } catch (err) {
   db.exec('ROLLBACK');
   throw err;
  }
 }
}
const pdfAssets=new Map();
for(const [route,file] of [['/pdf-code.gz','pdf.min.mjs'],['/pdf-worker.gz','pdf.worker.min.mjs']]){
 pdfAssets.set(route,gzipSync(await readFile(new URL(import.meta.resolve('pdfjs-dist/build/'+file)))));
}
const page=await readFile(new URL('painel.html',import.meta.url));
function accessPage(change,error=''){
 const first=change?'Escolha sua senha':'Entrar';
 return `<!doctype html><html lang="pt-BR"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>${first} · Seu Cícero</title><style>*{box-sizing:border-box}body{background:#f6f6f8;min-height:95vh;display:grid;place-items:center;font:16px/1.5 system-ui;color:#202124}main{width:min(410px,95vw);background:white;border:1px solid #dedee3;border-radius:20px;padding:32px}h1{font-size:34px;line-height:1;margin:10px 0;letter-spacing:-1.7px}p{color:#58616a}label{display:block;margin:12px 0;font-size:14px}input:not([type=checkbox]),button{font:inherit;border-radius:9px;padding:10px;width:100%;border:1px solid #b8bdc5}button{background:#1765ac;color:white;border:0;margin-top:10px;cursor:pointer}strong{color:#952c29}body{margin:0;min-height:100svh;background:#f5f2f8;color:#271e32}main{box-sizing:border-box;display:grid;grid-template-columns:.9fr 1.15fr;width:min(840px,94vw);padding:0;overflow:hidden;border:1px solid #e5dfec;box-shadow:0 16px 60px #2c134214}.brand{background:#2e1b44;color:#fff;display:flex;flex-direction:column;justify-content:flex-end;position:relative;overflow:hidden;min-height:350px;padding:32px}.brand i{position:absolute;top:-60px;left:-12px;width:245px;height:245px;border:45px solid #9b72df;border-right-color:transparent;border-radius:50%;transform:rotate(-25deg)}.brand h1{font-size:42px;font-weight:650;letter-spacing:-2px;margin:0}.brand p{color:#d9c7eb;margin:5px 0 0}form{padding:40px 32px}h2{margin:0 0 20px;letter-spacing:-.8px}input:focus-visible,button:focus-visible{outline:3px solid #ad90e4;outline-offset:2px}button{background:#653bc9;font-weight:650;min-height:43px}input[type=checkbox]{accent-color:#653bc9}@media(max-width:620px){main{grid-template-columns:1fr;width:min(420px,94vw)}.brand{min-height:120px;padding:22px}.brand i{left:auto;right:-28px;width:145px;height:145px;border-width:23px;top:-20px}.brand h1{font-size:30px}form{padding:25px}}</style><main><div class="brand"><i aria-hidden="true"></i><h1>Seu Cícero</h1><p>Ética Contabilidade Sá</p></div><form method="post" action="${change?'/senha':'/entrar'}"><h2>${first}</h2>${error?'<strong role="alert">'+error+'</strong>':''}${change?'<p>No primeiro acesso, defina sua senha pessoal.</p>':'<label>Usuário<input name="user" required maxlength="40" autocomplete="username" autocapitalize="none"></label>'}<label>${change?'Nova senha (mínimo de 10 caracteres)':'Senha'}<input type="password" name="password" required maxlength="200" autocomplete="${change?'new-password':'current-password'}" ${change?'minlength="10"':''}></label>${change?'<label>Confirme sua nova senha<input name="confirm" required type="password" autocomplete="new-password"></label>':'<label><input type="checkbox" name="remember" checked> Manter conectado neste computador</label>'}<button>${change?'Salvar e entrar':'Entrar'}</button></form></main></html>`;
}
function openSession(user,remember,res){
 const token=randomBytes(32).toString('hex'),seconds=remember?30*86400:12*3600;
 db.prepare('INSERT INTO sessions VALUES(?,?,?,?)').run(digest(token),user,Date.now()+seconds*1000,remember?1:0);
 res.setHeader('Set-Cookie',cookieName+'='+token+flags+(remember?'; Max-Age='+seconds:''));
}
async function body(req,max){let len=0,parts=[];for await(const part of req){len+=part.length;if(len>max)throw Object.assign(Error(),{status:413});parts.push(part)}return Buffer.concat(parts).toString('utf8')}
const app=http.createServer(async(req,res)=>{
 const path=new URL(req.url,'http://localhost').pathname;
 res.setHeader('Cache-Control','private, no-store');res.setHeader('X-Content-Type-Options','nosniff');res.setHeader('Referrer-Policy','same-origin');res.setHeader('X-Frame-Options','DENY');
 const send=(n,t,b)=>{res.writeHead(n,{'Content-Type':t});res.end(b)},json=(n,o)=>send(n,'application/json',JSON.stringify(o)),go=p=>{res.writeHead(303,{Location:p});res.end()},html=(s,n=200)=>send(n,'text/html; charset=utf-8',s);
 try{
  if(!['GET','POST','PUT'].includes(req.method))return json(405,{error:'Método inválido.'});
  if(req.method!=='GET'&&req.headers.origin!==origin)return json(403,{error:'Origem inválida.'});
  const token=(req.headers.cookie||'').split(/;\s*/).find(s=>s.startsWith(cookieName+'='))?.slice(cookieName.length+1)||'';
  const session=token&&db.prepare('SELECT s.*,u.temporary FROM sessions s JOIN users u ON u.id=s.user WHERE hash=? AND expires>?').get(digest(token),Date.now());
  if(path==='/entrar'&&req.method==='POST'){
   const f=new URLSearchParams(await body(req,4096)),u=(f.get('user')||'').trim().toLowerCase(),pwd=f.get('password')||'';
   const key=digest(validLogin(u)?u:'invalid'),now=Date.now();
   db.prepare('DELETE FROM attempts WHERE until<=?').run(now);db.prepare('DELETE FROM sessions WHERE expires<=?').run(now);
   const last=db.prepare('SELECT count FROM attempts WHERE key=?').get(key);
   if(last?.count>=8)return html(accessPage(false,'Aguarde 15 minutos antes de tentar novamente.'),429);
   db.prepare('INSERT INTO attempts VALUES(?,1,?) ON CONFLICT(key) DO UPDATE SET count=count+1').run(key,now+900000);
   const user=db.prepare('SELECT * FROM users WHERE id=?').get(u);
   if(pwd.length>200||!await verify(pwd,user?.password??fallback)||!user)return html(accessPage(false,'Usuário ou senha incorretos.'),401);
   db.prepare('DELETE FROM attempts WHERE key=?').run(key);openSession(u,f.get('remember')==='on',res);return go(user.temporary?'/senha':'/painel');
  }
  if(path==='/sair'&&req.method==='POST'){db.prepare('DELETE FROM sessions WHERE hash=?').run(digest(token));res.setHeader('Set-Cookie',cookieName+'='+flags+'; Max-Age=0');return go('/');}
  if(!session){if(path==='/api/escala')return json(401,{error:'Entre para continuar.'});return req.method==='GET'&&path==='/'?html(accessPage(false)):go('/');}
  if(session.temporary){
   if(path!=='/senha')return path==='/api/escala'?json(403,{error:'Escolha sua senha pessoal.'}):go('/senha');
   if(req.method==='GET')return html(accessPage(true));
   if(req.method!=='POST')return json(405,{error:'Método inválido.'});
   const f=new URLSearchParams(await body(req,4096)),p=f.get('password')||'';
   const old=db.prepare('SELECT password FROM users WHERE id=?').get(session.user).password;
   if(p.length<10||p.length>200||p!==f.get('confirm')||await verify(p,old))return html(accessPage(true,'Escolha uma senha nova e confira a confirmação.'),400);
   const pass=await hash(p);db.exec('BEGIN IMMEDIATE');try{const result=db.prepare('UPDATE users SET password=?, temporary=0 WHERE id=? AND temporary=1').run(pass,session.user);if(!result.changes){db.exec('ROLLBACK');return go('/');}db.prepare('DELETE FROM sessions WHERE user=?').run(session.user);openSession(session.user,session.remember,res);db.exec('COMMIT');}catch(e){db.exec('ROLLBACK');throw e}return go('/painel');
  }
  if(req.method==='GET'&&path==='/')return go('/painel');
  if(req.method==='GET'&&path==='/painel')return html(page);
  if(req.method==='GET'&&pdfAssets.has(path))return send(200,'application/octet-stream',pdfAssets.get(path));
  if(path==='/api/escala'){
   if(req.method==='GET'){const row=db.prepare('SELECT * FROM office WHERE id=1').get();return json(200,{version:row.version,empresas:JSON.parse(row.companies),account:session.user});}
   if(req.method==='PUT'){if(!req.headers['content-type']?.startsWith('application/json'))return json(415,{error:'Formato inválido.'});let v;try{v=JSON.parse(await body(req,1600000))}catch(e){return json(e.status||400,{error:'Arquivo inválido ou muito grande.'})}
    if(!v||!Number.isSafeInteger(v.version)||!Array.isArray(v.empresas)||v.empresas.some(e=>!e||typeof e.id!=='string'||typeof e.nome!=='string'||!Array.isArray(e.func)||!Array.isArray(e.feriados)||!e.ajustes)||new Set(v.empresas.map(e=>e.id)).size!==v.empresas.length)return json(400,{error:'Cadastro inválido.'});
    const r=db.prepare('UPDATE office SET version=version+1,companies=? WHERE id=1 AND version=?').run(JSON.stringify(v.empresas),v.version);return r.changes?json(200,{version:v.version+1}):json(409,{error:'Alteração simultânea.'});
   }
  }
  return json(404,{error:'Página não encontrada.'});
 }catch(e){if(!res.headersSent)json(e.status||500,{error:'Não foi possível concluir a operação.'});else res.end();}
});
app.listen(Number(process.env.PORT||3000),'0.0.0.0',()=>console.log('Seu Cícero pronto.'));
