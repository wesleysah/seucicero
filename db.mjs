import { DatabaseSync } from 'node:sqlite';
import { mkdirSync } from 'node:fs';
import { isAbsolute,join } from 'node:path';
import { randomBytes,scrypt as derive,timingSafeEqual,createHash } from 'node:crypto';
import { promisify } from 'node:util';
const dir=process.env.DATA_DIR;
if(!dir||!isAbsolute(dir))throw Error('Defina DATA_DIR em uma pasta privada e persistente fora do site publicado.');
mkdirSync(dir,{recursive:true,mode:0o700});
export const db=new DatabaseSync(join(dir,'escritorio.sqlite'));
db.exec(`PRAGMA journal_mode=WAL; PRAGMA busy_timeout=5000;
CREATE TABLE IF NOT EXISTS users(id TEXT PRIMARY KEY, password TEXT NOT NULL, temporary INTEGER NOT NULL DEFAULT 1);
CREATE TABLE IF NOT EXISTS sessions(hash TEXT PRIMARY KEY, user TEXT NOT NULL, expires INTEGER NOT NULL, remember INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS attempts(key TEXT PRIMARY KEY, count INTEGER NOT NULL, until INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS office(id INTEGER PRIMARY KEY CHECK(id=1), version INTEGER NOT NULL, companies TEXT NOT NULL);
INSERT OR IGNORE INTO office VALUES(1,0,'[]');`);
const scrypt=promisify(derive);
export async function hash(p,salt=randomBytes(16).toString('hex')){return salt+':'+(await scrypt(p,salt,64)).toString('hex')}
export async function verify(p,stored){const candidate=await hash(p,stored.split(':')[0]);return timingSafeEqual(Buffer.from(candidate),Buffer.from(stored))}
export const digest=s=>createHash('sha256').update(s).digest('hex');
export function validLogin(s){return /^[a-z0-9._-]{2,40}$/.test(s)}
export async function createUser(name,password){if(!validLogin(name)||password.length<8||password.length>200)throw Error('Confira o usuário e a senha inicial (8 a 200 caracteres).');db.prepare('INSERT INTO users(id,password) VALUES(?,?)').run(name,await hash(password));}
