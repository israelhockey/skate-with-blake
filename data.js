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
    // TODO(client): fill in to have them appear in confirmation messages
    zelle: "",   // e.g. "(817) 555-0100"
    venmo: "",   // e.g. "@ChrisBlake"
    /* Google Calendar connection on the coach page.
       Paste the OAuth Web client ID from Google Cloud Console (APIs & Services >
       Credentials). Authorized JavaScript origin: https://israelhockey.github.io
       Until this is set, the coach page still offers per-lesson "Add to Google
       Calendar" links and an .ics download. */
    googleClientId: "",
    lessonCalendarName: "Skate With Blake lesson",
  };

  /* price: set a number to show it, or null to show "sent with confirmation".
     TODO(client): confirm rates with Chris. */
  const LESSON_TYPES = [
    { id:"private", name:"Private lesson", short:"Private", players:"1 player",
      blurb:"Just you and Blake. The whole lesson is built around your game.", price:null },
    { id:"group", name:"Small group", short:"Small group", players:"2 to 4 players",
      blurb:"Bring friends, or Blake matches you with players at your level.", price:null },
  ];

  const TRACKS = {
    adult: { id:"adult", name:"Adult", label:"Adult lessons", ages:"18 and over" },
    youth: { id:"youth", name:"Youth", label:"Youth lessons", ages:"Under 18" },
  };

  /* Levels are ordered low → high inside each track; order is used for matching. */
  const LEVELS = [
    { id:"adult-e", track:"adult", order:1, name:"Adult E League", short:"E League", desc:"New to hockey or back after years off" },
    { id:"adult-d", track:"adult", order:2, name:"Adult D League", short:"D League", desc:"Comfortable skating, building confidence" },
    { id:"adult-c", track:"adult", order:3, name:"Adult C League or higher", short:"C League+", desc:"Game-specific training" },
    { id:"youth-learn", track:"youth", order:1, name:"Learn to play", short:"Learn to play", desc:"Just starting out" },
    { id:"youth-rec", track:"youth", order:2, name:"Rec / house league", short:"Rec / house", desc:"House or city league" },
    { id:"travel", track:"youth", order:3, name:"Travel hockey", short:"Travel", desc:"Competitive, 8U to 18U" },
    { id:"hs", track:"youth", order:4, name:"High school", short:"High school", desc:"High school or prep team" },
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

  /* Blake's lesson times at Northlake.
     SAMPLE DATA: replace PRO_TIME_WEEKLY / getSessions() with Blake's real
     ice schedule from the backend. dow: 0=Sun … 6=Sat. Times are Central. */
  const PRO_TIME_WEEKLY = [
    { dow:1, times:[["16:30","17:20"],["17:30","18:20"]] },
    { dow:2, times:[["06:00","06:50"],["16:30","17:20"]] },
    { dow:3, times:[["16:30","17:20"],["17:30","18:20"]] },
    { dow:4, times:[["06:00","06:50"],["17:30","18:20"]] },
    { dow:6, times:[["07:00","07:50"],["08:00","08:50"],["09:00","09:50"]] },
    { dow:0, times:[["18:00","18:50"]] },
  ];
  const DAYS_AHEAD = 21;

  function ymd(d){return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,"0")}-${String(d.getDate()).padStart(2,"0")}`}
  function parseYmd(s){const [y,m,d]=s.split("-").map(Number);return new Date(y,m-1,d)}

  function getSessions(){
    const out=[]; const start=new Date(); start.setHours(0,0,0,0);
    for(let i=1;i<=DAYS_AHEAD;i++){
      const d=new Date(start); d.setDate(start.getDate()+i);
      const rule=PRO_TIME_WEEKLY.find(r=>r.dow===d.getDay()); if(!rule) continue;
      rule.times.forEach(([a,b],idx)=>{
        // demo only: a few sessions show as already booked
        const booked=((d.getDate()*7+idx*3)%5)===0;
        out.push({id:`${ymd(d)}T${a}`,date:ymd(d),start:a,end:b,available:!booked});
      });
    }
    return out;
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

  /* Backend hook for the booking page. Replace with a fetch() to your API. */
  async function submitRequest(payload){
    // return fetch('/api/lesson-requests',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(payload)}).then(r=>{if(!r.ok)throw new Error();return r.json()});
    console.log("[Skate With Blake] lesson request", payload);
    await new Promise(r=>setTimeout(r,600));
    const id="SWB-"+Math.random().toString(36).slice(2,7).toUpperCase();
    const list=load(CONFIG.requestsKey,[]); list.push({...payload,id,status:"pending"}); store(CONFIG.requestsKey,list);
    return {id};
  }

  return {CONFIG,LESSON_TYPES,TRACKS,LEVELS,TRAVEL_AGES,SKILLS,getSessions,ymd,parseYmd,fmtTime,fmtDay,slotLabel,level,esc,load,store,submitRequest};
})();
