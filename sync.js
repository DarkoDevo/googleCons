// Signing in, and the same shortcuts and stars on every device. Without signing
// in nothing here is used, and nothing leaves the device.
(()=>{
// Both are public by design; what protects the data is the lock on the table
// (supabase/migrations). Never put a secret key here.
const URL_="https://uviwblwtdptilmxtpezf.supabase.co", KEY="sb_publishable_iOUSg7dq--qdanErmBg7vQ_95OkV6hS";
const HERE=location.origin+location.pathname.replace(/index\.html$/,"");
// A link can carry a sign-in, and anybody can make one for their own account:
// ask first, or this device's shortcuts would go to them.
const db=supabase.createClient(URL_,KEY,{auth:{detectSessionInUrl:(_,p)=>{
 if(!p.access_token)return !!p.error_description;
 let who="";try{who=JSON.parse(atob(p.access_token.split(".")[1].replace(/-/g,"+").replace(/_/g,"/"))).email||"";}catch{}
 const yes=confirm("Sign in on this device as "+(who||"an unknown account")+"? Choose Cancel if that is not you.");
 if(!yes)history.replaceState(null,"",HERE);return yes;}}});
let session=null,current=null,timer=null,mode="in",closed=false;

const words=e=>{const m=(e&&e.message)||"";
 if(/invalid login/i.test(m))return "That email and password do not match.";
 if(/not confirmed/i.test(m))return "Open the link in the email from Supabase first, then sign in here.";
 if(/not authorized/i.test(m))return "Supabase only sends email to members of the project’s team.";
 if(/rate limit|security purposes/i.test(m))return "Too many tries. Wait a while, then try again.";
 if(/signups? not allowed|signup.*disabled/i.test(m))return "New accounts are switched off.";
 if(/fetch|network|load failed|timeout/i.test(m)||e?.status>=500)return "Could not reach the sync service. Your shortcuts are safe on this device.";
 return m||"That did not work.";};
const say=(text,bad)=>{const s=byId("syncSays");s.textContent=text;s.style.color=bad?"#ffb4a8":"";};

/** What an item may look like. Anything else from outside is left out. */
const fine=(key,v)=>v===null||(key.startsWith("f:")?typeof v==="boolean":key.startsWith("s:")&&typeof v==="object"&&typeof v.name==="string"&&!!v.name&&typeof v.url==="string"&&v.url===address(v.url)&&[v.desc,v.icon,v.section].every(x=>x===undefined||typeof x==="string"));

const failed=(error,status)=>Object.assign(new Error(error.message),{status});
async function read(){const rows=[];
 for(let from=0;;from+=1000){const {data,error,status}=await db.from("hub_items").select("key,value,changed").order("key").range(from,from+999);if(error)throw failed(error,status);rows.push(...data);if(data.length<1000)return rows;}}

/** Whether everything is there. One at a time: who asks meanwhile gets that one. */
const run=()=>current??=once().finally(()=>{current=null;});
async function once(){
 if(!session)return true;let good=true;
 try{
  const me=session.user.id;const mine=()=>session&&session.user.id===me;
  const rows=await read();if(!mine())return false;reload();
  // First time: what is on this device joins the account. After another
  // person's account: theirs is put aside, for when they are back.
  let {owner,items,dirty}=store;
  if(owner===null)dirty=Object.keys(items);else if(owner!==me){localStorage.setItem("gh-items-"+owner,JSON.stringify(store));
   ({items,dirty}=JSON.parse(localStorage.getItem("gh-items-"+me))||{items:{},dirty:[]});}
  items={...items};const left=new Set(dirty);
  for(const r of rows){if(!fine(r.key,r.value))continue;
   if(!left.has(r.key)||r.changed>(items[r.key]?.t??0)){items[r.key]={v:r.value,t:r.changed};left.delete(r.key);}}
  if(!commit({owner:me,items,dirty:[...left]}))throw new Error("This device could not save it.");
  const send=store.dirty.map(key=>({user_id:me,key,value:store.items[key].v,changed:store.items[key].t}));
  for(let i=0;i<send.length;i+=500){const {error,status}=await db.from("hub_items").upsert(send.slice(i,i+500),{onConflict:"user_id,key"});if(error)throw failed(error,status);}
  if(!mine())return false;
  // One that was changed meanwhile still has to go.
  const sent=new Map(send.map(r=>[r.key,r.changed]));reload();if(store.owner!==me)return false;
  commit({...store,dirty:store.dirty.filter(k=>store.items[k].t!==sent.get(k))});
  if(store.dirty.length)setTimeout(soon,0);
  say("Synced at "+new Date().toLocaleTimeString([], {hour:"2-digit",minute:"2-digit"})+".");
 }catch(e){good=false;say(words(e),true);}
 return good;}
function soon(){if(!session)return;clearTimeout(timer);timer=setTimeout(run,800);}
window.hubChanged=soon;

function show(){
 byId("syncIn").style.display=session&&mode!=="new"?"":"none";byId("syncOut").style.display=session&&mode!=="new"?"none":"";
 if(session)byId("syncWho").textContent=session.user.email||"";
 const fresh=mode==="new";
 byId("syncEmail").style.display=byId("syncEmailLabel").style.display=fresh?"none":"";
 byId("syncPassword").autocomplete=fresh?"new-password":"current-password";
 byId("syncGo").textContent=fresh?"Save new password":"Sign in";
 byId("syncNew").style.display=fresh||closed?"none":"";byId("syncForgot").style.display=fresh?"none":"";}

const form=byId("syncOut");
/** One thing at a time, and always an answer. */
async function act(work){const all=[...document.querySelectorAll("#sync button")];all.forEach(b=>b.disabled=true);say("One moment…");
 try{await work();}catch(e){say(words(e),true);}finally{all.forEach(b=>b.disabled=false);}}
const email=()=>{const e=byId("syncEmail").value.trim();if(!/^\S+@\S+\.\S+$/.test(e))throw new Error("Type your email address first.");return e;};
const password=()=>{const p=byId("syncPassword").value;if(p.length<8)throw new Error("The password needs at least 8 characters.");return p;};
const must=({data,error})=>{if(error)throw error;return data;};
form.addEventListener("submit",e=>{e.preventDefault();act(async()=>{
 if(mode==="new"){must(await db.auth.updateUser({password:password()}));mode="in";byId("syncPassword").value="";show();say("Password saved. Use it to sign in on your other devices.");return;}
 const mail=email(),p=byId("syncPassword").value;if(!p)throw new Error("Type your password.");
 must(await db.auth.signInWithPassword({email:mail,password:p}));byId("syncPassword").value="";});});
byId("syncNew").onclick=()=>act(async()=>{const d=must(await db.auth.signUp({email:email(),password:password(),options:{emailRedirectTo:HERE}}));
 if(!d.session)say("Almost done: open the link in the email you get, then come back and press Sign in.");});
byId("syncForgot").onclick=()=>act(async()=>{must(await db.auth.resetPasswordForEmail(email(),{redirectTo:HERE}));say("Open the link in the email you get. It asks for a new password.");});
byId("syncNow").onclick=()=>act(run);
byId("syncLeave").onclick=()=>act(async()=>{
 // Twice: the first may have begun before the last change.
 if((!await run()||store.dirty.length&&!await run())&&!confirm("The last changes could not be synced. Sign out anyway? They stay on this device."))return;
 // Only here: the other devices stay signed in.
 must(await db.auth.signOut({scope:"local"}));say("Signed out. Your shortcuts are still on this device.");});
byId("settingsBtn").addEventListener("click",()=>{if(!session)fetch(URL_+"/auth/v1/settings",{headers:{apikey:KEY}}).then(r=>r.json()).then(s=>{closed=!!s.disable_signup;show();}).catch(()=>{});});

db.auth.onAuthStateChange((event,s)=>{const before=session?.user.id;session=s;
 if(event==="PASSWORD_RECOVERY"){mode="new";byId("modal").classList.add("show");say("Choose a new password.");}
 show();
 // Not inside this callback: the library waits for it to end.
 if(s&&s.user.id!==before)setTimeout(run,0);});
document.addEventListener("visibilitychange",()=>{if(!document.hidden)soon();});
addEventListener("online",soon);
const problem=new URLSearchParams(location.hash.slice(1)).get("error_description");
if(problem){byId("modal").classList.add("show");say(problem+". Ask for a new email.",true);history.replaceState(null,"",HERE);}
show();
})();
