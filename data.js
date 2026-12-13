/* =====================================================================
   Skate With Blake — shared data for the booking page and coach page.
   Everything content-like lives here so the backend can replace it with
   API data later without touching the UI code.
   ===================================================================== */
const SWB = (() => {

  const CONFIG = {
    location: "StarCenter Northlake",
    locationFull: "Children's Health StarCenter Multisport Northlake",
    address: "13850 Chadwick Pkwy, Northlake, TX 76262",
    mapsUrl: "https://maps.google.com/?q=13850+Chadwick+Pkwy+Northlake+TX+76262",
    timezone: "America/Chicago",
    draftKey: "swb-booking-draft-v2",
    requestsKey: "swb-requests-v1",     // demo only: requests sent from this browser
    boardKey: "swb-coach-board-v1",     // demo only: coach page state
    groupMax: 4,
    paymentMethods: "Zelle or Venmo",
    // TODO(client): fill in to have them appear in confirmation messages
    zelle: "",   // e.g. "(817) 555-0100"
    venmo: "",   // e.g. "@ChrisBlake"
    /* Google Calendar connection on the coach page.
       Paste the OAuth Web client ID from Google Cloud Console (APIs & Services >
       Credentials). Authorized JavaScript origin: https://skatewithblake.com
       Until this is set, the coach page still offers per-lesson "Add to Google
       Calendar" links and an .ics download. */
    googleClientId: "",
    supabaseUrl: "https://qgmdscxfplgulisbfqlt.supabase.co",
    supabaseKey: "sb_publishable_3VihORaeFIigVODL4IorcA_JB3t28NY",
    coachKeyStore: "swb-coach-key",
    pricesKey: "swb-prices-v1",
    sessionsKey: "swb-protime-v1",
    /* New-booking emails to Chris, sent through FormSubmit (formsubmit.co).
       After the first email is activated, this can be swapped for the private
       alias FormSubmit gives, so the address isn't in the page source. */
    notifyEmail: "Skatewithblake7@gmail.com",
    lessonCalendarName: "Skate With Blake lesson",
  };

  /* Lesson types and pricing. 60-minute sessions, ice included, Northlake only. */
  const LESSON_TYPES = [
    { id:"private", name:"Private", players:"1 player", min:1, max:1, price:150, priceLabel:"$150", per:"per lesson" },
    { id:"semi", name:"Semi-Private", players:"2 players", min:2, max:2, price:100, priceLabel:"$100", per:"per player" },
    { id:"group", name:"Small Group", players:"3 to 4 players", min:3, max:4, price:80, priceLabel:"$80", per:"per player" },
  ];
  const SESSION_MINUTES = 60;
  const lessonType = id => LESSON_TYPES.find(t=>t.id===id);

  const TRACKS = {
    adult: { id:"adult", name:"Adult", label:"Adult lessons", ages:"18 and over" },
    youth: { id:"youth", name:"Youth", label:"Youth lessons", ages:"Under 18" },
  };

  /* Levels are ordered low → high inside each track; order is used for matching. */
  const LEVELS = [
    { id:"adult-e", track:"adult", order:1, name:"Adult E League", short:"E League", desc:"New or returning" },
    { id:"adult-d", track:"adult", order:2, name:"Adult D League", short:"D League", desc:"Building confidence" },
    { id:"adult-c", track:"adult", order:3, name:"Adult C League or higher", short:"C League+", desc:"Game-specific skills" },
    { id:"youth-learn", track:"youth", order:1, name:"Learn to play", short:"Learn to play", desc:"First steps on the ice" },
    { id:"youth-rec", track:"youth", order:2, name:"Rec / house league", short:"Rec / house", desc:"House or city league" },
    { id:"travel", track:"youth", order:3, name:"Travel hockey", short:"Travel", desc:"Competitive, 8U to 18U" },
    { id:"hs", track:"youth", order:4, name:"High school", short:"High school", desc:"High school or prep" },
  ];
  const TRAVEL_AGES = ["8U","10U","12U","14U","16U","18U"];

  const SKILLS = [
    { id:"skating", name:"Skating & edgework", desc:"Stride power, crossovers, tight turns, stops." },
    { id:"hands", name:"Stickhandling", desc:"Puck control at speed and in traffic, head up." },
    { id:"shooting", name:"Shooting & scoring", desc:"Quicker release, shooting in stride, finishing." },
    { id:"passing", name:"Passing & receiving", desc:"Firm passes, soft hands, forehand and backhand." },
    { id:"iq", name:"Game IQ", desc:"Positioning, support, reading the play earlier." },
    { id:"conditioning", name:"Conditioning & agility", desc:"Quick feet, balance, a full-shift gas tank." },
  ];

  /* Ice times = Northlake Hockey Pro Time, read from the rink's own booking page
     (Finnly, activity 31928) by the database every hour. Times are Central.
     Each session: {id, date "YYYY-MM-DD", start "HH:MM", end "HH:MM", spots, available}. */
  function ymd(d){return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,"0")}-${String(d.getDate()).padStart(2,"0")}`}
  function parseYmd(s){const [y,m,d]=s.split("-").map(Number);return new Date(y,m-1,d)}
  const SESSIONS=[];
  let sessionsFetchedAt=null;
  function setSessions(list){
    const today=ymd(new Date());
    const clean=(Array.isArray(list)?list:[])
      .filter(x=>x&&/^\d{4}-\d{2}-\d{2}$/.test(x.date)&&/^\d{2}:\d{2}$/.test(x.start)&&/^\d{2}:\d{2}$/.test(x.end)&&x.date>=today)
      .map(x=>({id:`${x.date}T${x.start}`,date:x.date,start:x.start,end:x.end,spots:x.spots,available:x.spots==null||x.spots>0}))
      .sort((a,b)=>a.id<b.id?-1:1);
    const before=JSON.stringify(SESSIONS);
    SESSIONS.splice(0,SESSIONS.length,...clean);
    return JSON.stringify(SESSIONS)!==before;
  }
  function getSessions(){return SESSIONS}
  async function loadSessions(){
    try{
      const d=await api("get_pro_time",{});
      store(CONFIG.sessionsKey,d);sessionsFetchedAt=d&&d.fetched_at;
      return setSessions(d&&d.sessions);
    }catch(e){return false}
  }

  /* ---------- formatting ---------- */
  function fmtTime(hm){let [h,m]=hm.split(":").map(Number);const ap=h>=12?"pm":"am";h=h%12||12;return m?`${h}:${String(m).padStart(2,"0")}${ap}`:`${h}${ap}`}
  function fmtDay(date,opts={weekday:"short",month:"short",day:"numeric"}){return parseYmd(date).toLocaleDateString("en-US",opts)}
  function slotLabel(s){return s?`${fmtDay(s.date)}, ${fmtTime(s.start)} to ${fmtTime(s.end)}`:""}
  function level(id){return LEVELS.find(l=>l.id===id)}
  function esc(t){return String(t??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]))}

  /* ---------- storage (demo) ---------- */
  function load(key,fallback){try{const v=JSON.parse(localStorage.getItem(key)||"null");return v??fallback}catch(e){return fallback}}
  function store(key,val){try{localStorage.setItem(key,JSON.stringify(val))}catch(e){}}

  /* Backend: Supabase. The publishable key is meant to be public; the tables are
     locked and only reachable through the database functions in supabase/schema.sql. */
  async function api(fn,body){
    const r=await fetch(`${CONFIG.supabaseUrl}/rest/v1/rpc/${fn}`,{method:"POST",headers:{apikey:CONFIG.supabaseKey,"Content-Type":"application/json"},body:JSON.stringify(body||{})});
    const text=await r.text();let data=null;try{data=text?JSON.parse(text):null}catch(e){data=text}
    if(!r.ok){const err=new Error((data&&data.message)||`Request failed (${r.status})`);err.status=r.status;throw err}
    return data;
  }
  /* Prices: Chris edits them on the coach page; they live in the database.
     The last known prices are cached so the page doesn't flash old numbers. */
  function applyPrices(pr){
    let changed=false;
    if(!pr||typeof pr!=="object")return false;
    LESSON_TYPES.forEach(t=>{const v=Math.round(Number(pr[t.id]));if(v>0&&v<5000&&v!==t.price){t.price=v;t.priceLabel="$"+v;changed=true}});
    return changed;
  }
  applyPrices(load(CONFIG.pricesKey,null));
  setSessions((load(CONFIG.sessionsKey,null)||{}).sessions);
  async function loadPrices(){
    try{const pr=await api("get_prices",{});store(CONFIG.pricesKey,pr);return applyPrices(pr)}catch(e){return false}
  }
  function currentPrices(){return Object.fromEntries(LESSON_TYPES.map(t=>[t.id,t.price]))}
  async function savePrices(k,pr){
    const saved=await api("coach_save_prices",{k,prices:pr});
    store(CONFIG.pricesKey,saved);applyPrices(saved);return saved;
  }

  async function submitRequest(payload){
    const id=await api("submit_lesson_request",{payload});
    notifyCoach(payload,id); // the booking is already saved; the email is a heads-up
    return {id};
  }

  /* Email Chris the booking details. Never blocks or breaks the booking. */
  function bookingEmail(p,id){
    const t=lessonType(p.lesson?.format)||{};
    const lv=level(p.player?.level);
    const name=`${p.player?.first||""} ${p.player?.last||""}`.trim();
    const track=p.track==="youth"?"Youth":"Adult";
    const shared=p.lesson?.format!=="private";
    const money=n=>"$"+Number(n||0);
    const lessonTxt=`${t.name||p.lesson?.name||""} (${p.lesson?.players||1} player${(p.lesson?.players||1)>1?"s":""})`
      +(shared?(p.lesson?.groupType==="friends"?", bringing friends":", match me with players"):"");
    const priceTxt=shared?`${money(p.lesson?.pricePerPlayer)} per player`+(p.lesson?.groupType==="friends"?`, ${money(p.lesson?.priceTotal)} total`:""):money(p.lesson?.priceTotal);
    const times=p.availability?.flexible
      ? `None of the listed times work. Availability: ${p.availability?.note||"(not given)"}`
      : (p.availability?.slots||[]).map(x=>slotLabel(x)).join("\n");
    const skills=(p.focus?.skills||[]).map(id=>SKILLS.find(k=>k.id===id)?.name||id).join(", ");
    const levelTxt=(lv?lv.name:p.player?.level||"")+(p.player?.travelAgeGroup?` (${p.player.travelAgeGroup})`:"");
    const f={
      _subject:`New lesson request: ${name}, ${track} ${t.name||""}`,
      _template:"table",
      _captcha:"false",
      "Request ID":id,
      "Lesson":lessonTxt,
      "Price":priceTxt,
      "Adult or youth":track,
      "Player":name+(p.player?.age?`, age ${p.player.age}`:""),
      "Level":levelTxt,
      "Position":p.player?.position||"",
      "Shoots":p.player?.shoots||"",
    };
    if(p.friends?.length)f["Friends"]=p.friends.map(x=>x.name).join(", ");
    f["Skills"]=skills||"(none picked)";
    f["Times that work"]=times||"(none picked)";
    if(p.track==="youth")f["Parent / contact"]=p.contact?.name||"";
    f["Phone"]=p.contact?.phone||"";
    f["Email"]=p.contact?.email||"";
    if(p.notes)f["Notes"]=p.notes;
    f["Coach board"]="Open your coach link to group and confirm this request.";
    if(p.contact?.email)f._replyto=p.contact.email;
    return f;
  }
  function notifyCoach(payload,id){
    if(!CONFIG.notifyEmail)return;
    try{
      fetch(`https://formsubmit.co/ajax/${encodeURIComponent(CONFIG.notifyEmail)}`,{
        method:"POST",keepalive:true,
        headers:{"Content-Type":"application/json",Accept:"application/json"},
        body:JSON.stringify(bookingEmail(payload,id)),
      }).catch(()=>{});
    }catch(e){}
  }

  return {CONFIG,LESSON_TYPES,SESSION_MINUTES,lessonType,TRACKS,LEVELS,TRAVEL_AGES,SKILLS,getSessions,loadSessions,ymd,parseYmd,fmtTime,fmtDay,slotLabel,level,esc,load,store,api,submitRequest,bookingEmail,loadPrices,currentPrices,savePrices};
})();
