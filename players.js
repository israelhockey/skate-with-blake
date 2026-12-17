/* Skate With Blake coach board: player profiles, notes and videos.
   Loaded after the main coach script; it uses that script's helpers
   ($, $$, esc, toast, COACH_KEY, LIVE, board, lessonOf, slotOf, fmtDay, fmtTime, LEVELS, SKILLS, TRACKS, smsHref). */

let PLAYERS=[], ENTRIES=[], openPlayerId="", playerQuery="";

async function loadPlayers(){
  if(!COACH_KEY)return;
  try{const d=await SWB.api("coach_players",{k:COACH_KEY});PLAYERS=d.profiles||[];ENTRIES=d.entries||[];renderPlayers()}
  catch(e){$("#playerList").innerHTML=`<div class="empty">Couldn't load players. Tap Refresh to try again.</div>`}
}
const pById=id=>PLAYERS.find(p=>p.id===id);
const entriesFor=id=>ENTRIES.filter(e=>e.profileId===id);
const profileForRequest=reqId=>PLAYERS.find(p=>(p.requestIds||[]).includes(reqId));
const pName=p=>`${p.first||""} ${p.last||""}`.trim();
const pLevel=p=>(LEVELS.find(l=>l.id===p.level)||{}).name||"";
function lessonsFor(p){
  return (p.requestIds||[]).map(id=>{const c=lessonOf(id);return c&&board.lessons[c[0]]?.status==="confirmed"?c[0]:null})
    .filter(Boolean).filter((v,i,a)=>a.indexOf(v)===i).sort().reverse();
}
const shortDay=d=>fmtDay(d,{weekday:"short",month:"short",day:"numeric"});
const todayYmd=()=>SWB.ymd(new Date());

/* ---------- List ---------- */
function renderPlayers(){
  if(!$("#playerList"))return;
  const list=$("#playerList"),detail=$("#playerDetail");
  const p=openPlayerId&&pById(openPlayerId);
  $("#view-players").classList.toggle("has-detail",!!p);
  const q=playerQuery.trim().toLowerCase();
  const rows=PLAYERS.filter(x=>!q||pName(x).toLowerCase().includes(q))
    .map(x=>{const es=entriesFor(x.id);return {x,last:es[0]?.date||"",n:lessonsFor(x).length,vids:es.filter(e=>e.kind==="video").length}})
    .sort((a,b)=>(b.last||"").localeCompare(a.last||"")||pName(a.x).localeCompare(pName(b.x)));
  list.innerHTML=rows.length?rows.map(({x,last,n,vids})=>`<button class="pl-row${x.id===openPlayerId?" on":""}" data-player="${x.id}" type="button">
      <span class="pl-name">${esc(pName(x))}${x.age?` <small>(${esc(String(x.age))})</small>`:""}</span>
      <span class="pl-meta">${esc(TRACKS[x.track]?.name||"")}${pLevel(x)?`, ${esc(pLevel(x))}`:""}</span>
      <span class="pl-meta">${n} lesson${n===1?"":"s"}${vids?`, ${vids} video${vids===1?"":"s"}`:""}${last?`. Last update ${shortDay(last)}`:". No notes yet"}</span>
    </button>`).join(""):`<div class="empty">${q?"No players match that name.":"Players show up here when they book. Tap New player to add someone."}</div>`;
  // keep a half-written note and the open Add tab when the profile re-renders
  const nf=$("#noteForm"),keep=nf&&nf.dataset.pid===openPlayerId?{body:nf.body.value,date:nf.date.value,video:!$("#videoForm").hidden}:null;
  detail.innerHTML=p?profileHtml(p):"";
  const nf2=$("#noteForm");if(nf2){nf2.dataset.pid=openPlayerId;if(keep){nf2.body.value=keep.body;nf2.date.value=keep.date;if(keep.video)$('[data-addkind="video"]').click()}}
}

/* ---------- Profile ---------- */
function profileHtml(p){
  const es=entriesFor(p.id),ls=lessonsFor(p),youth=p.track==="youth";
  const contact=p.contact||{};
  const skills=p.skills||{};
  return `<button class="btn-quiet back" data-pback type="button">All players</button>
  <div class="pf-top">
    <h3>${esc(pName(p))}${p.age?` <small>(${esc(String(p.age))})</small>`:""}</h3>
    <div class="chips"><span class="chip ${esc(p.track||"")}">${esc(TRACKS[p.track]?.name||"Player")}</span>${pLevel(p)?`<span class="chip">${esc(pLevel(p))}</span>`:""}${p.position?`<span class="chip">${esc(p.position)}</span>`:""}${p.shoots?`<span class="chip">Shoots ${esc(p.shoots.toLowerCase())}</span>`:""}</div>
    <p class="pf-contact">${youth&&contact.name?`${esc(contact.name)}, `:""}${contact.phone?`<a href="tel:${esc(contact.phone.replace(/[^\d+]/g,""))}">${esc(contact.phone)}</a>`:"No phone"}${contact.email?`, ${esc(contact.email)}`:""}</p>
    <div class="req-acts">
      ${contact.phone?`<a class="btn btn-red btn-sm" href="${smsHref({contact},progressMsg(p))}" data-sent="${p.id}">Send progress</a>`:""}
      <a class="btn btn-line btn-sm" href="${SWB.playerUrl(p.token)}" target="_blank" rel="noopener">Player page</a>
      <button class="btn btn-line btn-sm" data-pedit="${p.id}" type="button">Edit</button>
    </div>
    ${p.lastSent?`<p class="req-hint">Progress last sent ${shortDay(p.lastSent.slice(0,10))}.</p>`:""}
  </div>

  <section class="pf-sec">
    <div class="seg pf-seg" role="group" aria-label="Add to profile"><button type="button" data-addkind="note" aria-pressed="true">Add note</button><button type="button" data-addkind="video" aria-pressed="false">Add video</button></div>
    <form class="pf-add" id="noteForm" data-kind="note">
      <div class="fl-row"><label class="fl"><span>Lesson date</span><input class="in" type="date" name="date" value="${ls[0]&&ls[0].slice(0,10)<=todayYmd()?ls[0].slice(0,10):todayYmd()}"></label></div>
      <label class="fl"><span>Note</span><textarea class="in ta" name="body" rows="4" placeholder="What you worked on, what's improving, what to practice at home"></textarea></label>
      <label class="check-in"><input type="checkbox" name="shared" checked> Show on ${esc(p.first)}'s page</label>
      <div class="pf-foot"><button class="btn btn-red btn-sm" type="submit">Save note</button></div>
    </form>
    <form class="pf-add" id="videoForm" data-kind="video" hidden>
      <label class="fl"><span>Video (short clips work best)</span><input class="in file" type="file" name="file" accept="video/*"></label>
      <div class="fl-row"><label class="fl"><span>Lesson date</span><input class="in" type="date" name="date" value="${todayYmd()}"></label></div>
      <label class="fl"><span>Caption (optional)</span><input class="in" name="body" placeholder="e.g. Crossovers, much better knee bend"></label>
      <label class="check-in"><input type="checkbox" name="shared" checked> Show on ${esc(p.first)}'s page</label>
      <div class="up-prog" id="upProg" hidden><div class="bar"><span></span></div><p></p></div>
      <div class="pf-foot"><button class="btn btn-red btn-sm" type="submit" id="upBtn">Upload video</button></div>
    </form>
  </section>

  <section class="pf-sec">
    <h4>Goals</h4>
    <ul class="goals">${(p.goals||[]).map((g,i)=>`<li><span>${esc(g)}</span><button class="x" type="button" data-goaldel="${i}" aria-label="Remove goal">×</button></li>`).join("")||`<li class="muted">No goals yet.</li>`}</ul>
    <form class="goal-add" id="goalForm"><input class="in" name="goal" placeholder="Add a goal, e.g. Make the 14U AA team" maxlength="140"><button class="btn btn-line btn-sm" type="submit">Add</button></form>
  </section>

  <section class="pf-sec">
    <h4>Skills <small>tap to rate, 1 to 5</small></h4>
    <div class="skills">${SKILLS.map(k=>`<div class="sk"><span>${esc(k.name)}</span><div class="dots" role="group" aria-label="${esc(k.name)} rating">${[1,2,3,4,5].map(n=>`<button type="button" class="dot${(skills[k.id]||0)>=n?" on":""}" data-skill="${k.id}" data-val="${n}" aria-label="${n} of 5" aria-pressed="${skills[k.id]===n}"></button>`).join("")}</div></div>`).join("")}</div>
  </section>

  <section class="pf-sec">
    <h4>Progress ${es.length?`<small>${es.length} update${es.length===1?"":"s"}</small>`:""}</h4>
    ${es.length?`<ol class="tl">${es.map(entryHtml).join("")}</ol>`:`<p class="muted">Notes and videos you add show up here, newest first.</p>`}
  </section>

  <section class="pf-sec">
    <h4>Lessons</h4>
    ${ls.length?`<ul class="pl-lessons">${ls.map(sid=>{const s=slotOf(sid);return `<li>${s?`${shortDay(s.date)}, ${fmtTime(s.start)}`:esc(sid.replace("T"," "))}</li>`}).join("")}</ul>`:`<p class="muted">No confirmed lessons on the board yet.</p>`}
  </section>
  <button class="btn-quiet btn-out pf-del" data-pdel="${p.id}" type="button">Delete player</button>`;
}
function entryHtml(e){
  return `<li class="tl-i${e.shared?"":" private"}">
    <div class="tl-h"><b>${shortDay(e.date)}</b><span>${e.kind==="video"?"Video":"Note"}${e.shared?"":", private"}</span></div>
    ${e.kind==="video"&&e.videoPath?`<video controls playsinline preload="metadata" src="${SWB.videoUrl(e.videoPath)}#t=0.1"></video>`:""}
    ${e.body?`<p>${esc(e.body).replace(/\n/g,"<br>")}</p>`:""}
    <div class="tl-a"><button class="btn-quiet" data-eshare="${e.id}" type="button">${e.shared?"Hide from player":"Show to player"}</button><button class="btn-quiet btn-out" data-edel="${e.id}" type="button">Delete</button></div>
  </li>`;
}
function progressMsg(p){
  const youth=p.track==="youth",to=youth&&p.contact?.name?p.contact.name.split(/\s+/)[0]:p.first;
  const last=entriesFor(p.id).find(e=>e.shared);
  const vid=entriesFor(p.id).some(e=>e.shared&&e.kind==="video");
  const lines=[`Hi ${to}! Coach Blake here. Here's ${youth?`${p.first}'s`:"your"} progress page${vid?", with video":""}:`,SWB.playerUrl(p.token)];
  if(last&&last.kind==="note"&&last.body)lines.splice(1,0,`From ${shortDay(last.date)}: ${last.body.length>220?last.body.slice(0,217)+"...":last.body}`);
  return lines.join("\n");
}
function openPlayer(id){openPlayerId=id;renderPlayers();if(innerWidth<=920)scrollTo({top:0})}

/* ---------- Saving ---------- */
async function savePlayer(p,msg){
  try{const saved=await SWB.api("coach_save_player",{k:COACH_KEY,profile:p});
    const i=PLAYERS.findIndex(x=>x.id===saved.id);if(i>=0)PLAYERS[i]=saved;else PLAYERS.push(saved);
    renderPlayers();if(msg)toast(msg);return saved}
  catch(e){toast("Couldn't save. Check your connection.");return null}
}
async function saveEntry(entry,msg){
  const saved=await SWB.api("coach_save_entry",{k:COACH_KEY,entry});
  const i=ENTRIES.findIndex(x=>x.id===saved.id);if(i>=0)ENTRIES[i]=saved;else ENTRIES.unshift(saved);
  ENTRIES.sort((a,b)=>b.date.localeCompare(a.date)||b.createdAt.localeCompare(a.createdAt));
  renderPlayers();if(msg)toast(msg);return saved;
}
async function deleteFile(path){
  if(!path)return;
  try{await fetch(`${CONFIG.supabaseUrl}/storage/v1/object/player-videos/${path}`,{method:"DELETE",headers:{apikey:CONFIG.supabaseKey}})}catch(e){}
}

/* ---------- Video: shrink on the phone, then upload ---------- */
const MAX_UPLOAD=50*1024*1024;
function pickMime(){
  if(!window.MediaRecorder)return "";
  return ["video/mp4;codecs=avc1.42E01F,mp4a.40.2","video/mp4;codecs=avc1","video/mp4","video/webm;codecs=vp9,opus","video/webm;codecs=vp8,opus","video/webm"].find(m=>{try{return MediaRecorder.isTypeSupported(m)}catch(e){return false}})||"";
}
/* Re-records the clip at up to 720p, H.264 where the phone supports it, so it is small
   and plays on iPhone and Android. Takes about as long as the clip. */
async function shrinkVideo(file,onProgress){
  const mime=pickMime();const cnv=document.createElement("canvas");
  if(!mime||!cnv.captureStream)return null;
  const url=URL.createObjectURL(file);const v=document.createElement("video");
  v.src=url;v.playsInline=true;v.preload="auto";v.muted=false;
  try{
    await new Promise((res,rej)=>{v.onloadedmetadata=res;v.onerror=()=>rej(new Error("can't read video"));setTimeout(()=>rej(new Error("timeout")),15000)});
    const dur=v.duration;if(!(dur>0)||dur>300)return null;
    const sc=Math.min(1,1280/Math.max(v.videoWidth,v.videoHeight));
    const w=Math.max(2,Math.round(v.videoWidth*sc/2)*2),h=Math.max(2,Math.round(v.videoHeight*sc/2)*2);
    cnv.width=w;cnv.height=h;const ctx=cnv.getContext("2d");
    const stream=cnv.captureStream(30);
    let ac=null;
    try{ac=new (window.AudioContext||window.webkitAudioContext)();const src=ac.createMediaElementSource(v);const dst=ac.createMediaStreamDestination();src.connect(dst);dst.stream.getAudioTracks().forEach(t=>stream.addTrack(t))}catch(e){ac=null}
    const rec=new MediaRecorder(stream,{mimeType:mime,videoBitsPerSecond:1800000,audioBitsPerSecond:96000});
    const chunks=[];rec.ondataavailable=e=>{if(e.data&&e.data.size)chunks.push(e.data)};
    const done=new Promise(res=>{rec.onstop=res});
    let stop=false;
    const draw=()=>{if(stop)return;ctx.drawImage(v,0,0,w,h);onProgress&&onProgress(Math.min(1,v.currentTime/dur));
      if(v.requestVideoFrameCallback)v.requestVideoFrameCallback(draw);else requestAnimationFrame(draw)};
    try{if(ac&&ac.state==="suspended")await ac.resume();await v.play()}
    catch(e){v.muted=true;await v.play()}
    ctx.drawImage(v,0,0,w,h);rec.start(250);draw();
    await new Promise(res=>{v.onended=res});
    stop=true;rec.stop();await done;
    stream.getTracks().forEach(t=>t.stop());if(ac)ac.close();
    const type=mime.split(";")[0];const blob=new Blob(chunks,{type});
    if(blob.size<10000)return null;
    return {blob,type,ext:type==="video/webm"?"webm":"mp4"};
  }catch(e){return null}
  finally{URL.revokeObjectURL(url)}
}
function uploadBlob(path,blob,type,onProgress){
  return new Promise((res,rej)=>{
    const x=new XMLHttpRequest();x.open("POST",`${CONFIG.supabaseUrl}/storage/v1/object/player-videos/${path}`);
    x.setRequestHeader("apikey",CONFIG.supabaseKey);x.setRequestHeader("Content-Type",type);x.setRequestHeader("x-upsert","false");
    x.upload.onprogress=e=>{if(e.lengthComputable)onProgress(e.loaded/e.total)};
    x.onload=()=>x.status>=200&&x.status<300?res():rej(new Error(`Upload failed (${x.status})`));
    x.onerror=()=>rej(new Error("Upload failed"));x.send(blob);
  });
}
async function addVideo(p,form){
  const file=form.file.files[0];if(!file){toast("Pick a video first");return}
  const prog=$("#upProg"),bar=$(".bar span",prog),txt=$("p",prog),btn=$("#upBtn");
  const show=(f,t)=>{prog.hidden=false;bar.style.width=Math.round(f*100)+"%";txt.textContent=t};
  btn.disabled=true;
  try{
    show(0,"Shrinking video…");
    let out=await shrinkVideo(file,f=>show(f*.6,"Shrinking video…"));
    if(!out||out.blob.size>file.size&&file.size<=MAX_UPLOAD){
      const ext=(file.name.split(".").pop()||"").toLowerCase();
      out={blob:file,type:file.type||"video/mp4",ext:["mp4","mov","webm","m4v"].includes(ext)?ext:(file.type==="video/quicktime"?"mov":"mp4")};
    }
    if(out.blob.size>MAX_UPLOAD)throw new Error("That video is too big (over 50 MB). Trim it to a short clip and try again.");
    show(.6,"Uploading…");
    const path=await SWB.api("coach_upload_ticket",{k:COACH_KEY,ext:out.ext});
    await uploadBlob(path,out.blob,out.type,f=>show(.6+f*.4,`Uploading… ${Math.round(f*100)}%`));
    await saveEntry({profileId:p.id,kind:"video",date:form.date.value||todayYmd(),body:form.body.value.trim(),videoPath:path,shared:form.shared.checked},"Video added");
    const mb=(out.blob.size/1048576).toFixed(1);
    setTimeout(()=>toast(`Video added (${mb} MB)`),50);
  }catch(e){prog.hidden=false;bar.style.width="0";txt.textContent=e.message||"Upload failed. Try again.";btn.disabled=false}
}

/* ---------- Edit / new player ---------- */
function openPlayerForm(p){
  const isNew=!p;p=p||{track:"adult",contact:{}};
  const opt=(v,l,sel)=>`<option value="${v}"${sel?" selected":""}>${l}</option>`;
  $("#dlgTitle").textContent=isNew?"New player":"Edit player";
  $("#dlgBody").innerHTML=`<form id="pForm" class="add-form" novalidate>
    <div class="fl-row"><label class="fl"><span>First name</span><input class="in" name="first" value="${esc(p.first||"")}" required></label>
    <label class="fl"><span>Last name</span><input class="in" name="last" value="${esc(p.last||"")}"></label></div>
    <div class="fl-row"><label class="fl"><span>Adult or youth</span><select class="sel" name="track">${opt("adult","Adult",p.track==="adult")}${opt("youth","Youth",p.track==="youth")}</select></label>
    <label class="fl yo"><span>Age</span><input class="in" name="age" type="number" inputmode="numeric" value="${esc(p.age==null?"":String(p.age))}"></label></div>
    <div class="fl-row"><label class="fl"><span>Level</span><select class="sel" name="level"></select></label></div>
    <div class="fl-row"><label class="fl"><span>Position</span><select class="sel" name="position">${["Forward","Defense","Goalie","Not sure"].map(x=>opt(x,x,p.position===x)).join("")}</select></label>
    <label class="fl"><span>Shoots</span><select class="sel" name="shoots">${["Left","Right","Not sure"].map(x=>opt(x,x,p.shoots===x)).join("")}</select></label></div>
    <label class="fl yo"><span>Parent name</span><input class="in" name="parent" value="${esc(p.track==="youth"?p.contact?.name||"":"")}"></label>
    <div class="fl-row"><label class="fl"><span>Phone</span><input class="in" name="phone" type="tel" value="${esc(p.contact?.phone||"")}"></label>
    <label class="fl"><span>Email</span><input class="in" name="email" type="email" value="${esc(p.contact?.email||"")}"></label></div>
    <p class="pf-err" id="pErr" hidden></p>
    <div class="msg-a" style="margin-top:14px"><button class="btn btn-red btn-sm" type="submit">${isNew?"Add player":"Save"}</button></div></form>`;
  const f=$("#pForm");
  const sync=()=>{const tr=f.track.value;f.level.innerHTML=LEVELS.filter(l=>l.track===tr).map(l=>opt(l.id,l.name,l.id===p.level)).join("");$$(".yo",f).forEach(x=>x.hidden=tr!=="youth")};
  f.track.addEventListener("change",sync);sync();
  f.addEventListener("submit",async e=>{
    e.preventDefault();const v=k=>(f[k].value||"").trim();
    if(!v("first")){$("#pErr").hidden=false;$("#pErr").textContent="Add a first name.";return}
    const youth=v("track")==="youth";
    const next={...(isNew?{goals:[],skills:{}}:p),first:v("first"),last:v("last"),track:v("track"),level:v("level"),position:v("position"),shoots:v("shoots"),
      age:youth&&v("age")?Number(v("age")):null,contact:{...(p.contact||{}),name:youth?v("parent"):`${v("first")} ${v("last")}`.trim(),phone:v("phone"),email:v("email")}};
    const saved=await savePlayer(next,isNew?"Player added":"Saved");
    if(saved){$("#dlg").close();openPlayer(saved.id)}
  });
  $("#dlg").showModal();
}

/* ---------- Events ---------- */
document.addEventListener("click",async e=>{
  const q=s=>e.target.closest(s);let b;
  if(b=q("[data-player]")){openPlayer(b.dataset.player);return}
  if(q("[data-pback]")){openPlayerId="";renderPlayers();return}
  if(q("#newPlayerBtn")){openPlayerForm(null);return}
  if(b=q("[data-pedit]")){openPlayerForm(pById(b.dataset.pedit));return}
  if(b=q("[data-openprofile]")){const p=profileForRequest(b.dataset.openprofile);if(!p){toast("Profile is still loading. Try again in a second.");loadPlayers();return}
    if($("#dlg").open)$("#dlg").close();location.hash="#players";openPlayer(p.id);return}
  if(b=q("[data-addkind]")){$$("[data-addkind]").forEach(x=>x.setAttribute("aria-pressed",x===b));$("#noteForm").hidden=b.dataset.addkind!=="note";$("#videoForm").hidden=b.dataset.addkind!=="video";return}
  const p=openPlayerId&&pById(openPlayerId);if(!p)return;
  if(b=q("[data-skill]")){const id=b.dataset.skill,val=Number(b.dataset.val);const skills={...(p.skills||{})};skills[id]=skills[id]===val?val-1:val;if(!skills[id])delete skills[id];
    p.skills=skills;renderPlayers();savePlayer({...p,skills});return}
  if(b=q("[data-goaldel]")){const goals=(p.goals||[]).filter((_,i)=>i!==Number(b.dataset.goaldel));await savePlayer({...p,goals},"Goal removed");return}
  if(b=q("[data-eshare]")){const en=ENTRIES.find(x=>x.id===b.dataset.eshare);if(en)await saveEntry({id:en.id,shared:!en.shared},en.shared?"Hidden from player":"Shown to player");return}
  if(b=q("[data-edel]")){const en=ENTRIES.find(x=>x.id===b.dataset.edel);if(!en||!confirm(`Delete this ${en.kind}? This can't be undone.`))return;
    try{const vp=await SWB.api("coach_delete_entry",{k:COACH_KEY,entry_id:en.id});await deleteFile(vp);ENTRIES=ENTRIES.filter(x=>x.id!==en.id);renderPlayers();toast("Deleted")}catch(err){toast("Couldn't delete. Try again.")}return}
  if(b=q("[data-pdel]")){if(!confirm(`Delete ${pName(p)}'s profile, notes and videos? Their bookings stay. This can't be undone.`))return;
    try{const paths=await SWB.api("coach_delete_player",{k:COACH_KEY,profile_id:p.id});await Promise.all((paths||[]).map(deleteFile));
      PLAYERS=PLAYERS.filter(x=>x.id!==p.id);ENTRIES=ENTRIES.filter(x=>x.profileId!==p.id);openPlayerId="";renderPlayers();toast("Player deleted")}catch(err){toast("Couldn't delete. Try again.")}return}
});
document.addEventListener("click",e=>{const a=e.target.closest("[data-sent]");if(!a)return;const p=pById(a.dataset.sent);if(!p)return;
  setTimeout(()=>savePlayer({...p,lastSent:new Date().toISOString()}),400)},true);
document.addEventListener("submit",async e=>{
  const f=e.target,p=openPlayerId&&pById(openPlayerId);
  if(f.id==="noteForm"&&p){e.preventDefault();const body=f.body.value.trim();if(!body){toast("Write a note first");return}
    const btn=$("button[type=submit]",f);btn.disabled=true;
    try{f.body.value="";await saveEntry({profileId:p.id,kind:"note",date:f.date.value||todayYmd(),body,shared:f.shared.checked},"Note saved")}catch(err){f.body.value=body;toast("Couldn't save. Try again.");btn.disabled=false}return}
  if(f.id==="videoForm"&&p){e.preventDefault();addVideo(p,f);return}
  if(f.id==="goalForm"&&p){e.preventDefault();const g=f.goal.value.trim();if(!g)return;await savePlayer({...p,goals:[...(p.goals||[]),g]},"Goal added");return}
});
document.addEventListener("input",e=>{if(e.target.id==="playerSearch"){playerQuery=e.target.value;renderPlayers()}});
