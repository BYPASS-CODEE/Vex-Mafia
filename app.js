import {initializeApp} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js";
import {getDatabase,ref,set,get,update,onValue,push,onDisconnect,remove,serverTimestamp,off} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-database.js";
import {getAuth,signInAnonymously} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js";

const firebaseConfig={apiKey:"AIzaSyCl_UdgaiymYtIqiM4mIT6XRCF14vUA_m8",authDomain:"mafia-4e7f8.firebaseapp.com",databaseURL:"https://mafia-4e7f8-default-rtdb.firebaseio.com",projectId:"mafia-4e7f8",storageBucket:"mafia-4e7f8.firebasestorage.app",messagingSenderId:"142672172288",appId:"1:142672172288:web:1907f6d07c34b7d84a0fe5",measurementId:"G-P9FGN26F8V"};
let db,auth,room="",pid="",data=null,choice="",busy=false,autoTimer=null,selectedRoomSize=10,typingTimer=null,botTurnKey="",botScheduledKey="",presenceState="",chatSending=false,mafiaChatNightKey="",mafiaChatScheduledKey="",mafiaChatTimer=null,mafiaChatIntroIndex=0,mafiaChatHandledHuman=0,mafiaChatInitialBots=[],nightTimer=null,nightTimerKey="",nightBotActionKey="",roomUnsubscribe=null,activeGameToken="",aiMemoryClearedGameId="";
let speechRecognition=null,voiceRecording=false,renderedChatRows=[];
let autoReadEnabled=false,autoReadQueue=[],autoReadBusy=false,seenChatKeys=new Set(),observedChatChannel="",activeTtsFinish=null;
try{autoReadEnabled=localStorage.getItem("vexAutoReadMessages")==="1";}catch{}
const $=id=>document.getElementById(id), botNames=["آذرخش","سایه","باران","شطرنج","روباه","ماه","فندق","نهنگ","گردباد","شب‌تاب","ققنوس","یاقوت"];
const mafia=r=>["پدرخوانده","مافیا","دکتر لکتر"].includes(r);
const living=()=>Object.values(data?.players||{}).filter(p=>p.alive);
const list=()=>Object.values(data?.players||{});
const my=()=>data?.players?.[pid];
const safe=s=>String(s??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const say=(id,t)=>{if($(id))$(id).textContent=t;};
function show(id){["setup","lobby","game"].forEach(x=>$(x)?.classList.toggle("hidden",x!==id));}

// مسیر عکس‌های نقش‌ها
const roleImages = {
  "پدرخوانده": "assets/roles/godfather.webp",
  "مافیا": "assets/roles/mafia.webp",
  "دکتر لکتر": "assets/roles/lecter.webp",
  "دکتر": "assets/roles/doctor.webp",
  "کارآگاه": "assets/roles/detective.webp",
  "حرفه‌ای": "assets/roles/professional.webp",
  "روان‌پزشک": "assets/roles/psychologist.webp",
  "روانشناس": "assets/roles/psychologist.webp",
  "جان‌سخت": "assets/roles/hardtarget.webp",
  "شهروند": "assets/roles/citizen.webp"
};

async function ready(){
 if(!db){const app=initializeApp(firebaseConfig);db=getDatabase(app);auth=getAuth(app);}
 if(!auth.currentUser)await signInAnonymously(auth);
 if(!auth.currentUser)throw new Error("ورود ناشناس Firebase انجام نشد؛ تنظیمات Authentication را بررسی کن.");
 pid=auth.currentUser.uid;
}
function code(){return Math.random().toString(36).slice(2,8).toUpperCase();}
function shuffle(a){for(let i=a.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[a[i],a[j]]=[a[j],a[i]];}return a;}
function normalizeSize(v){const n=Number(v);return n===7?7:n===10?10:n===12?12:10;}
export async function createRoom(){
 const btn=$("createBtn");if(!btn)return;
 if(btn.dataset.busy==="1")return;
 btn.dataset.busy="1";btn.disabled=true;const old=btn.textContent;btn.textContent="در حال ساخت اتاق...";say("setupMsg","در حال اتصال به Firebase...");
 try{
  await ready();
  room=code();
  const name=$("playerName").value.trim()||"بازیکن";
  const selected=document.querySelector('#roomSizeChoices [data-size].selected')?.dataset.size;
  const requestedSize=Number(selected||selectedRoomSize||$("roomSize")?.value||10);
  const size=normalizeSize(requestedSize);
  await set(ref(db,`rooms/${room}`),{host:pid,status:"lobby",roomSize:size,players:{[pid]:{id:pid,name:name.slice(0,16),host:true,bot:false,alive:true}},createdAt:Date.now()});
  say("setupMsg",`اتاق ${room} با ظرفیت ${size} نفر ساخته شد.`);
  listen();
 }catch(e){
  console.error("VEX create room failed",e);
  const codeText=e?.code?` [${e.code}]`:"";
  say("setupMsg",`ساخت اتاق ناموفق بود${codeText}: ${e?.message||String(e)||"خطای ناشناخته"}`);
 }finally{btn.dataset.busy="0";btn.disabled=false;btn.textContent=old;}
}
async function join(){try{await ready();room=$("roomCode").value.trim().toUpperCase();const s=await get(ref(db,`rooms/${room}`));if(!s.exists())throw Error("اتاق پیدا نشد.");const d=s.val();if(d.status!=="lobby")throw Error("بازی شروع شده است.");const humans=Object.values(d.players||{}).filter(x=>!x.bot);if(humans.length>=d.roomSize)throw Error("ظرفیت اتاق پر شده است.");await set(ref(db,`rooms/${room}/players/${pid}`),{id:pid,name:($("playerName").value.trim()||"بازیکن").slice(0,16),host:false,bot:false,alive:true});listen();}catch(e){say("setupMsg",e.message);}}
function resetLocalBotState(){
 if(autoTimer)clearTimeout(autoTimer);if(mafiaChatTimer)clearTimeout(mafiaChatTimer);if(nightTimer)clearTimeout(nightTimer);
 autoTimer=mafiaChatTimer=nightTimer=null;botTurnKey=botScheduledKey=mafiaChatNightKey=mafiaChatScheduledKey=nightTimerKey=nightBotActionKey="";
 mafiaChatIntroIndex=mafiaChatHandledHuman=0;mafiaChatInitialBots=[];busy=false;activeGameToken="";
}
async function clearRoomAiMemory(roomId,gameId){
 if(!roomId||!gameId||!db)return;
 try{
  const roomRef=ref(db,`rooms/${roomId}`),snap=await get(roomRef);if(!snap.exists())return;
  const current=snap.val();if(current.gameId!==gameId||current.status!=="ended"||current.aiMemoryClearedGameId===gameId)return;
  await update(roomRef,{history:null,chat:null,mafiaChat:null,aiMemoryClearedGameId:gameId,aiMemoryClearedAt:Date.now()});
 }catch(err){console.warn("Could not clear ended-game AI memory",err);}
}
function listen(){
 if(roomUnsubscribe){roomUnsubscribe();roomUnsubscribe=null;}resetLocalBotState();
 const listenRoom=room;show("lobby");$("roomLabel").textContent=room;$("gameRoom").textContent=room;
 const presenceRef=ref(db,`rooms/${listenRoom}/presence/${pid}`),mafiaPresenceRef=ref(db,`rooms/${listenRoom}/mafiaPresence/${pid}`);onDisconnect(presenceRef).remove().catch(()=>{});onDisconnect(mafiaPresenceRef).remove().catch(()=>{});
 roomUnsubscribe=onValue(ref(db,`rooms/${listenRoom}`),s=>{if(room!==listenRoom||!s.exists())return;data=s.val();if(data.status==="ended"){if(data.host===pid)clearRoomAiMemory(listenRoom,data.gameId);resetLocalBotState();render();return;}if(data.status==="lobby"){show("lobby");renderLobby();}else{const token=`${listenRoom}:${data.gameId||""}`;if(activeGameToken&&activeGameToken!==token)resetLocalBotState();activeGameToken=token;render();autoBotTurn();autoMafiaChat();autoNightBotActions();autoNightTimer();}},error=>{if(room!==listenRoom)return;console.error("Firebase room listener failed",error);show("lobby");say("lobbyMsg",`اتاق ساخته شد، اما خواندن اطلاعات اتاق ممکن نیست: ${error?.code||error?.message||error}`);});
}
function renderLobby(){const ps=list(),humans=ps.filter(p=>!p.bot);$("lobbyPlayers").innerHTML=ps.map(p=>`<div class="player">${safe(p.name)}<small>${p.host?"میزبان":"بازیکن"}</small></div>`).join("");$("startBtn").disabled=data.host!==pid||humans.length<1||humans.length>data.roomSize;say("lobbyMsg",`${humans.length} بازیکن واقعی از ظرفیت ${data.roomSize} نفر حاضرند؛ باقی ظرفیت با ربات پر می‌شود.`);}
function roleSet(size){
 if(size===7)return shuffle(["پدرخوانده","مافیا","کارآگاه","دکتر","شهروند","شهروند","شهروند"]);
 if(size===12)return shuffle(["پدرخوانده","دکتر لکتر","مافیا","مافیا","کارآگاه","دکتر","جان‌سخت","حرفه‌ای","روان‌پزشک","شهروند","شهروند","شهروند"]);
 return shuffle(["پدرخوانده","دکتر لکتر","مافیا","کارآگاه","دکتر","جان‌سخت","حرفه‌ای","شهروند","شهروند","شهروند"]);
}
function speakerOrder(players,day){const ids=Object.values(players).filter(p=>p.alive).map(p=>p.id);if(!ids.length)return[];const n=ids.length,raw=[0,n-1,Math.floor(n/2),1,n-2,Math.floor(n/2)+1,2,n-3,Math.floor(n/2)-1,3,n-4];const starts=[...new Set(raw.filter(x=>x>=0&&x<n))];for(let x=0;x<n;x++)if(!starts.includes(x))starts.push(x);const offset=starts[(day-1)%n];return ids.slice(offset).concat(ids.slice(0,offset));}
async function start(){if(data.host!==pid)return;const humans=list().filter(p=>!p.bot);if(!humans.length)return;const size=normalizeSize(data.roomSize||10);let ps=[...humans];let i=0;while(ps.length<size){ps.push({id:`bot${i}_${room}`,name:botNames[i],bot:true,alive:true});i++;}const roles=roleSet(size),players={};ps.forEach((p,i)=>players[p.id]={...p,role:roles[i],alive:true,selfSaveUsed:false,vestUsed:false,toughChecks:0,toughSurvived:false,challengeCount:0,challenged:{}});const order=speakerOrder(players,1);await update(ref(db,`rooms/${room}`),{players,status:"playing",gameId:`${room}-${Date.now()}-${Math.random().toString(36).slice(2,8)}`,day:1,phase:"روز",dayStage:"معارفه",votes:{},nightActions:{},speechUsed:{},extraSpeech:{},challengeRequests:{},challengeGiven:{},activeChallenge:null,speakerOrder:order,speakerIndex:0,chat:{},mafiaChat:{},history:{},aiMemoryClearedGameId:null,aiMemoryClearedAt:null,nightStartedAt:0,nightReport:"",log:"روز معارفه آغاز شد؛ رأی‌گیری نداریم و همه به ترتیب صحبت می‌کنند."});}

// توضیحات دقیق هر نقش برای نمایش در بازی
function roleInfo(r){
  return {
    "پدرخوانده":"رییس همه مافیاها؛ دستور نهایی قتل در شب را صادر می‌کند. استعلام کارآگاه برای پدرخوانده اشتباه (منفی) اعلام می‌شود.",
    "مافیا":"تیم مافیا؛ در طول شب بیدار شده و دیگر مافیاها را می‌شناسد. در روز تلاش می‌کند با رأی‌گیری یک شهروند را حذف کند.",
    "دکتر لکتر":"هر شب یک عضو مافیا را نجات می‌دهد؛ خودش را فقط یک بار می‌تواند نجات دهد.",
    "کارآگاه":"در شب یک نفر را انتخاب می‌کند تا هویتش را بفهمد. اگر پدرخوانده باشد، راوی جواب منفی می‌دهد.",
    "دکتر":"هر شب یک نفر را از شلیک مافیا نجات می‌دهد؛ خودش را فقط یک بار می‌تواند نجات دهد.",
    "جان‌سخت":"اولین شلیک مافیا زرهش را از بین می‌برد اما زنده می‌ماند؛ سه بار می‌تواند نقش حذف‌شده‌ها را استعلام کند.",
    "حرفه‌ای":"می‌تواند به مافیا شلیک کند. شلیک اشتباه به شهروند خودش را می‌کشد و دکتر نجاتش نمی‌دهد. یک جلیقه دارد که یک بار از تیر نجات می‌دهد.",
    "روان‌پزشک":"هر شب یک بازیکن را انتخاب می‌کند تا روز بعد حق صحبت نداشته باشد.",
    "شهروند":"با تحلیل و رأی‌گیری مافیا را پیدا کن."
  }[r]||"";
}

function playersName(id){return data?.players?.[id]?.name||"بازیکن";}
function chatRows(path){
 return Object.entries(path||{}).map(([key,value])=>({...value,_chatKey:key})).sort((a,b)=>{
  if(!!a.system!==!!b.system)return a.system?-1:1;
  const diff=(Number(a.at)||0)-(Number(b.at)||0);
  return diff||String(a._chatKey).localeCompare(String(b._chatKey));
 });
}
function visibleChatChannel(){return data?.phase==="شب"&&mafia(my()?.role)?"mafiaChat":"chat";}
function observeIncomingChat(rows,channel){
 if(channel!==observedChatChannel){observedChatChannel=channel;seenChatKeys=new Set(rows.map(x=>x._chatKey));return;}
 const incoming=[];
 for(const item of rows){if(!seenChatKeys.has(item._chatKey)){seenChatKeys.add(item._chatKey);if(item.id!==pid&&!item.system)incoming.push({...item});}}
 if(autoReadEnabled&&incoming.length){autoReadQueue.push(...incoming);processAutoReadQueue();}
}
function updateAutoReadButton(){const b=$("autoReadToggle");if(!b)return;b.textContent=autoReadEnabled?"🔊 پخش خودکار: روشن":"🔇 پخش خودکار: خاموش";b.classList.toggle("selected",autoReadEnabled);b.setAttribute("aria-pressed",autoReadEnabled?"true":"false");}
function botSpeechGap(previousText){const length=String(previousText||"").trim().length;if(!length)return 5000;return Math.max(4000,Math.min(14000,3000+length*38));}
function render(){
  show("game");const m=my();if(!m)return;
  $("phase").textContent=`${data.phase} ${data.day}`;
  $("statusTitle").textContent=data.status==="ended"?"بازی تمام شد":`${data.phase} — ${data.dayStage||""}`;
  
  // نمایش عکس و نام نقش خود بازیکن
  $("myRole").innerHTML = `
    <div style="display:flex; align-items:center; gap:12px; justify-content:center;">
      <img src="${roleImages[m.role]}" alt="${m.role}" class="my-role-img" decoding="async" onerror="this.style.display='none'">
      <span>${m.role}</span>
    </div>
  `;
  $("roleDesc").textContent=roleInfo(m.role);
  $("privateInfo").textContent=m.privateInfo||"";

  const privateMafia=mafia(m.role);
  const mafiaTeamKnown=privateMafia;
  if(data.phase==="شب"&&privateMafia){
    const allies=list().filter(p=>p.alive&&mafia(p.role)&&p.id!==pid).map(p=>p.name);
    $("privateInfo").textContent=`اعضای زنده تیم مافیا: ${allies.length?allies.join("، "):"تو تنها عضو زنده تیم مافیا هستی."}${m.privateInfo?" · "+m.privateInfo:""}`;
  }

  // نمایش بازیکنان با عکس نقش
  $("playersGrid").innerHTML=list().map(p=>{
    const isMe = p.id === pid;
    const isAlly = mafiaTeamKnown && mafia(p.role);
    const showImage = isMe || (isAlly && p.alive);
    const imgSrc = showImage ? roleImages[p.role] : "";
    const nameClass = isAlly ? "name-mafia" : "name-town";
    
    return `
      <div class="seat ${p.alive?"":"eliminated"}">
        <div style="display:flex; align-items:center; gap:8px; justify-content:center; flex-direction:column;">
          ${imgSrc ? `<img src="${imgSrc}" alt="${p.role}" class="player-avatar" loading="lazy" decoding="async" onerror="this.style.display='none'">` : `<div class="player-avatar-placeholder"></div>`}
          <b class="${nameClass}">${safe(p.name)}</b>
        </div>
        <span class="${p.alive?"alive":"dead"}">${p.alive?"● زنده":"● حذف‌شده"}</span>
        ${p.bot?"<small>ربات</small>":""}
        ${isAlly&&p.id!==pid?'<small class="ally-tag">هم‌تیمی مافیا</small>':""}
      </div>`;
  }).join("");

  const rows=data.phase==="شب"&&privateMafia?chatRows(data.mafiaChat):chatRows(data.chat);renderedChatRows=rows;observeIncomingChat(rows,data.phase==="شب"&&privateMafia?"mafiaChat":"chat");updateAutoReadButton();$("chat").innerHTML=rows.map((c,i)=>{const sender=data.players?.[c.id];const colored=mafiaTeamKnown&&sender&&mafia(sender.role);return `<div class="bubble ${c.id===pid?"mine":""} ${c.system?"system":""}"><b class="${colored?"chat-name-mafia":"chat-name-town"}">${safe(c.name)}</b><div class="bubble-message">${safe(c.text)}</div><button type="button" class="speak-message" data-speak-index="${i}" aria-label="خواندن پیام ${safe(c.name)} با صدا" title="خواندن پیام با صدا">🔊</button></div>`;}).join("");$("chat").querySelectorAll("[data-speak-index]").forEach(button=>button.addEventListener("click",()=>speakChatMessage(Number(button.dataset.speakIndex))));requestAnimationFrame(()=>{$("chat").scrollTop=$("chat").scrollHeight;});
  renderActivity(privateMafia);
  say("gameNotice",data.nightReport||data.log||"بازی ادامه دارد.");buildChoices();
  const turnOrder=data.speakerOrder||[],turnIndex=data.speakerIndex||0,turnId=turnOrder[turnIndex],turnPlayer=data.players?.[turnId];
  if(data.phase==="روز"&&["معارفه","بحث"].includes(data.dayStage)&&turnPlayer){say("currentSpeaker",`🎙️ ${turnPlayer.name}`);say("turnDetail",`روز ${data.day} · نوبت ${turnIndex+1} از ${turnOrder.length}`);}else if(data.dayStage==="دفاع"&&data.defenseCandidate){say("currentSpeaker",`🛡️ ${playersName(data.defenseCandidate)}`);say("turnDetail","نوبت دفاعیه؛ فقط نامزد دفاع می‌تواند صحبت کند.");}else{say("currentSpeaker",data.phase==="شب"?"🌙 فاز شب":"—");say("turnDetail",data.phase==="شب"?"⏳ شب پس از ۶۰ ثانیه به‌صورت خودکار تمام می‌شود.":"در این مرحله نوبت صحبت عمومی نداریم.");}
  const day=String(data.day||1),used=!!data.speechUsed?.[day]?.[pid],bonus=!!data.extraSpeech?.[day]?.[pid],order=data.speakerOrder||[],speaker=order[data.speakerIndex||0],silenced=m.silencedUntilDay===Number(day);
  const challengeTurn=data.dayStage==="بحث"&&data.activeChallenge?.challenger===pid&&Number(data.activeChallenge?.day)===Number(day);
  const canSpeak=data.phase==="روز"&&["معارفه","بحث","دفاع"].includes(data.dayStage)&&m.alive&&!silenced&&!(data.dayStage==="دفاع"&&data.defenseDone)&&((data.dayStage==="دفاع"&&data.defenseCandidate===pid)||challengeTurn||(["معارفه","بحث"].includes(data.dayStage)&&!data.activeChallenge&&((!used&&speaker===pid)||(data.dayStage==="بحث"&&bonus&&speaker!==pid))));
  const isMafia=mafia(m.role),chatDisabled=data.phase==="شب"?!isMafia:!canSpeak;
  say("speechStatus",silenced?"به‌خاطر سکوت روانشناس امروز اجازه صحبت نداری.":challengeTurn?"🎯 نوبت چالش توست؛ پس از ارسال پیام، نوبت عادی ربات‌ها ادامه پیدا می‌کند.":data.activeChallenge?`⏸️ نوبت ربات‌ها متوقف است تا ${playersName(data.activeChallenge.challenger)} دفاع کند.`:used&&!bonus?"نوبت عادی تو تمام شده؛ برای صحبت دوباره چالش بگیر.":speaker?`نوبت صحبت: ${playersName(speaker)}`:"گفت‌وگوی آزاد نیست.");
  $("chatInput").placeholder=data.phase==="شب"?(isMafia?"گفت‌وگوی مخفی مافیا...":"گفت‌وگوی شب بسته است"):"پیامت را بنویس...";
  if($("sendBtn").disabled!==chatDisabled)$("sendBtn").disabled=chatDisabled;if($("chatInput").disabled!==chatDisabled)$("chatInput").disabled=chatDisabled;if($("voiceBtn")&&$("voiceBtn").disabled!==chatDisabled)$("voiceBtn").disabled=chatDisabled;if($("voiceConfirmBtn"))$("voiceConfirmBtn").disabled=chatDisabled||!$("chatInput").value.trim();
  $("actionTitle").textContent=actionTitle();$("actionHint").textContent=actionHint(m);$("actionBtn").textContent=actionButton();const actionNeeded=actionAvailable(m)&&choicesVisible();$("actionBtn").classList.toggle("hidden",!actionNeeded);$("actionBtn").disabled=!actionNeeded;$("actionPanel").classList.toggle("hidden",!actionNeeded&&data.host!==pid);
  $("voteChoices").classList.toggle("hidden",!choicesVisible());$("advanceBtn").classList.toggle("hidden",data.host!==pid||data.status==="ended"||data.phase==="شب");$("advanceBtn").textContent=hostActionLabel();
  renderChallenges();
}
function renderActivity(viewerIsMafia=false){
 const el=$("activityStatus");if(!el)return;
 const privateNight=data?.phase==="شب"&&viewerIsMafia;
 const presence=privateNight?(data?.mafiaPresence||{}):(data?.presence||{});
 const now=Date.now(),active=Object.entries(presence).filter(([id,v])=>id!==pid&&v&&now-(v.at||0)<65000&&["typing","thinking"].includes(v.state));
 if(!active.length){el.textContent="";el.classList.add("hidden");return;}
 const [id,v]=active[0],name=playersName(id);
 el.textContent=v.state==="typing"?`${name} در حال تایپ است...`:`${name} در حال فکر است...`;
 el.classList.remove("hidden");
}
function currentPresencePath(){const m=my();return data?.phase==="شب"&&m&&mafia(m.role)?`rooms/${room}/mafiaPresence/${pid}`:`rooms/${room}/presence/${pid}`;}
async function setPresence(state){if(!db||!room||!pid)return;const path=currentPresencePath(),signature=`${path}:${state||""}`;if(presenceState===signature)return;presenceState=signature;try{if(state){await set(ref(db,path),{state,at:Date.now()});}else{await remove(ref(db,path));}}catch{presenceState="";}}
function updateTyping(){
 const input=$("chatInput");if(!input||!room)return;
 if(typingTimer)clearTimeout(typingTimer);
 if(input.value.trim())setPresence("typing");else setPresence("");
 if(input.value.trim())typingTimer=setTimeout(()=>setPresence(""),6000);
}
function actionTitle(){const s=data.dayStage;return data.phase==="شب"?"اقدام شب":s==="معارفه"?"روز معارفه":s==="بحث"?"بحث روز":s==="نامزدی"?"رأی نامزدی":s==="دفاع"?"دفاعیه":s==="رأی نهایی"?"رأی نهایی":"وضعیت بازی";}
function actionHint(m){if(data.phase==="شب")return nightHint(m);if(data.dayStage==="نامزدی")return"یک نفر را برای رفتن به دفاعیه نامزد کن.";if(data.dayStage==="دفاع")return"نامزد در حال دفاع است؛ رأی‌گیری نهایی پس از دفاع آغاز می‌شود.";if(data.dayStage==="رأی نهایی")return"به نامزد دفاعیه رأی بده یا از اخراج او جلوگیری کن.";return"در این مرحله انتخابی لازم نیست.";}
function actionButton(){const m=my();return data.phase==="شب"&&m?.role==="جان‌سخت"?"ثبت تصمیم استعلام":data.phase==="شب"?"ثبت اقدام شب":data.dayStage==="نامزدی"?"ثبت نامزدی":data.dayStage==="رأی نهایی"?"ثبت رأی نهایی":"ثبت";}
function nightHint(m){return {"پدرخوانده":"هدف شلیک را انتخاب کن؛ فقط تو شلیک نهایی را ثبت می‌کنی.","مافیا":"با تیم مخفی صحبت کن؛ تصمیم شلیک با پدرخوانده است.","دکتر لکتر":"یک عضو مافیا را برای محافظت انتخاب کن.","دکتر":"یک نفر را نجات بده؛ خودت فقط یک بار قابل نجات هستی.","کارآگاه":"یک نفر را استعلام کن.","جان‌سخت":`می‌خواهی امشب استعلام نقش بازیکنان حذف‌شده را بگیری؟ (${m.toughChecks||0} از ۳ بار استفاده شده)`,"روان‌پزشک":"یک نفر را برای سکوت روز بعد انتخاب کن.","حرفه‌ای":"یک نفر را برای شلیک انتخاب کن؛ اگر مافیا نباشد خودت حذف می‌شوی."}[m.role]||"امشب اقدامی نداری.";}
function choicesVisible(){return data.phase==="شب"||["نامزدی","رأی نهایی"].includes(data.dayStage);}
function buildChoices(){const m=my();if(!m)return;let opts=list().filter(p=>p.alive&&p.id!==pid);let html="";if(data.phase==="شب"&&m.role==="جان‌سخت"){
 const used=Number(m.toughChecks||0),done=!!data.nightActions?.[pid];
 if(!done&&used<3){html+=`<button type="button" class="vote ${choice==="__dead_roles__"?"selected":""}" data-id="__dead_roles__">بله، استعلام نقش حذف‌شده‌ها را بگیر</button><button type="button" class="vote ${choice==="__skip__"?"selected":""}" data-id="__skip__">خیر، امشب استعلام نمی‌خواهم</button>`;}
 else html=`<p class="muted">${done?"تصمیم امشب ثبت شده است.":"هر سه استعلام جان‌سخت استفاده شده است."}</p>`;
 }else{if(data.phase==="شب"){if(m.role==="دکتر"&&!m.selfSaveUsed)opts=list().filter(p=>p.alive);if(["مافیا","پدرخوانده"].includes(m.role))opts=opts.filter(p=>!mafia(p.role));if(m.role==="دکتر لکتر"){opts=opts.filter(p=>mafia(p.role));if(m.selfSaveUsed)opts=opts.filter(p=>p.id!==pid);}if(m.role==="دکتر"&&m.selfSaveUsed)opts=opts.filter(p=>p.id!==pid);if(!["پدرخوانده","دکتر لکتر","دکتر","کارآگاه","روان‌پزشک","حرفه‌ای"].includes(m.role))opts=[];}else if(data.dayStage==="رأی نهایی")opts=opts.filter(p=>p.id===data.defenseCandidate);html=opts.map(p=>`<button class="vote ${choice===p.id?"selected":""}" data-id="${p.id}">${safe(p.name)}</button>`).join("");if(data.phase==="روز"&&["نامزدی","رأی نهایی"].includes(data.dayStage))html+=`<button type="button" class="vote vote-white ${choice==="__white__"?"selected":""}" data-id="__white__">رأی سفید</button>`;}
 $("voteChoices").innerHTML=html;document.querySelectorAll(".vote").forEach(b=>b.onclick=()=>{choice=b.dataset.id;buildChoices();});}
function renderChallenges(){
 const box=$("speechControls");if(!box)return;
 const day=String(data.day||1),requests=data.challengeRequests?.[day]||{},given=data.challengeGiven?.[day]?.[pid]||{};
 const order=data.speakerOrder||[],speakerId=order[data.speakerIndex||0],speaker=data.players?.[speakerId];
 const m=my(),count=Object.keys(given).length,max=Math.max(0,living().length-1);
 const canRequest=data.phase==="روز"&&data.dayStage==="بحث"&&!data.activeChallenge&&m?.alive&&speakerId&&speakerId!==pid&&data.players?.[speakerId]?.alive&&count<max&&!given[speakerId];
 const incoming=Object.entries(requests).filter(([challenger,targets])=>challenger!==pid&&targets?.[pid]&&!targets[pid].accepted&&data.players?.[challenger]?.alive);
 const canReceive=data.phase==="روز"&&data.dayStage==="بحث"&&!data.activeChallenge&&speakerId===pid&&m?.alive;
 const speechStatus=m?.silencedUntilDay===Number(day)?"به‌خاطر سکوت روانشناس امروز اجازه صحبت نداری.":speaker?`نوبت صحبت: ${playersName(speakerId)}`:"گفت‌وگوی آزاد نیست.";
 const requestUI=canRequest?`<button id="askChallenge" class="challenge-request">درخواست چالش از ${safe(speaker.name)}</button><small class="muted">لازم نیست نوبت صحبت خودت تمام شده باشد؛ درخواست برای گوینده فعلی ارسال می‌شود.</small>`:`<small class="muted">${data.phase!=="روز"||data.dayStage!=="بحث"?"درخواست چالش در مرحله بحث فعال است.":count>=max?`سهمیه چالش امروزت تمام شده (${count} از ${max}).`:speakerId===pid?"برای چالش، منتظر نوبت صحبت بازیکن دیگری بمان.":`چالش‌های استفاده‌شده: ${count} از ${max}`}</small>`;
 const incomingUI=canReceive?(incoming.length?`<h4>درخواست‌های چالش برای تو</h4><div class="circle-options challenge-options">${incoming.map(([id])=>`<button type="button" class="circle-choice challenge-choice" data-challenger="${id}"><strong>${safe(playersName(id))}</strong><small>قبول چالش</small></button>`).join("")}</div><small class="muted">با انتخاب یک نفر، فرصت صحبت اضافه به او داده می‌شود.</small>`:`<p class="muted">هنوز کسی از تو درخواست چالش نکرده است.</p>`):"";
 box.innerHTML=`<p class="muted" id="speechStatus">${safe(speechStatus)}</p><div class="challenge-area">${requestUI}${incomingUI}</div>`;
 $("askChallenge")?.addEventListener("click",requestChallenge);
 box.querySelectorAll("[data-challenger]").forEach(b=>b.addEventListener("click",()=>acceptChallenge(b.dataset.challenger)));
}
let activeTtsAudio=null,activeTtsUrl=null;
function stopActiveTts(){
 if(activeTtsAudio){try{activeTtsAudio.pause();activeTtsAudio.src="";}catch{}activeTtsAudio=null;}
 if(activeTtsUrl){URL.revokeObjectURL(activeTtsUrl);activeTtsUrl=null;}
 if(activeTtsFinish){const finish=activeTtsFinish;activeTtsFinish=null;finish();}
}
async function speakChatItem(item){
 if(!item){say("voiceStatus","متن این پیام پیدا نشد.");return;}
 const text=String(item.text||"").trim();if(!text)return;
 const voiceSelect=$("ttsVoice"),choice=voiceSelect?.value||"auto";
 const speakerKey=String(item.id||item.name||"vex-player");let hash=0;for(let i=0;i<speakerKey.length;i++)hash=((hash*31)+speakerKey.charCodeAt(i))>>>0;
 const voice=choice==="auto"?(hash%2?"fa-IR-DilaraNeural":"fa-IR-FaridNeural"):(choice==="fa-IR-DilaraNeural"?"fa-IR-DilaraNeural":"fa-IR-FaridNeural");
 const voiceLabel=voice==="fa-IR-DilaraNeural"?"دیلارا (زنانه)":"فرید (مردانه)";
 const prosody=[{rate:"+0%",pitch:"-6Hz",label:"بم و جدی"},{rate:"+4%",pitch:"+0Hz",label:"متعادل و روان"},{rate:"+7%",pitch:"+5Hz",label:"شاد و پرانرژی"},{rate:"+10%",pitch:"-4Hz",label:"قاطع و محکم"},{rate:"+5%",pitch:"+7Hz",label:"روشن و نرم"}][hash%5];
 try{
  stopActiveTts();say("voiceStatus",`⏳ در حال ساخت صدا: ${voiceLabel} · لحن ${prosody.label}...`);
  const response=await fetch("/.netlify/functions/tts",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({text,voice,rate:prosody.rate,pitch:prosody.pitch})});
  if(!response.ok){let detail="خطای سرویس تبدیل متن به گفتار";try{const payload=await response.json();detail=payload.error||detail;}catch{}throw new Error(detail);}
  const audioBlob=await response.blob();if(!audioBlob.size)throw new Error("فایل صوتی خالی از سرور دریافت شد.");
  activeTtsUrl=URL.createObjectURL(audioBlob);const audio=new Audio(activeTtsUrl);activeTtsAudio=audio;audio.volume=1;
  await new Promise(async(resolve,reject)=>{
   let settled=false;const finish=()=>{if(settled)return;settled=true;activeTtsFinish=null;resolve();};activeTtsFinish=finish;
   audio.onplaying=()=>say("voiceStatus",`🔊 در حال خواندن ${String(item.name||"پیام")} با صدای ${voiceLabel} · ${prosody.label}...`);
   audio.onended=finish;audio.onerror=()=>{say("voiceStatus","❌ مرورگر نتوانست فایل صوتی را پخش کند.");finish();};
   try{await audio.play();}catch(e){if(!settled){settled=true;activeTtsFinish=null;reject(e);}}
  });
  if(activeTtsAudio===audio)activeTtsAudio=null;if(activeTtsUrl){URL.revokeObjectURL(activeTtsUrl);activeTtsUrl=null;}
  say("voiceStatus",`✅ خواندن پیام ${String(item.name||"")} تمام شد.`);
 }catch(error){console.error("VEX Edge TTS failed",error);say("voiceStatus",`❌ خواندن صوتی ناموفق بود: ${error?.message||"خطای نامشخص"}`);if(activeTtsUrl){URL.revokeObjectURL(activeTtsUrl);activeTtsUrl=null;}activeTtsAudio=null;}
}
async function processAutoReadQueue(){
 if(autoReadBusy||!autoReadEnabled)return;autoReadBusy=true;
 try{while(autoReadEnabled&&autoReadQueue.length){const item=autoReadQueue.shift();await speakChatItem(item);}}
 finally{autoReadBusy=false;if(autoReadEnabled&&autoReadQueue.length)processAutoReadQueue();}
}
function speakChatMessage(index){return speakChatItem(renderedChatRows[index]);}
function setupVoiceTyping(){
 const button=$("voiceBtn"),confirm=$("voiceConfirmBtn"),input=$("chatInput"),status=$("voiceStatus");if(!button||!confirm||!input||button.dataset.bound)return;button.dataset.bound="1";
 const Recognition=window.SpeechRecognition||window.webkitSpeechRecognition;
 if(!Recognition){button.disabled=true;button.title="تشخیص گفتار در این مرورگر پشتیبانی نمی‌شود";status.textContent="تبدیل گفتار به متن در این مرورگر در دسترس نیست؛ از Chrome یا مرورگر سازگار استفاده کن.";return;}
 speechRecognition=new Recognition();speechRecognition.lang="fa-IR";speechRecognition.continuous=true;speechRecognition.interimResults=true;
 speechRecognition.onstart=()=>{voiceRecording=true;button.textContent="⏹️";button.title="پایان ضبط گفتار";status.textContent="در حال شنیدن... صحبت کن؛ پیام هنوز ارسال نمی‌شود.";};
 speechRecognition.onresult=event=>{let finalText="",interim="";for(let i=event.resultIndex;i<event.results.length;i++){const part=event.results[i][0]?.transcript||"";if(event.results[i].isFinal)finalText+=part;else interim+=part;}if(finalText.trim()){const current=input.value.trim();input.value=((current?current+" ":"")+finalText.trim()).slice(0,220);confirm.disabled=false;confirm.dataset.ready="1";updateTyping();}status.textContent=interim?`در حال تشخیص: ${interim}`:(input.value.trim()?"متن تشخیص داده شد؛ آن را بخوان و در صورت درست بودن تأیید کن.":"در حال شنیدن...");};
 speechRecognition.onerror=event=>{voiceRecording=false;button.textContent="🎙️";button.title="شروع تایپ صوتی";status.textContent=event.error==="not-allowed"?"اجازه استفاده از میکروفون داده نشد.":`خطای تشخیص گفتار: ${event.error||"نامشخص"}`;};
 speechRecognition.onend=()=>{voiceRecording=false;button.textContent="🎙️";button.title="شروع تایپ صوتی";if(input.value.trim())status.textContent="ضبط تمام شد. متن را بررسی کن؛ برای ارسال باید جداگانه «ارسال چت» را بزنی.";};
 button.addEventListener("click",()=>{if(!speechRecognition)return;if(voiceRecording){speechRecognition.stop();return;}try{speechRecognition.start();}catch(error){status.textContent="میکروفون آماده نیست؛ چند لحظه بعد دوباره تلاش کن.";}});
 confirm.addEventListener("click",()=>{if(voiceRecording)speechRecognition.stop();confirm.disabled=true;delete confirm.dataset.ready;status.textContent="متن تأیید شد و هنوز ارسال نشده است. برای فرستادن، «ارسال چت» را بزن.";input.focus({preventScroll:true});});
 input.addEventListener("input",()=>{if(input.value.trim()){confirm.disabled=false;confirm.dataset.ready="1";}else{confirm.disabled=true;delete confirm.dataset.ready;}});
}
async function chatSend(){
 if(chatSending)return;
 const m=my(),input=$("chatInput"),text=input.value.trim();if(!text||!m?.alive)return;
 chatSending=true;
 try{
  if(data.phase==="شب"){
   if(!mafia(m.role))return say("voteMsg","گفت‌وگوی شب فقط برای تیم مافیاست.");
   const mafiaMessage={id:pid,name:m.name,text:text.slice(0,500),at:Date.now(),roomId:room,gameId:data?.gameId||room,phase:data.phase,stage:data.dayStage,channel:"mafia",type:"mafia-chat"};await push(ref(db,`rooms/${room}/mafiaChat`),mafiaMessage);await recordHistory({...mafiaMessage,type:"mafia-chat",day:Number(data.day),phase:data.phase,stage:data.dayStage});
  }else{
   const day=String(data.day),used=!!data.speechUsed?.[day]?.[pid],bonus=!!data.extraSpeech?.[day]?.[pid],speaker=data.speakerOrder?.[data.speakerIndex||0],stage=data.dayStage;
   if(data.phase!=="روز"||!["معارفه","بحث","دفاع"].includes(stage)||m.silencedUntilDay===Number(day))return say("voteMsg","در این مرحله اجازه صحبت نداری.");
   if(stage==="دفاع"&&(data.defenseCandidate!==pid||data.defenseDone))return say("voteMsg","فقط نامزد دفاعیه و آن هم یک بار می‌تواند صحبت کند.");
   const challengeTurn=stage==="بحث"&&data.activeChallenge?.challenger===pid&&Number(data.activeChallenge?.day)===Number(day);
   const isRegularTurn=["معارفه","بحث"].includes(stage)&&speaker===pid&&!used&&!data.activeChallenge;
   const isBonusTurn=stage==="بحث"&&bonus&&speaker!==pid&&!data.activeChallenge;
   if(["معارفه","بحث"].includes(stage)&&!isRegularTurn&&!isBonusTurn&&!challengeTurn)return say("voteMsg",`خارج از نوبت است؛ نوبت ${playersName(speaker)} است.`);
   const message={id:pid,name:m.name,text:text.slice(0,500),at:Date.now(),roomId:room,gameId:data?.gameId||room,phase:data.phase,stage:data.dayStage,channel:"public",type:"chat"};
   await push(ref(db,`rooms/${room}/chat`),message);
   await recordHistory({...message,type:"chat",day:Number(day),phase:data.phase,stage});
   if(stage==="دفاع")await set(ref(db,`rooms/${room}/defenseDone`),true);
   if(stage==="معارفه"||stage==="بحث"){
    if(isRegularTurn)await update(ref(db,`rooms/${room}`),{[`speechUsed/${day}/${pid}`]:true,speakerIndex:(data.speakerIndex||0)+1});
    else if(isBonusTurn)await set(ref(db,`rooms/${room}/extraSpeech/${day}/${pid}`),false);
    if(challengeTurn){await update(ref(db,`rooms/${room}`),{activeChallenge:null,[`extraSpeech/${day}/${pid}`]:false});}
   }
  }
  input.value="";$("voiceConfirmBtn").disabled=true;delete $("voiceConfirmBtn").dataset.ready;$("voiceStatus").textContent="برای نوشتن با صدا، دکمه میکروفون را بزن.";if(typingTimer)clearTimeout(typingTimer);await setPresence("");
  if(!input.disabled)input.focus({preventScroll:true});
 }catch(e){say("voteMsg",`ارسال پیام ناموفق بود: ${e.message||e}`);}
 finally{chatSending=false;}
}
async function requestChallenge(){
 const day=String(data.day),m=my(),order=data.speakerOrder||[],target=order[data.speakerIndex||0];
 if(!m?.alive||m.silencedUntilDay===Number(day)||data.phase!=="روز"||data.dayStage!=="بحث"||data.activeChallenge)return say("voteMsg","در این مرحله نمی‌توانی چالش بگیری.");
 if(!target||target===pid||!data.players?.[target]?.alive)return say("voteMsg","در حال حاضر نوبت بازیکن دیگری نیست.");
 const count=Object.keys(data.challengeGiven?.[day]?.[pid]||{}).length,max=Math.max(0,living().length-1);
 if(count>=max)return say("voteMsg","سهمیه چالش امروزت تمام شده.");
 if(data.challengeGiven?.[day]?.[pid]?.[target])return say("voteMsg","قبلاً همین بازیکن را به چالش گرفته‌ای.");
 await set(ref(db,`rooms/${room}/challengeRequests/${day}/${pid}/${target}`),{from:pid,to:target,accepted:false,at:Date.now()});
 await set(ref(db,`rooms/${room}/challengeGiven/${day}/${pid}/${target}`),true);
 say("voteMsg",`درخواست چالش برای ${playersName(target)} فرستاده شد.`);
}
async function acceptChallenge(challenger){
 const day=String(data.day),order=data.speakerOrder||[],speaker=order[data.speakerIndex||0];
 if(data.phase!=="روز"||data.dayStage!=="بحث"||data.activeChallenge||speaker!==pid)return say("voteMsg","فقط بازیکنی که نوبت صحبت اوست می‌تواند چالش را قبول کند.");
 const req=ref(db,`rooms/${room}/challengeRequests/${day}/${challenger}/${pid}`),s=await get(req);
 if(!s.exists()||s.val().accepted||!data.players?.[challenger]?.alive||data.players?.[challenger]?.silencedUntilDay===Number(day))return say("voteMsg","درخواست معتبر و قابل‌پاسخی از این بازیکن وجود ندارد.");
 await update(req,{accepted:true,acceptedBy:pid,acceptedAt:Date.now()});
 await update(ref(db,`rooms/${room}`),{[`extraSpeech/${day}/${challenger}`]:true,activeChallenge:{challenger,speaker:pid,day:Number(day),acceptedAt:Date.now()}});
 say("voteMsg",`درخواست ${playersName(challenger)} پذیرفته شد؛ نوبت ربات‌ها متوقف شد تا پیام چالش ارسال شود.`);
}
function actionAvailable(m){if(!m?.alive||data.status==="ended")return false;if(data.phase==="شب")return ["پدرخوانده","دکتر لکتر","دکتر","کارآگاه","جان‌سخت","روان‌پزشک","حرفه‌ای"].includes(m.role);if(data.dayStage==="نامزدی"||data.dayStage==="رأی نهایی")return true;return false;}
async function act(){const m=my();if(!m?.alive)return;if(!choice)return say("voteMsg","یک نفر را انتخاب کن.");if(data.phase==="شب"){let role=m.role,target=choice;if(role==="جان‌سخت"){if(!["__dead_roles__","__skip__"].includes(target))return say("voteMsg","فقط بله یا خیر را انتخاب کن.");await set(ref(db,`rooms/${room}/nightActions/${pid}`),{role,target,at:Date.now()});if(target==="__dead_roles__")await set(ref(db,`rooms/${room}/players/${pid}/toughChecks`),(m.toughChecks||0)+1);say("voteMsg",target==="__dead_roles__"?"درخواست استعلام امشب ثبت شد.":"تصمیم گرفتی امشب استعلام نگیری.");return;}if((role==="دکتر"||role==="دکتر لکتر")&&target===pid&&m.selfSaveUsed)return say("voteMsg","نجات خودت را قبلاً استفاده کرده‌ای.");const action={role,target,at:Date.now()};await set(ref(db,`rooms/${room}/nightActions/${pid}`),action);if((role==="دکتر"||role==="دکتر لکتر")&&target===pid)await set(ref(db,`rooms/${room}/players/${pid}/selfSaveUsed`),true);say("voteMsg","اقدام شب ثبت شد.");}else if(data.dayStage==="نامزدی"){await set(ref(db,`rooms/${room}/nominations/${pid}`),choice);await recordHistory({type:"nomination",voter:pid,target:choice,name:m.name,day:Number(data.day),phase:data.phase,stage:data.dayStage});say("voteMsg",choice==="__white__"?"رأی سفید ثبت شد؛ هیچ‌کس را نامزد نکردی.":"نامزدی ثبت شد.");}else if(data.dayStage==="رأی نهایی"){await set(ref(db,`rooms/${room}/finalVotes/${pid}`),choice);await recordHistory({type:"final-vote",voter:pid,target:choice,name:m.name,day:Number(data.day),phase:data.phase,stage:data.dayStage});say("voteMsg",choice==="__white__"?"رأی سفید ثبت شد؛ به هیچ‌کس رأی ندادی.":"رأی نهایی ثبت شد.");}}
async function askBots(mode,players,chat,speakerId=""){
 // Build every AI prompt from one fresh Firebase snapshot. Never trust a caller's
 // cached `data`, chat array, or player array as the source of conversation memory.
 const requestRoom=room,requestGameId=data?.gameId||"",requestToken=`${requestRoom}:${requestGameId}`;
 if(!requestRoom||!requestGameId||data?.status!=="playing")throw Error("بازی فعالی برای درخواست هوش مصنوعی وجود ندارد.");
 const initial=await get(ref(db,`rooms/${requestRoom}`));
 if(!initial.exists())throw Error("اتاق بازی دیگر وجود ندارد.");
 const state=initial.val();
 if(room!==requestRoom||state.gameId!==requestGameId||state.status!=="playing")throw Error("بازی هنگام آماده‌سازی درخواست هوش مصنوعی تغییر کرده است.");
 const requestDay=Number(state.day||1),requestPhase=state.phase||"",requestStage=String(state.dayStage||"");
 const allPlayers=Object.values(state.players||{}).filter(p=>p?.alive);
 const selectedPlayers=mode==="mafiaChat"?allPlayers.filter(p=>mafia(p.role)):allPlayers;
 const sourceChat=mode==="mafiaChat"?state.mafiaChat:state.chat;
 const exactRecords=value=>chatRows(value).filter(x=>x&&x.roomId===requestRoom&&x.gameId===requestGameId);
 const allHistory=exactRecords(state.history);
 const memoryRows=mode==="mafiaChat"
  ?allHistory.filter(x=>x.type==="mafia-chat"||(x.type!=="mafia-chat"&&x.phase!=="شب"))
  :allHistory.filter(x=>x.type!=="mafia-chat"&&x.phase!=="شب"&&x.channel!=="mafia");
 const memory=memoryRows.slice(-40).map(x=>({roomId:x.roomId,gameId:x.gameId,day:x.day,type:x.type,name:x.name,text:String(x.text||"").slice(0,200),voter:x.voter,target:x.target,phase:x.phase,stage:x.stage}));
 const safeChat=exactRecords(sourceChat).filter(c=>mode==="mafiaChat"||(c.type!=="mafia-chat"&&c.phase!=="شب"&&c.channel!=="mafia"));
 const requestId=`${requestToken}:${mode}:${speakerId}:${Date.now()}:${Math.random().toString(36).slice(2,10)}`;
 const payload={roomId:requestRoom,gameId:requestGameId,requestId,mode,speakerId,
  players:selectedPlayers.map(p=>({id:p.id,name:p.name,bot:!!p.bot,alive:!!p.alive,role:p.bot?p.role:undefined,privateInfo:p.bot?p.privateInfo:undefined,toughChecks:p.bot?p.toughChecks:undefined,selfSaveUsed:p.bot?p.selfSaveUsed:undefined})),
  day:requestDay,stage:requestStage,defenseCandidate:state.defenseCandidate||null,
  chat:safeChat.slice(-30).map(c=>({id:c.id,name:c.name,text:String(c.text||"").slice(0,500),roomId:c.roomId,gameId:c.gameId,type:c.type,phase:c.phase,channel:c.channel})),history:memory};
 let lastErr=null;
 for(let attempt=0;attempt<2;attempt++){
  try{
   const before=await get(ref(db,`rooms/${requestRoom}`));
   if(room!==requestRoom||!before.exists()||before.val().gameId!==requestGameId||before.val().status!=="playing"||Number(before.val().day||1)!==requestDay||before.val().phase!==requestPhase||String(before.val().dayStage||"")!==requestStage)throw Error("درخواست قدیمی بازی لغو شد.");
   const res=await fetch("/.netlify/functions/mafia-ai",{method:"POST",cache:"no-store",headers:{"Content-Type":"application/json","Cache-Control":"no-cache","Pragma":"no-cache"},body:JSON.stringify(payload)});
   const b=await res.json().catch(()=>({}));
   if(!res.ok)throw Error(b.error||`خطای ارتباط با هوش مصنوعی (HTTP ${res.status})`);
   const latest=await get(ref(db,`rooms/${requestRoom}`));
   if(room!==requestRoom||!latest.exists()||latest.val().gameId!==requestGameId||latest.val().status!=="playing"||Number(latest.val().day||1)!==requestDay||latest.val().phase!==requestPhase||String(latest.val().dayStage||"")!==requestStage)throw Error("پاسخ هوش مصنوعی متعلق به مرحله قدیمی یا بازی پایان‌یافته بود و نادیده گرفته شد.");
   return b;
  }catch(err){lastErr=err;if(attempt===0&&room===requestRoom&&data?.gameId===requestGameId&&data?.status==="playing"&&Number(data?.day||1)===requestDay&&data?.phase===requestPhase&&String(data?.dayStage||"")===requestStage)await new Promise(r=>setTimeout(r,700));else break;}
 }
 throw lastErr||Error("خطای هوش مصنوعی");
}
async function recordHistory(item){
 try{
  const targetRoom=room,targetGame=data?.gameId;if(!targetRoom||!targetGame||data?.status!=="playing")return;
  const at=typeof item.at==="number"?item.at:Date.now();
  const latest=await get(ref(db,`rooms/${targetRoom}`));if(room!==targetRoom||!latest.exists()||latest.val().gameId!==targetGame||latest.val().status!=="playing")return;
  await push(ref(db,`rooms/${targetRoom}/history`),{...item,roomId:targetRoom,gameId:targetGame,at});
 }catch(e){console.warn("History write failed",e);}
}
function addSystemChat(text,day){const entry={id:"system",name:"📜 راوی",text,at:Date.now(),system:true,day,roomId:room,gameId:data?.gameId||room};const key=push(ref(db,`rooms/${room}/chat`)).key;return {[key]:entry};}
async function autoNightBotActions(){
 if(!data||data.status!=="playing"||data.host!==pid||data.phase!=="شب"||!data.nightStartedAt)return;
 const key=`${room}:${data.day}:${data.nightStartedAt||0}`;
 if(nightBotActionKey===key)return;
 nightBotActionKey=key;
 try{
  const initial=await get(ref(db,`rooms/${room}`));if(!initial.exists())return;
  const current=initial.val();if(current.host!==pid||current.status!=="playing"||current.phase!=="شب")return;data=current;
  const alive=Object.values(current.players||{}).filter(p=>p.alive);
  const bots=alive.filter(p=>p.bot&&["پدرخوانده","دکتر لکتر","دکتر","کارآگاه","جان‌سخت","روان‌پزشک","حرفه‌ای"].includes(p.role)&&!current.nightActions?.[p.id]);
  if(!bots.length)return;
  const ai=await askBots("night",alive,[]);
  const latest=await get(ref(db,`rooms/${room}`));if(!latest.exists())return;
  const fresh=latest.val();if(fresh.host!==pid||fresh.status!=="playing"||fresh.phase!=="شب"||Number(fresh.day)!==Number(current.day))return;
  const patch={};
  for(const [id,a] of Object.entries(ai.nightActions||{})){
   const bot=fresh.players?.[id],target=fresh.players?.[a.target];
   if(!bot?.bot||!bot.alive||fresh.nightActions?.[id])continue;
   if(bot.role==="جان‌سخت"){if(a.target!=="__dead_roles__"&&a.target!=="__skip__")continue;if(a.target==="__dead_roles__"&&(bot.toughChecks||0)>=3)continue;patch[`nightActions/${id}`]={role:bot.role,target:a.target,at:Date.now(),bot:true};continue;}
   if(!target?.alive)continue;
   if(bot.role==="پدرخوانده"&&mafia(target.role))continue;
   if(bot.role==="دکتر لکتر"&&!mafia(target.role))continue;
   if((bot.role==="دکتر"||bot.role==="دکتر لکتر")&&a.target===id&&bot.selfSaveUsed)continue;
   patch[`nightActions/${id}`]={role:bot.role,target:a.target,at:Date.now(),bot:true};
  }
  if(Object.keys(patch).length)await update(ref(db,`rooms/${room}`),patch);
 }catch(err){console.warn("Bot night decisions were not ready; fallback will be used at dawn",err);}
}
function fallbackNightAction(bot,players,day){
 const alive=Object.values(players).filter(p=>p.alive),others=alive.filter(p=>p.id!==bot.id);
 let options=others;
 if(bot.role==="پدرخوانده")options=others.filter(p=>!mafia(p.role));
 else if(bot.role==="دکتر لکتر")options=others.filter(p=>mafia(p.role));
 else if(bot.role==="دکتر"&&!bot.selfSaveUsed)options=alive;
 else if(bot.role==="جان‌سخت")return (bot.toughChecks||0)<3?{role:bot.role,target:"__dead_roles__",at:Date.now(),bot:true}:null;
 else if(bot.role==="دکتر")options=others;
 if(!options.length)return null;
 const seed=(Number(day||1)+Array.from(bot.id).reduce((a,c)=>a+c.charCodeAt(0),0))%options.length;
 return {role:bot.role,target:options[seed].id,at:Date.now(),bot:true};
}
function autoNightTimer(){
 if(!data||data.status!=="playing"||data.host!==pid||data.phase!=="شب")return;
 const key=`${room}:${data.day}:${data.nightStartedAt||0}`;if(nightTimerKey===key&&nightTimer)return;
 if(nightTimer)clearTimeout(nightTimer);nightTimerKey=key;
 const started=Number(data.nightStartedAt)||Date.now();
 if(!data.nightStartedAt){update(ref(db,`rooms/${room}`),{nightStartedAt:started});}
 const remaining=Math.max(0,60000-(Date.now()-started));
 nightTimer=setTimeout(async()=>{nightTimer=null;nightTimerKey="";const snap=await get(ref(db,`rooms/${room}`));if(!snap.exists())return;data=snap.val();if(data.host!==pid||data.status!=="playing"||data.phase!=="شب")return;if(busy){nightTimer=setTimeout(()=>{nightTimer=null;autoNightTimer();},1000);return;}await hostAdvance();},remaining);
}
function win(players){const a=Object.values(players).filter(p=>p.alive),m=a.filter(p=>mafia(p.role)).length,c=a.length-m;if(!m)return"شهروندان برنده شدند!";if(m>=c)return"مافیا برنده شد!";return null;}
function hostActionLabel(){if(data.phase==="شب")return"حل اتفاقات شب و طلوع";switch(data.dayStage){case"معارفه":return"پایان معارفه و شروع شب";case"بحث":return"پایان بحث و شروع نامزدی";case"نامزدی":return"پایان نامزدی و اعلام دفاعیه";case"دفاع":return"پایان دفاعیه و شروع رأی نهایی";case"رأی نهایی":return"اعلام نتیجه رأی نهایی";default:return"ادامه";}}
function nominationThreshold(aliveCount){if(aliveCount>=10)return 5;if(aliveCount===9)return 4;if(aliveCount>=6)return 3;return 2;}
function nominationVoteSummary(voteMap,players){const lines=Object.entries(voteMap||{}).map(([voter,target])=>{const from=players[voter]?.name||"بازیکن";if(target==="__white__")return `${from} ← رأی سفید`;const to=players[target]?.name;if(!to)return null;return `${from} ← ${to}`;}).filter(Boolean);return lines.length?lines.join("، "):"هیچ رأیی ثبت نشد.";}
function voteTallySummary(voteMap,players){const counts={};let whiteCount=0;for(const [voter,target] of Object.entries(voteMap||{})){if(!players[voter]?.alive)continue;if(target==="__white__"){whiteCount++;continue;}if(players[target]?.alive)counts[target]=(counts[target]||0)+1;}const ranked=Object.entries(counts).sort((a,b)=>b[1]-a[1]).map(([id,n])=>`${players[id]?.name||"بازیکن"}: ${n} رأی`);if(whiteCount)ranked.push(`رأی سفید: ${whiteCount}`);return ranked.length?ranked.join(" | "):"هیچ رأی معتبری ثبت نشد.";}
function resolveBotVote(bot,aiVotes,chat,players,stage,defenseCandidate){
 const t=aiVotes?.[bot.id];
 if(t==="__white__")return"__white__";
 if(t&&players[t]?.alive&&t!==bot.id)return t;
 const acc={};
 for(const c of chat){
  if(c.id===bot.id)continue;
  const text=String(c.text||"");
  for(const p of Object.values(players)){
   if(!p.alive||p.id===bot.id)continue;
   if(text.includes(p.name)&&/(شک|مشکوک|اتهام|مافیا|رأی)/.test(text))acc[p.id]=(acc[p.id]||0)+1;
  }
 }
 const ranked=Object.entries(acc).sort((a,b)=>b[1]-a[1]);
 if(ranked.length&&ranked[0][1]>0)return ranked[0][0];
 if(stage==="رأی نهایی"&&defenseCandidate&&players[defenseCandidate]?.alive){
   const targetName=players[defenseCandidate].name;
   const accusations=chat.filter(c=>String(c.text||"").includes(targetName)&&/(مافیا|تناقض|دروغ|مشکوک|اتهام)/.test(String(c.text||""))).length;
   return accusations>=2?"__white__":defenseCandidate;
  }
 return"__white__";
}
async function hostAdvance(){
 if(data.host!==pid||busy)return;
 busy=true;
 try{
  const players=structuredClone(data.players),day=Number(data.day||1),stage=data.dayStage;
  if(data.phase==="روز"){
   if(stage==="معارفه"){
    if((data.speakerIndex||0)<(data.speakerOrder||[]).length)return say("gameNotice","تا وقتی همه بازیکنان معرفی و صحبت نکرده‌اند، روز معارفه تمام نمی‌شود.");
    const log="روز معارفه تمام شد؛ شب آغاز می‌شود. مافیا از ابتدا هم‌تیمی‌ها را می‌شناسد و از همین شب اول شلیک و اقدامات شبانه انجام می‌شود.";
    await update(ref(db,`rooms/${room}`),{phase:"شب",dayStage:"",nightActions:{},mafiaChat:{},nightStartedAt:Date.now(),activeChallenge:null,log});
    await recordHistory({type:"phase",day,phase:"شب",text:log});return;
   }
   if(stage==="بحث"){
    const order=data.speakerOrder||[],idx=data.speakerIndex||0;
    if(idx<order.length)return say("gameNotice","هنوز همه بازیکنان نوبت صحبت خود را تمام نکرده‌اند.");
    if(day===1){
     const log="بحث روز اول تمام شد؛ طبق قانون، رأی‌گیری نداریم و شب آغاز می‌شود.";
     await update(ref(db,`rooms/${room}`),{phase:"شب",dayStage:"",nightActions:{},nightStartedAt:Date.now(),activeChallenge:null,log});
     await recordHistory({type:"phase",day,phase:"شب",text:log});return;
    }
    await update(ref(db,`rooms/${room}`),{dayStage:"نامزدی",nominations:{},log:"بحث تمام شد؛ نامزدی آغاز شد."});return;
   }
   if(stage==="نامزدی"){
    const nomsMap={...(data.nominations||{})},botList=Object.values(players).filter(p=>p.bot&&p.alive);
    if(botList.length){
     let ai={votes:{}};
     try{ai=await askBots("votes",Object.values(players).filter(p=>p.alive),chatRows(data.chat));}catch(err){console.warn("AI vote (nomination) failed",err);}
     const chat=chatRows(data.chat);
     for(const b of botList){
      const promisedWhite=chat.some(c=>c.id===b.id&&/(?:ر[أا]ی\s*سفید\s*(?:بدیم|بدهیم|می\s*دیم|می\s*دهیم)|سفید\s*ر[أا]ی\s*(?:بدیم|بدهیم)|بهتره\s*ر[أا]ی\s*سفید)/.test(String(c.text||"")));
      const t=promisedWhite?"__white__":resolveBotVote(b,ai.votes,chat,players,"نامزدی",null);
      nomsMap[b.id]=t;
     }
    }
    for(const [voter,target] of Object.entries(nomsMap))if(players[voter]?.bot)await recordHistory({type:"nomination",voter,target,name:players[voter].name,day,phase:"روز",stage:"نامزدی"});
    const counts={};
    for(const [voter,target] of Object.entries(nomsMap))if(players[voter]?.alive&&target!=="__white__"&&players[target]?.alive)counts[target]=(counts[target]||0)+1;
    const sorted=Object.entries(counts).sort((a,b)=>b[1]-a[1]);
    const aliveCount=Object.values(players).filter(p=>p.alive).length,required=nominationThreshold(aliveCount),summary=nominationVoteSummary(nomsMap,players),tally=voteTallySummary(nomsMap,players),top=sorted[0];
    if(!top||top[1]<required){
     const countText=top?`${players[top[0]]?.name||"نامزد"}: ${top[1]} رأی` :"هیچ نامزدی رأی نگرفت";
     const report=`هیچ‌کس به حد نصاب دفاعیه نرسید (حد نصاب ${required} رأی از ${aliveCount} بازیکن زنده بود؛ ${countText}). گزارش کامل نامزدی: ${summary} | جمع رأی‌ها: ${tally}`;
     await update(ref(db,`rooms/${room}`),{phase:"شب",dayStage:"",nightActions:{},nightStartedAt:Date.now(),activeChallenge:null,nightReport:report,log:`${report} شب آغاز شد.`,chat:{...data.chat,...addSystemChat(`🗳️ ${report}`,day)}});
     await recordHistory({type:"vote-report",day,phase:"روز",stage:"نامزدی",text:report});return;
    }
    const report=`گزارش رأی نامزدی: ${summary} | جمع رأی‌ها: ${tally}`;
    await update(ref(db,`rooms/${room}`),{dayStage:"دفاع",defenseCandidate:top[0],defenseDone:false,finalVotes:{},log:`${players[top[0]]?.name||"نامزد"} با ${top[1]} رأی (حد نصاب ${required}) به دفاعیه رفت. ${report}`,chat:{...data.chat,...addSystemChat(`🗳️ ${report}`,day)}});
    await recordHistory({type:"vote-report",day,phase:"روز",stage:"نامزدی",text:report});return;
   }
   if(stage==="دفاع"){
    if(!data.defenseDone)return say("gameNotice","ابتدا باید دفاعیه نامزد انجام شود.");
    await update(ref(db,`rooms/${room}`),{dayStage:"رأی نهایی",finalVotes:{},defenseDone:false,log:"دفاعیه تمام شد؛ رأی نهایی آغاز شد."});return;
   }
   if(stage==="رأی نهایی"){
    const voteMap={...(data.finalVotes||{})},botList=Object.values(players).filter(p=>p.bot&&p.alive);
    if(botList.length){
     let ai={votes:{}};
     try{ai=await askBots("votes",Object.values(players).filter(p=>p.alive),chatRows(data.chat));}catch(err){console.warn("AI vote (final) failed",err);}
     const chat=chatRows(data.chat),cand=data.defenseCandidate;
     for(const b of botList){
      const promisedWhite=chat.some(c=>c.id===b.id&&/(?:ر[أا]ی\s*سفید\s*(?:بدیم|بدهیم|می\s*دیم|می\s*دهیم)|سفید\s*ر[أا]ی\s*(?:بدیم|بدهیم)|بهتره\s*ر[أا]ی\s*سفید)/.test(String(c.text||"")));
      let t=promisedWhite?"__white__":resolveBotVote(b,ai.votes,chat,players,"رأی نهایی",cand);
      const afterDefense=chat.some(c=>c.id===b.id&&/(دفاع|دفاعیه)/.test(String(c.text||"")));
      if(afterDefense&&t!==cand&&t!=="__white__")t="__white__";
      voteMap[b.id]=t;
     }
    }
    for(const [voter,target] of Object.entries(voteMap))if(players[voter]?.bot)await recordHistory({type:"final-vote",voter,target,name:players[voter].name,day,phase:"روز",stage:"رأی نهایی"});
    const votes=Object.values(voteMap),target=data.defenseCandidate,count=votes.filter(x=>x===target).length,valid=votes.length;
    const summary=nominationVoteSummary(voteMap,players),tally=voteTallySummary(voteMap,players),voteReport=`گزارش کامل رأی نهایی: ${summary} | جمع رأی‌ها: ${tally}`;
    const eliminated=!!(valid&&count>valid/2&&players[target]?.alive);
    if(eliminated)players[target].alive=false;
    const result=win(players),nextNight=!result;
    const outcome=eliminated?`${players[target].name} پس از دفاعیه با ${count} رأی از ${valid} رأی ثبت‌شده از بازی خارج شد.`:"رأی نهایی به اکثریت نرسید؛ کسی از بازی خارج نشد.";
    const log=`${outcome} ${voteReport} ${result||"شب فرا رسید."}`;
    await update(ref(db,`rooms/${room}`),{players,status:result?"ended":"playing",phase:result?"روز":"شب",dayStage:result?"پایان":"",finalVotes:voteMap,votes:{},nightActions:{},nightStartedAt:nextNight?Date.now():0,activeChallenge:null,log,nightReport:voteReport,chat:{...data.chat,...addSystemChat(`⚖️ ${voteReport}`,day)}});
    if(result)await clearRoomAiMemory(room,data.gameId);
    else await recordHistory({type:"vote-report",day,phase:"روز",stage:"رأی نهایی",text:`${outcome} ${voteReport}`});return;
   }
  }else if(data.phase==="شب"){
   const acts={...(data.nightActions||{})},alive=Object.values(players).filter(p=>p.alive),god=alive.find(p=>p.role==="پدرخوانده"),doctor=alive.find(p=>p.role==="دکتر"),lecter=alive.find(p=>p.role==="دکتر لکتر"),pro=alive.find(p=>p.role==="حرفه‌ای");
   for(const b of alive.filter(p=>p.bot&&["پدرخوانده","دکتر لکتر","دکتر","کارآگاه","جان‌سخت","روان‌پزشک","حرفه‌ای"].includes(p.role))){
    if(!acts[b.id]){const fallback=fallbackNightAction(b,players,day);if(fallback)acts[b.id]=fallback;}
   }
   for(const [id,a] of Object.entries(acts)){
    const b=players[id];if(!b?.bot||!b.alive)continue;if(b.role==="جان‌سخت"){if(a.target==="__dead_roles__"&&(b.toughChecks||0)<3)b.toughChecks=(b.toughChecks||0)+1;continue;}if(!players[a.target]?.alive)continue;
    if((b.role==="دکتر"||b.role==="دکتر لکتر")&&a.target===id&&b.selfSaveUsed){delete acts[id];continue;}
    if((b.role==="دکتر"||b.role==="دکتر لکتر")&&a.target===id)b.selfSaveUsed=true;
   }
   const shot=acts[god?.id]?.target,saves=[acts[doctor?.id]?.target,acts[lecter?.id]?.target].filter(Boolean);
   const eliminatedNames=[],proShot=acts[pro?.id]?.target;
   if(shot&&players[shot]?.alive){
    if(players[shot].role==="جان‌سخت"&&!players[shot].toughSurvived){players[shot].toughSurvived=true;}
    else if(saves.includes(shot)){}
    else if(players[shot].role==="حرفه‌ای"&&!players[shot].vestUsed){players[shot].vestUsed=true;}
    else{players[shot].alive=false;eliminatedNames.push(players[shot].name);}
   }
   if(pro&&proShot&&players[proShot]?.alive){
    if(mafia(players[proShot].role)){players[proShot].alive=false;eliminatedNames.push(players[proShot].name);}
    else{players[pro].alive=false;eliminatedNames.push(players[pro].name);}
   }
   const nextDay=day+1,toughGuy=alive.find(p=>p.role==="جان‌سخت"),toughAction=toughGuy?acts[toughGuy.id]:null;
   
   if(toughAction?.target==="__dead_roles__"){
    const eliminated=Object.values(players).filter(p=>!p.alive),counts={};
    eliminated.forEach(p=>{counts[p.role]=(counts[p.role]||0)+1;});
    const details=Object.entries(counts).map(([role,n])=>`${n} ${role}`).join("، ");
    
    toughGuy.privateInfo=`نتیجه استعلام جان‌سخت: ${eliminated.length} بازیکن حذف شده‌اند؛ ${details||"هنوز کسی حذف نشده است"}.`;
   }
   for(const p of alive){
    const a=acts[p.id];if(!a||!players[a.target])continue;
    if(p.role==="کارآگاه")players[p.id].privateInfo=`استعلام شب: ${players[a.target].name} ${mafia(players[a.target].role)&&players[a.target].role!=="پدرخوانده"?"عضو مافیاست.":"عضو مافیا نیست."}`;
    if(p.role==="روان‌پزشک"&&players[a.target].alive)players[a.target].silencedUntilDay=nextDay;
   }
   const result=win(players);
   const uniqueEliminated=[...new Set(eliminatedNames)];
   const report=uniqueEliminated.length
    ?`🌅 اتفاقات شب: متأسفانه ${uniqueEliminated.join(" و ")} از بازی خارج شدند.`
    :"🌅 اتفاقات شب: خوشبختانه امشب کسی از بازی خارج نشد.";
   const announcement=addSystemChat(report,nextDay);
   const log=result||`روز ${nextDay} آغاز شد؛ ${report}`;
   await update(ref(db,`rooms/${room}`),{players,status:result?"ended":"playing",phase:"روز",day:nextDay,dayStage:result?"پایان":"بحث",votes:{},nominations:{},finalVotes:{},nightActions:{},nightStartedAt:0,chat:announcement,mafiaChat:{},speechUsed:{},extraSpeech:{},challengeRequests:{},challengeGiven:{},activeChallenge:null,speakerOrder:speakerOrder(players,nextDay),speakerIndex:0,nightReport:report,log});
   if(result)await clearRoomAiMemory(room,data.gameId);
   else await recordHistory({type:"night-report",day,phase:"شب",text:report});
  }
 }catch(e){say("gameNotice",`خطا: ${e.message}`);}
 finally{busy=false;try{const latest=await get(ref(db,`rooms/${room}`));if(latest.exists()){data=latest.val();if(data?.status==="playing"){autoBotTurn();autoMafiaChat();autoNightBotActions();autoNightTimer();}}}catch(err){console.warn("Could not refresh room after phase advance",err);}}
}
function normalizeBotSpeech(value){return String(value||"").toLocaleLowerCase("fa").replace(/[يى]/g,"ی").replace(/[ك]/g,"ک").replace(/[ـً-ٰٟ]/g,"").replace(/[^\p{L}\p{N}]+/gu," ").trim();}
function botSpeechSimilarity(a,b){const aa=new Set(normalizeBotSpeech(a).split(/\s+/).filter(x=>x.length>2)),bb=new Set(normalizeBotSpeech(b).split(/\s+/).filter(x=>x.length>2));if(!aa.size||!bb.size)return 0;let common=0;for(const x of aa)if(bb.has(x))common++;return common/Math.max(aa.size,bb.size);}
function isRepeatedBotSpeech(text,chat,botId){const rows=chatRows(chat).filter(x=>x&&x.channel!=="mafia"&&x.type!=="mafia-chat").slice(-35);return rows.some(x=>x.id===botId&&botSpeechSimilarity(text,x.text)>=0.62)||rows.some(x=>x.id!==botId&&botSpeechSimilarity(text,x.text)>=0.88);}
function buildNonRepeatingBotFallback(botId,day,chat){
 const rows=chatRows(chat).filter(x=>x&&x.type!=="system"&&x.id!==botId&&String(x.text||"").trim()).slice(-12);
 const last=rows.at(-1),name=last?.name||"دوستان",snippet=String(last?.text||"").replace(/\s+/g," ").trim().slice(0,65);
 const candidates=snippet?[
  `${name}، منظورت از «${snippet}» دقیقاً چیست؟ می‌خواهم قبل از نتیجه‌گیری روشنش کنیم.`,
  `در حرف ${name} یک نکته مشخص هست: «${snippet}». کسی می‌تواند درباره‌اش توضیح بدهد؟`,
  `بیایید روی همین حرف ${name} مکث کنیم؛ «${snippet}» با موضع قبلی‌اش چه نسبتی دارد؟`,
  `من هنوز درباره گفته ${name} قانع نشدم؛ مخصوصاً بخش «${snippet}». دلیلش را دقیق‌تر می‌خواهم.`
 ]:[
  "فعلاً ادعای مشخصی برای متهم کردن کسی ندارم؛ بهتر است هرکس دلیلش را روشن و مستقیم بگوید.",
  "برای تصمیم‌گیری به یک نمونه مشخص از رفتار مشکوک نیاز دارم؛ اسم بردن بدون شاهد کمکی نمی‌کند.",
  "بهتر است موضع هرکس را با رأیی که ثبت می‌کند مقایسه کنیم؛ آنجا می‌شود دقیق‌تر قضاوت کرد.",
  "اگر کسی اتهامی دارد، لطفاً بگوید کدام جمله یا رفتار باعث این شک شده است.",
  "من فعلاً روی دلیل‌های قابل بررسی تمرکز می‌کنم؛ حدس کلی به تنهایی برایم کافی نیست.",
  "قبل از رأی، می‌خواهم بدانم کدام ادعا با حرف‌های قبلی گوینده جور درنمی‌آید."
 ];
 const recent=chatRows(chat).slice(-40).map(x=>x?.text||"");
 const seed=(Number(day||1)*31+Array.from(String(botId)).reduce((a,c)=>a+c.charCodeAt(0),0))%candidates.length;
 for(let i=0;i<candidates.length;i++){const candidate=candidates[(seed+i)%candidates.length];if(!recent.some(t=>botSpeechSimilarity(candidate,t)>=0.58))return candidate;}
 return `برای اینکه حرف تکراری نزنم، فعلاً فقط یک سؤال مشخص دارم: کدام گفته یا رأی را می‌توانیم با شاهد بررسی کنیم؟`;
}
async function autoBotTurn(){
 if(!data||data.status!=="playing"||data.host!==pid||busy)return;
 if(data.phase!=="روز"||!["معارفه","بحث","دفاع"].includes(data.dayStage))return;
 if(data.activeChallenge){if(autoTimer)clearTimeout(autoTimer);autoTimer=null;botScheduledKey="";const current=(data.speakerOrder||[])[data.speakerIndex||0];if(data.players?.[current]?.bot)setPresenceForBot(current,"");return;}
 const isDefense=data.dayStage==="دفاع",idx=data.speakerIndex||0;
 const speakerId=isDefense?data.defenseCandidate:(data.speakerOrder||[])[idx];
 const p=data.players?.[speakerId];
 if(!p?.bot||(isDefense&&data.defenseDone))return;
 if(!isDefense&&data.speechUsed?.[String(data.day)]?.[p.id]){
  await set(ref(db,`rooms/${room}/speakerIndex`),idx+1);return;
 }
 const turnKey=`${room}:${data.day}:${data.dayStage}:${p.id}:${idx}`;
 if(botTurnKey===turnKey||botScheduledKey===turnKey)return;
 if(autoTimer)clearTimeout(autoTimer);
 botScheduledKey=turnKey;
 setPresenceForBot(p.id,"thinking");
 const previousText=chatRows(data.chat).at(-1)?.text||"";autoTimer=setTimeout(()=>runScheduledBotTurn(turnKey,p.id,isDefense,idx),botSpeechGap(previousText));
}
async function runScheduledBotTurn(turnKey,botId,isDefense,idx){
 if(botScheduledKey!==turnKey)return;
 if(busy){autoTimer=setTimeout(()=>runScheduledBotTurn(turnKey,botId,isDefense,idx),500);return;}
 botScheduledKey="";busy=true;botTurnKey=turnKey;
 try{
  const fresh=await get(ref(db,`rooms/${room}`));if(!fresh.exists())return;data=fresh.val();
  if(data.host!==pid||data.status!=="playing"||data.phase!=="روز"||!(["معارفه","بحث","دفاع"].includes(data.dayStage)))return;
  const currentIndex=data.speakerIndex||0,currentId=isDefense?data.defenseCandidate:(data.speakerOrder||[])[currentIndex];
  if(currentId!==botId||data.activeChallenge||(isDefense&&data.defenseDone)||(!isDefense&&data.speechUsed?.[String(data.day)]?.[botId]))return;
  const p=data.players?.[botId];if(!p?.alive||!p.bot)return;
  if(!isDefense&&data.dayStage==="بحث"){
   const incoming=Object.entries(data.challengeRequests?.[String(data.day)]||{}).find(([challenger,targets])=>targets?.[botId]&&!targets[botId].accepted&&data.players?.[challenger]?.alive&&data.players?.[challenger]?.silencedUntilDay!==Number(data.day));
   if(incoming){const [challenger]=incoming;const req=ref(db,`rooms/${room}/challengeRequests/${data.day}/${challenger}/${botId}`);await update(req,{accepted:true,acceptedBy:botId,acceptedAt:Date.now()});await update(ref(db,`rooms/${room}`),{[`extraSpeech/${data.day}/${challenger}`]:true,activeChallenge:{challenger,speaker:botId,day:Number(data.day),acceptedAt:Date.now()}});return;}
  }
  let speechText="";const turnGameId=data.gameId,turnRoom=room,turnDay=Number(data.day),turnStage=data.dayStage;
  try{
   const res=await askBots("day",living(),chatRows(data.chat),botId);
   const speech=(res.speeches||[]).find(x=>x.id===botId&&typeof x.text==="string"&&x.text.trim());
   if(speech)speechText=speech.text.trim().slice(0,500);
   if(speechText&&isRepeatedBotSpeech(speechText,data.chat,botId)){console.warn("Repeated bot speech rejected",{room,gameId:turnGameId,botId,day:turnDay});speechText="";}
  }catch(err){say("gameNotice",`${p.name} پاسخ مدل نگرفت؛ از صحبت جایگزین استفاده شد.`);}
  if(!speechText)speechText=buildNonRepeatingBotFallback(botId,turnDay,data.chat);
  const latest=await get(ref(db,`rooms/${room}`));
  if(latest.exists()){
   const latestData=latest.val();data=latestData;
   if(room!==turnRoom||latestData.gameId!==turnGameId||latestData.status!=="playing"||Number(latestData.day)!==turnDay||latestData.dayStage!==turnStage||latestData.activeChallenge)return;
  }
  const botMessage={id:botId,name:p.name,text:speechText,at:Date.now(),roomId:room,gameId:data?.gameId||room,phase:data.phase,stage:data.dayStage,channel:"public",type:"chat"};await push(ref(db,`rooms/${room}/chat`),botMessage);await recordHistory({...botMessage,type:"chat",day:Number(data.day),phase:data.phase,stage:data.dayStage});
  if(isDefense)await set(ref(db,`rooms/${room}/defenseDone`),true);
  else await update(ref(db,`rooms/${room}`),{[`speechUsed/${data.day}/${botId}`]:true,speakerIndex:currentIndex+1});
 }catch(e){say("gameNotice",`خطا در نوبت ${botId}: ${e.message||e}`);}
 finally{
  await setPresenceForBot(botId,"");busy=false;botTurnKey="";
  const snap=await get(ref(db,`rooms/${room}`));if(snap.exists()){data=snap.val();render();autoBotTurn();}
 }
}
async function setPresenceForBot(botId,state,channel="public"){try{const branch=channel==="mafia"?"mafiaPresence":"presence",r=ref(db,`rooms/${room}/${branch}/${botId}`);if(state)await set(r,{state,at:Date.now()});else await remove(r);}catch{}}

const mafiaChatFallback=[
 "خب، حالا که همدیگه رو شناختیم باید حواسمون به حرف‌هامون تو روز باشه.",
 "به نظرم فعلاً عجله نکنیم؛ بهتره ببینیم شهر به چه کسی شک می‌کنه.",
 "من سعی می‌کنم تو بحث طبیعی رفتار کنم؛ شما هم بی‌دلیل از هم دفاع نکنید.",
 "برای شب‌های بعد باید هماهنگ باشیم، ولی رأی‌هامون خیلی تابلو و یکسان نباشه.",
 "از حرف‌های روز برداشت‌هاتون رو اینجا بگید تا با هم تصمیم بگیریم."
];
async function autoMafiaChat(){
 if(!data||data.status!=="playing"||data.host!==pid||data.phase!=="شب")return;
 const team=living().filter(p=>mafia(p.role));
 const bots=team.filter(p=>p.bot);
 if(!bots.length)return;
 const nightKey=`${room}:${data.day}`;
 if(mafiaChatNightKey!==nightKey){
  if(mafiaChatTimer)clearTimeout(mafiaChatTimer);
  mafiaChatNightKey=nightKey;mafiaChatScheduledKey="";mafiaChatIntroIndex=0;mafiaChatInitialBots=bots.map(p=>p.id);
  mafiaChatHandledHuman=chatRows(data.mafiaChat).filter(c=>!data.players?.[c.id]?.bot).length;
 }
 if(mafiaChatScheduledKey)return;
 const rows=chatRows(data.mafiaChat),humanCount=rows.filter(c=>!data.players?.[c.id]?.bot).length;
 let botId="",isReply=false;
 if(mafiaChatIntroIndex<mafiaChatInitialBots.length){botId=mafiaChatInitialBots[mafiaChatIntroIndex];}
 else if(humanCount>mafiaChatHandledHuman){botId=bots[(humanCount+mafiaChatIntroIndex)%bots.length]?.id;isReply=true;}
 else return;
 if(!botId||!data.players?.[botId]?.alive)return;
 const turnKey=`${nightKey}:${botId}:${rows.length}`;mafiaChatScheduledKey=turnKey;
 await setPresenceForBot(botId,"thinking","mafia");
 const previousText=rows.at(-1)?.text||"";mafiaChatTimer=setTimeout(()=>runMafiaChatTurn(turnKey,botId,isReply),botSpeechGap(previousText));
}
async function runMafiaChatTurn(turnKey,botId,isReply){
 if(mafiaChatScheduledKey!==turnKey)return;
 try{
  const fresh=await get(ref(db,`rooms/${room}`));if(!fresh.exists())return;data=fresh.val();
  if(data.host!==pid||data.status!=="playing"||data.phase!=="شب"||!data.players?.[botId]?.alive||!mafia(data.players[botId].role))return;
  const nightDay=Number(data.day),nightGameId=data.gameId,nightRoom=room;
  const team=Object.values(data.players).filter(p=>p.alive&&mafia(p.role));
  let textValue="";
  try{
   const res=await askBots("mafiaChat",team,chatRows(data.mafiaChat),botId);
   const msg=res.message||(res.messages||[]).find(x=>x.id===botId);
   if(msg&&typeof msg.text==="string")textValue=msg.text.trim().slice(0,500);
  }catch(err){say("gameNotice",`${data.players[botId].name} در چت مافیا از پاسخ مدل استفاده نکرد؛ پیام جایگزین ارسال شد.`);}
  if(!textValue){const n=mafiaChatIntroIndex%mafiaChatFallback.length;textValue=mafiaChatFallback[n];}
  const latest=await get(ref(db,`rooms/${nightRoom}`));if(room!==nightRoom||!latest.exists()||latest.val().gameId!==nightGameId||latest.val().phase!=="شب"||latest.val().status!=="playing"||Number(latest.val().day)!==nightDay)return;data=latest.val();
  const mafiaBotMessage={id:botId,name:data.players[botId].name,text:textValue,at:Date.now(),bot:true,roomId:room,gameId:data?.gameId||room,phase:data.phase,stage:data.dayStage,channel:"mafia",type:"mafia-chat"};await push(ref(db,`rooms/${room}/mafiaChat`),mafiaBotMessage);await recordHistory({...mafiaBotMessage,type:"mafia-chat",day:Number(data.day),phase:data.phase,stage:data.dayStage});
  if(isReply)mafiaChatHandledHuman++;else mafiaChatIntroIndex++;
 }catch(e){say("gameNotice",`خطا در چت مافیا: ${e.message||e}`);}
 finally{
  await setPresenceForBot(botId,"","mafia");mafiaChatScheduledKey="";
  const snap=await get(ref(db,`rooms/${room}`));if(snap.exists()){data=snap.val();render();autoMafiaChat();}
 }
}

async function leaveRoom(){
 const leavingRoom=room,leavingGame=data?.gameId||"",wasHost=data?.host===pid;
 if(!leavingRoom||!db){show("setup");return;}
 resetLocalBotState();
 try{
  if(roomUnsubscribe){roomUnsubscribe();roomUnsubscribe=null;}
  await remove(ref(db,`rooms/${leavingRoom}/presence/${pid}`));await remove(ref(db,`rooms/${leavingRoom}/mafiaPresence/${pid}`));
  const snap=await get(ref(db,`rooms/${leavingRoom}`));
  if(snap.exists()){
   const current=snap.val();
   if(wasHost&&current.status==="playing"&&current.gameId===leavingGame){
    await update(ref(db,`rooms/${leavingRoom}`),{status:"ended",dayStage:"پایان",log:"میزبان از بازی خارج شد؛ بازی پایان یافت."});
    await clearRoomAiMemory(leavingRoom,leavingGame);
   }else if(current.status==="lobby"&&wasHost){await update(ref(db,`rooms/${leavingRoom}`),{status:"ended",log:"میزبان از اتاق خارج شد."});await remove(ref(db,`rooms/${leavingRoom}/players/${pid}`));}
   else if(current.status==="lobby"||current.status==="playing"){
    await remove(ref(db,`rooms/${leavingRoom}/players/${pid}`));
    const remaining=await get(ref(db,`rooms/${leavingRoom}/players`));
    const humans=Object.values(remaining.val()||{}).filter(player=>!player.bot);
    if(current.status==="playing"&&!humans.length){await update(ref(db,`rooms/${leavingRoom}`),{status:"ended",dayStage:"پایان",log:"همه بازیکنان انسانی خارج شدند؛ بازی پایان یافت."});await clearRoomAiMemory(leavingRoom,leavingGame);}
   }
  }
 }catch(err){console.warn("Leave room cleanup failed",err);}
 room="";data=null;choice="";aiMemoryClearedGameId="";show("setup");say("setupMsg","از اتاق خارج شدی.");
}

const VEX_THEMES=["red","purple","blue","green","black","gold"];
function applyVexTheme(theme, persist=true){
 const chosen=VEX_THEMES.includes(theme)?theme:"red";
 document.body.dataset.theme=chosen;
 document.querySelectorAll("[data-theme-choice]").forEach(button=>{
  const active=button.dataset.themeChoice===chosen;
  button.classList.toggle("selected",active);
  button.setAttribute("aria-pressed",active?"true":"false");
 });
 if(persist){try{localStorage.setItem("vexColorTheme",chosen);}catch{}}
}
let savedVexTheme="red";
try{savedVexTheme=localStorage.getItem("vexColorTheme")||"red";}catch{}
applyVexTheme(savedVexTheme,false);
$("themePicker")?.addEventListener("click",event=>{
 const button=event.target.closest("[data-theme-choice]");
 if(!button||!$("themePicker").contains(button))return;
 applyVexTheme(button.dataset.themeChoice,true);
});

$("roomSizeChoices")?.addEventListener("click",event=>{
 const b=event.target.closest("button[data-size]");if(!b)return;
 selectedRoomSize=normalizeSize(b.dataset.size);
 const hiddenSelect=$("roomSize");if(hiddenSelect)hiddenSelect.value=String(selectedRoomSize);
 document.querySelectorAll("#roomSizeChoices [data-size]").forEach(x=>{const selected=x.dataset.size===String(selectedRoomSize);x.classList.toggle("selected",selected);x.setAttribute("aria-pressed",selected?"true":"false");});
});
$("createBtn").type="button";$("joinBtn").type="button";$("startBtn").type="button";$("sendBtn").type="button";$("actionBtn").type="button";$("advanceBtn").type="button";
$("autoReadToggle")?.addEventListener("click",()=>{autoReadEnabled=!autoReadEnabled;try{localStorage.setItem("vexAutoReadMessages",autoReadEnabled?"1":"0");}catch{}updateAutoReadButton();if(!autoReadEnabled){autoReadQueue=[];stopActiveTts();say("voiceStatus","پخش خودکار خاموش شد.");}else{say("voiceStatus","پخش خودکار پیام‌های جدید روشن شد.");processAutoReadQueue();}});
updateAutoReadButton();
$("joinBtn").addEventListener("click",join);$("leaveLobbyBtn")?.addEventListener("click",leaveRoom);$("leaveGameBtn")?.addEventListener("click",leaveRoom);$("startBtn").addEventListener("click",start);$("sendBtn").addEventListener("click",chatSend);$("actionBtn").addEventListener("click",act);$("advanceBtn").addEventListener("click",hostAdvance);
$("chatInput").addEventListener("input",updateTyping);$("chatInput").addEventListener("keydown",e=>{if(e.key==="Enter"){e.preventDefault();chatSend();}});setupVoiceTyping();
window.addEventListener("beforeunload",()=>{resetLocalBotState();if(db&&room&&pid){remove(ref(db,`rooms/${room}/presence/${pid}`));remove(ref(db,`rooms/${room}/mafiaPresence/${pid}`));}});