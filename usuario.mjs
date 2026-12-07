import {createUser} from './db.mjs';
const name=(process.argv[2]||'').trim().toLowerCase();
if(process.stdin.isTTY){console.error('Informe a senha inicial pela entrada padrão.');process.exit(1)}
let input='';for await(const part of process.stdin)input+=part;
await createUser(name,input.replace(/[\r\n]+$/,''));console.log('Usuário criado. A troca de senha será solicitada no primeiro acesso.');
