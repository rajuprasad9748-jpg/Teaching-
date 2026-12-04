import 'dotenv/config';
import express from 'express';
import helmet from 'helmet';
import cors from 'cors';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import pg from 'pg';
import rateLimit from 'express-rate-limit';
import multer from 'multer';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const app = express();
const pool = new pg.Pool({connectionString:process.env.DATABASE_URL,ssl:process.env.DATABASE_SSL==='false'?false:{rejectUnauthorized:false}});
const PORT = process.env.PORT || 10000;
const JWT_SECRET = process.env.JWT_SECRET;
if (!JWT_SECRET) console.warn('Set a long random JWT_SECRET in Render environment variables.');

const SCHEMA_SQL = `
CREATE EXTENSION IF NOT EXISTS pgcrypto;
CREATE TABLE IF NOT EXISTS users (
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
 role TEXT NOT NULL CHECK(role IN ('admin','manager','staff','teacher','student')),
 username TEXT UNIQUE NOT NULL,
 email TEXT,
 password_hash TEXT NOT NULL,
 full_name TEXT NOT NULL,
 dob DATE, country TEXT, state TEXT, mobile TEXT,
 institute TEXT, board_university TEXT, class_name TEXT,
 profile JSONB NOT NULL DEFAULT '{}'::jsonb,
 manager_id UUID REFERENCES users(id) ON DELETE SET NULL,
 staff_id UUID REFERENCES users(id) ON DELETE SET NULL,
 status TEXT NOT NULL DEFAULT 'active' CHECK(status IN ('active','inactive','blocked')),
 registration_complete BOOLEAN NOT NULL DEFAULT FALSE,
 created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
 updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS users_role_geo_idx ON users(role,country,state);
CREATE INDEX IF NOT EXISTS users_manager_idx ON users(manager_id);
CREATE INDEX IF NOT EXISTS users_staff_idx ON users(staff_id);

CREATE TABLE IF NOT EXISTS permissions (
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
 user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
 permission_key TEXT NOT NULL,
 allowed BOOLEAN NOT NULL DEFAULT FALSE,
 UNIQUE(user_id,permission_key)
);
CREATE TABLE IF NOT EXISTS subjects (
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
 owner_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
 title TEXT NOT NULL, created_at TIMESTAMPTZ DEFAULT NOW()
);
CREATE TABLE IF NOT EXISTS chapters (
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
 subject_id UUID NOT NULL REFERENCES subjects(id) ON DELETE CASCADE,
 owner_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
 title TEXT NOT NULL, created_at TIMESTAMPTZ DEFAULT NOW()
);
CREATE TABLE IF NOT EXISTS chapter_details (
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
 chapter_id UUID NOT NULL REFERENCES chapters(id) ON DELETE CASCADE,
 owner_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
 title TEXT NOT NULL, board TEXT, class_name TEXT, subject TEXT,
 source_text TEXT, lesson_json JSONB NOT NULL DEFAULT '{}'::jsonb,
 file_name TEXT, file_url TEXT, published BOOLEAN NOT NULL DEFAULT FALSE,
 created_at TIMESTAMPTZ DEFAULT NOW()
);
CREATE TABLE IF NOT EXISTS audit_logs (
 id BIGSERIAL PRIMARY KEY, actor_id UUID REFERENCES users(id) ON DELETE SET NULL,
 action TEXT NOT NULL, target_id UUID, details JSONB DEFAULT '{}'::jsonb,
 created_at TIMESTAMPTZ DEFAULT NOW()
);
`;

async function initDatabase(){
 await pool.query(SCHEMA_SQL);
 console.log('Database schema ready.');
}

app.use(helmet({contentSecurityPolicy:false}));
app.use(cors({origin:process.env.ALLOWED_ORIGIN?.split(',') || true}));
app.use(express.json({limit:'12mb'}));
app.use('/api/auth',rateLimit({windowMs:15*60*1000,max:30}));
app.use(express.static(path.join(__dirname,'public')));
const upload = multer({storage:multer.memoryStorage(),limits:{fileSize:15*1024*1024}});

const PERMS = [
 'students.view','students.edit','students.delete','students.assign',
 'teachers.view','teachers.edit','teachers.delete','teachers.assign',
 'staff.view','staff.add','staff.edit','staff.delete','staff.permissions',
 'managers.view','managers.add','managers.edit','managers.delete','managers.permissions',
 'subjects.manage','chapters.manage','chapter.publish','reports.view'
];
const q = (sql,params=[])=>pool.query(sql,params);
const tokenFor = u=>jwt.sign({id:u.id,role:u.role},JWT_SECRET,{expiresIn:'12h'});
async function auth(req,res,next){
 try{
  const t=(req.headers.authorization||'').replace(/^Bearer /,'');
  if(!t) return res.status(401).json({error:'Login required'});
  const d=jwt.verify(t,JWT_SECRET);
  const r=await q('SELECT id,role,username,full_name,status,manager_id,staff_id,registration_complete,profile FROM users WHERE id=$1',[d.id]);
  if(!r.rowCount || r.rows[0].status!=='active') return res.status(401).json({error:'Account unavailable'});
  req.user=r.rows[0]; next();
 }catch(e){return res.status(401).json({error:'Session expired or invalid'});}
}
const role=(...roles)=>(req,res,next)=>roles.includes(req.user.role)?next():res.status(403).json({error:'Not permitted'});
async function can(req,key){
 if(req.user.role==='admin') return true;
 const r=await q('SELECT allowed FROM permissions WHERE user_id=$1 AND permission_key=$2',[req.user.id,key]);
 return !!r.rows[0]?.allowed;
}
function need(key){return async(req,res,next)=>{if(await can(req,key))return next();res.status(403).json({error:'Permission denied: '+key});};}
async function audit(actor,action,target,details={}){await q('INSERT INTO audit_logs(actor_id,action,target_id,details) VALUES($1,$2,$3,$4)',[actor,action,target,details]);}
const safeUser = r=>({id:r.id,role:r.role,username:r.username,email:r.email,full_name:r.full_name,country:r.country,state:r.state,mobile:r.mobile,manager_id:r.manager_id,staff_id:r.staff_id,status:r.status,registration_complete:r.registration_complete,profile:r.profile,created_at:r.created_at});

app.get('/api/health',async(req,res)=>{try{await q('SELECT 1');res.json({ok:true,database:'connected'});}catch(e){res.status(503).json({ok:false,database:'not connected'});}});
app.post('/api/setup',async(req,res)=>{
 try{
  const exists=await q("SELECT id FROM users WHERE role='admin' LIMIT 1");
  if(exists.rowCount) return res.status(409).json({error:'Admin already initialized'});
  const {setup_key,username,password,full_name}=req.body;
  if(!process.env.SETUP_KEY || setup_key!==process.env.SETUP_KEY) return res.status(403).json({error:'Invalid setup key'});
  if(!username||!password||password.length<12) return res.status(400).json({error:'Username and password (minimum 12 characters) required'});
  const hash=await bcrypt.hash(password,12);
  const r=await q("INSERT INTO users(role,username,password_hash,full_name,registration_complete) VALUES('admin',$1,$2,$3,true) RETURNING *",[username,hash,full_name||'System Administrator']);
  res.json({token:tokenFor(r.rows[0]),user:safeUser(r.rows[0])});
 }catch(e){res.status(500).json({error:'Setup failed'});}
});
app.post('/api/auth/login',async(req,res)=>{
 const {username,password,role:requestedRole}=req.body;
 const r=await q('SELECT * FROM users WHERE username=$1',[username||'']);
 if(!r.rowCount || !(await bcrypt.compare(password||'',r.rows[0].password_hash)) || r.rows[0].status!=='active') return res.status(401).json({error:'Invalid login'});
 const u=r.rows[0];
 if(requestedRole && requestedRole!==u.role && !['admin','manager','staff'].includes(u.role)) return res.status(403).json({error:'Wrong login type'});
 res.json({token:tokenFor(u),user:safeUser(u)});
});
app.get('/api/me',auth,(req,res)=>res.json({user:req.user}));

app.get('/api/dashboard',auth,async(req,res)=>{
 const u=req.user; let where='',params=[];
 if(u.role==='manager'){where='WHERE manager_id=$1';params=[u.id];}
 if(u.role==='staff'){where='WHERE staff_id=$1';params=[u.id];}
 const counts={};
 for(const r of ['student','teacher','manager','staff']){
  if(u.role==='student'||u.role==='teacher') {counts[r]=0;continue;}
  let w=where;
  if(r==='manager' && u.role!=='admin'){counts[r]=0;continue;}
  if(!w) {const z=await q('SELECT count(*)::int n FROM users WHERE role=$1',[r]);counts[r]=z.rows[0].n;}
  else {const z=await q(`SELECT count(*)::int n FROM users ${w} AND role='${r}'`,params);counts[r]=z.rows[0].n;}
 }
 res.json({role:u.role,counts});
});

app.get('/api/people/:kind',auth,async(req,res)=>{
 const kind=req.params.kind;
 const map={students:'student',teachers:'teacher',managers:'manager',staff:'staff'};
 if(!map[kind])return res.status(400).json({error:'Invalid category'});
 const key=kind+'.view'; if(!(await can(req,key)))return res.status(403).json({error:'Permission denied'});
 let sql='SELECT * FROM users WHERE role=$1',p=[map[kind]];
 if(req.user.role==='manager'){p.push(req.user.id);sql+=` AND manager_id=$${p.length}`;}
 if(req.user.role==='staff'){p.push(req.user.id);sql+=` AND staff_id=$${p.length}`;}
 if(req.query.country){p.push(req.query.country);sql+=` AND country=$${p.length}`;}
 if(req.query.state){p.push(req.query.state);sql+=` AND state=$${p.length}`;}
 if(req.query.status){p.push(req.query.status);sql+=` AND status=$${p.length}`;}
 sql+=' ORDER BY created_at DESC';
 const r=await q(sql,p);res.json({people:r.rows.map(safeUser)});
});
app.get('/api/geo/:kind',auth,async(req,res)=>{
 const kind=req.params.kind==='teachers'?'teacher':'student';
 let sql="SELECT DISTINCT country FROM users WHERE role=$1 AND country IS NOT NULL AND country<>$2",p=[kind,''];
 if(req.user.role==='manager'){p.push(req.user.id);sql+=` AND manager_id=$${p.length}`;}
 if(req.user.role==='staff'){p.push(req.user.id);sql+=` AND staff_id=$${p.length}`;}
 const r=await q(sql+' ORDER BY country',p);res.json({countries:r.rows.map(x=>x.country)});
});
app.get('/api/geo/:kind/:country/states',auth,async(req,res)=>{
 const kind=req.params.kind==='teachers'?'teacher':'student';
 let sql="SELECT DISTINCT state FROM users WHERE role=$1 AND country=$2 AND state IS NOT NULL AND state<>$3",p=[kind,req.params.country,''];
 if(req.user.role==='manager'){p.push(req.user.id);sql+=` AND manager_id=$${p.length}`;}
 if(req.user.role==='staff'){p.push(req.user.id);sql+=` AND staff_id=$${p.length}`;}
 const r=await q(sql+' ORDER BY state',p);res.json({states:r.rows.map(x=>x.state)});
});

app.post('/api/people',auth,async(req,res)=>{
 const {role:targetRole,username,password,full_name,email,dob,country,state,mobile,profile={}}=req.body;
 if(!['manager','staff'].includes(targetRole))return res.status(400).json({error:'Only manager/staff accounts are created here'});
 if(targetRole==='manager' && req.user.role!=='admin')return res.status(403).json({error:'Admin only'});
 if(targetRole==='staff' && !['admin','manager'].includes(req.user.role))return res.status(403).json({error:'Not permitted'});
 if(targetRole==='staff' && req.user.role==='manager' && !(await can(req,'staff.add')))return res.status(403).json({error:'Permission denied'});
 if(!username||!full_name)return res.status(400).json({error:'Name and username required'});
 // Staff passwords are intentionally set only by Admin, not by Managers.
 const initialPassword=targetRole==='staff' && req.user.role==='manager'?process.env.STAFF_TEMP_PASSWORD:password;
 if(!initialPassword || initialPassword.length<10)return res.status(400).json({error:'Admin must set a staff password (min 10 characters)'});
 const hash=await bcrypt.hash(initialPassword,12);
 const managerId=targetRole==='manager'?null:(req.user.role==='manager'?req.user.id:req.body.manager_id);
 if(targetRole==='staff' && !managerId)return res.status(400).json({error:'Staff must belong to a manager'});
 const r=await q(`INSERT INTO users(role,username,password_hash,full_name,email,dob,country,state,mobile,profile,manager_id,registration_complete)
 VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,true) RETURNING *`,
 [targetRole,username,hash,full_name,email||null,dob||null,country||null,state||null,mobile||null,profile,managerId]);
 await audit(req.user.id,'create_'+targetRole,r.rows[0].id);
 res.status(201).json({user:safeUser(r.rows[0])});
});
app.patch('/api/people/:id',auth,async(req,res)=>{
 const target=(await q('SELECT * FROM users WHERE id=$1',[req.params.id])).rows[0];
 if(!target)return res.status(404).json({error:'Not found'});
 if(req.user.role!=='admin' && target.manager_id!==req.user.id && target.staff_id!==req.user.id)return res.status(403).json({error:'Outside your scope'});
 if(req.user.role!=='admin' && !(await can(req,target.role==='student'?'students.edit':target.role==='teacher'?'teachers.edit':'staff.edit')))return res.status(403).json({error:'Permission denied'});
 const allowed=['full_name','email','dob','country','state','mobile','status','profile','staff_id','manager_id','registration_complete'];
 const sets=[],vals=[];for(const k of allowed)if(req.body[k]!==undefined){vals.push(req.body[k]);sets.push(`${k}=$${vals.length}`);}
 if(!sets.length)return res.json({user:safeUser(target)});
 vals.push(req.params.id);
 const r=await q(`UPDATE users SET ${sets.join(',')},updated_at=NOW() WHERE id=$${vals.length} RETURNING *`,vals);
 await audit(req.user.id,'update_user',target.id,req.body);res.json({user:safeUser(r.rows[0])});
});
app.delete('/api/people/:id',auth,role('admin'),async(req,res)=>{
 await q('DELETE FROM users WHERE id=$1',[req.params.id]);await audit(req.user.id,'delete_user',req.params.id);res.json({ok:true});
});
app.put('/api/permissions/:userId',auth,role('admin','manager'),async(req,res)=>{
 const target=(await q('SELECT * FROM users WHERE id=$1',[req.params.userId])).rows[0];
 if(!target)return res.status(404).json({error:'User not found'});
 if(req.user.role==='manager'){
  if(target.manager_id!==req.user.id || target.role!=='staff')return res.status(403).json({error:'Only your staff can be configured'});
  const own=(await q('SELECT permission_key FROM permissions WHERE user_id=$1 AND allowed=true',[req.user.id])).rows.map(x=>x.permission_key);
  for(const k of req.body.permissions||[])if(!own.includes(k))return res.status(403).json({error:'Cannot grant permission you do not own: '+k});
 }
 await q('DELETE FROM permissions WHERE user_id=$1',[target.id]);
 for(const k of req.body.permissions||[])if(PERMS.includes(k))await q('INSERT INTO permissions(user_id,permission_key,allowed) VALUES($1,$2,true) ON CONFLICT(user_id,permission_key) DO UPDATE SET allowed=true',[target.id,k]);
 await audit(req.user.id,'set_permissions',target.id,{permissions:req.body.permissions||[]});
 res.json({ok:true,permissions:req.body.permissions||[]});
});
app.get('/api/permissions',auth,async(req,res)=>{
 const id=req.query.userId||req.user.id;
 if(req.user.role!=='admin'&&id!==req.user.id){
  const t=await q('SELECT manager_id FROM users WHERE id=$1',[id]);
  if(!t.rowCount||t.rows[0].manager_id!==req.user.id)return res.status(403).json({error:'Not permitted'});
 }
 const r=await q('SELECT permission_key FROM permissions WHERE user_id=$1 AND allowed=true',[id]);
 res.json({permissions:r.rows.map(x=>x.permission_key),available:PERMS});
});

app.post('/api/profile/complete',auth,async(req,res)=>{
 const fields=['full_name','email','dob','country','state','mobile','institute','board_university','class_name'];
 const sets=[],vals=[];
 for(const k of fields)if(req.body[k]!==undefined){vals.push(req.body[k]);sets.push(`${k}=$${vals.length}`);}
 vals.push(JSON.stringify(req.body.profile||{}));sets.push(`profile=$${vals.length}::jsonb`);
 vals.push(req.user.id);
 const r=await q(`UPDATE users SET ${sets.join(',')},registration_complete=true,updated_at=NOW() WHERE id=$${vals.length} RETURNING *`,vals);
 res.json({user:safeUser(r.rows[0])});
});

app.get('/api/subjects',auth,async(req,res)=>{
 const r=await q('SELECT * FROM subjects WHERE owner_id=$1 ORDER BY created_at',[req.user.id]);res.json({subjects:r.rows});
});
app.post('/api/subjects',auth,async(req,res)=>{
 const title=(req.body.title||'').trim();if(!title)return res.status(400).json({error:'Subject name required'});
 const r=await q('INSERT INTO subjects(owner_id,title) VALUES($1,$2) RETURNING *',[req.user.id,title]);res.status(201).json({subject:r.rows[0]});
});
app.patch('/api/subjects/:id',auth,async(req,res)=>{
 const r=await q('UPDATE subjects SET title=$1 WHERE id=$2 AND owner_id=$3 RETURNING *',[(req.body.title||'').trim(),req.params.id,req.user.id]);
 if(!r.rowCount)return res.status(404).json({error:'Subject not found'});res.json({subject:r.rows[0]});
});
app.delete('/api/subjects/:id',auth,async(req,res)=>{await q('DELETE FROM subjects WHERE id=$1 AND owner_id=$2',[req.params.id,req.user.id]);res.json({ok:true});});
app.get('/api/subjects/:id/chapters',auth,async(req,res)=>{
 const r=await q('SELECT * FROM chapters WHERE subject_id=$1 AND owner_id=$2 ORDER BY created_at',[req.params.id,req.user.id]);res.json({chapters:r.rows});
});
app.post('/api/subjects/:id/chapters',auth,async(req,res)=>{
 const title=(req.body.title||'').trim();if(!title)return res.status(400).json({error:'Chapter name required'});
 const r=await q('INSERT INTO chapters(subject_id,owner_id,title) SELECT id,$2,$3 FROM subjects WHERE id=$1 AND owner_id=$2 RETURNING *',[req.params.id,req.user.id,title]);
 if(!r.rowCount)return res.status(404).json({error:'Subject not found'});res.status(201).json({chapter:r.rows[0]});
});
app.get('/api/chapters/:id/details',auth,async(req,res)=>{
 const r=await q('SELECT * FROM chapter_details WHERE chapter_id=$1 AND owner_id=$2 ORDER BY created_at DESC',[req.params.id,req.user.id]);res.json({details:r.rows});
});
app.post('/api/chapters/:id/details',auth,async(req,res)=>{
 const {title,board,class_name,subject,source_text,lesson_json={},file_name,published=false}=req.body;
 const r=await q(`INSERT INTO chapter_details(chapter_id,owner_id,title,board,class_name,subject,source_text,lesson_json,file_name,published)
 SELECT id,$2,$3,$4,$5,$6,$7,$8,$9,$10 FROM chapters WHERE id=$1 AND owner_id=$2 RETURNING *`,
 [req.params.id,req.user.id,title||'Chapter Details',board||null,class_name||null,subject||null,source_text||null,lesson_json,file_name||null,published]);
 if(!r.rowCount)return res.status(404).json({error:'Chapter not found'});res.status(201).json({detail:r.rows[0]});
});
app.delete('/api/chapter-details/:id',auth,async(req,res)=>{await q('DELETE FROM chapter_details WHERE id=$1 AND owner_id=$2',[req.params.id,req.user.id]);res.json({ok:true});});

app.post('/api/ai/teach',auth,async(req,res)=>{
 if(!process.env.OPENAI_API_KEY)return res.status(503).json({error:'AI provider key is not configured on server'});
 const {prompt,model='gpt-4o-mini'}=req.body;
 try{
  const response=await fetch('https://api.openai.com/v1/chat/completions',{method:'POST',headers:{'Content-Type':'application/json','Authorization':`Bearer ${process.env.OPENAI_API_KEY}`},body:JSON.stringify({model,messages:[{role:'system',content:'You are a careful, age-appropriate teaching assistant. Explain step by step and do not invent facts.'},{role:'user',content:String(prompt||'').slice(0,30000)}],temperature:0.3})});
  const data=await response.json();if(!response.ok)return res.status(502).json({error:data.error?.message||'AI request failed'});
  res.json({answer:data.choices?.[0]?.message?.content||''});
 }catch(e){res.status(502).json({error:'AI service unavailable'});}
});

app.get('/api/audit',auth,role('admin'),async(req,res)=>{const r=await q('SELECT * FROM audit_logs ORDER BY created_at DESC LIMIT 300');res.json({logs:r.rows});});
app.get('*',(req,res)=>res.sendFile(path.join(__dirname,'public','index.html')));

initDatabase()
 .then(()=>{
  app.listen(PORT,()=>console.log(`Raju Coaching server running on ${PORT}`));
 })
 .catch((err)=>{
  console.error('Database initialization failed:',err);
  process.exit(1);
 });
