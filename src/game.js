(function(){
'use strict';
/* First 12 Weeks — game loop, simulation and rendering. Content lives in content.js. */
const START_HOUR = 7;
const SAVE_KEY = 'first12weeks.v2'; // v2: added the baby's growth profile (S.g)
const {CARDS, WEEKS, CUES, LESSON, SCENARIOS, TOKENS, QUIZ, COT_ITEMS, CHECKINS} = window.F12_CONTENT;
const G = window.F12_GROWTH;
const AU = window.F12_AUDIO;
// Feedback goes to the project's GitHub issues (public; needs a free account). No personal details are sent.
const FEEDBACK_URL = 'https://github.com/dk-lee-sk/first12weeks/issues/new?title='+encodeURIComponent('Feedback')+
 '&body='+encodeURIComponent('What worked well?\n\nWhat was confusing?\n\nWhat is missing?\n\n(Please don’t include personal or medical details. This page is public.)');
const CARD = Object.fromEntries(CARDS.map(c=>[c.id,c]));

const MAP = {hunger:'feed', sleep:'sleep', diaper:'change', gas:'burp', purple:'soothe', bath:'bath', bored:'play'};
const ACTIONS = [
 ['feed','🍼','Feed'],['burp','💨','Burp'],['change','🧷','Change'],
 ['sleep','🌙','Put down'],['soothe','🤱','Hold & soothe'],['play','🧸','Tummy time'],
 ['bath','🛁','Bath'],['rest','😴','Rest'],['help','🤝','Ask for help'],
];
const FX = {feed:'🍼',burp:'🫧',change:'✨',sleep:'💤',soothe:'💛',play:'🧸',bath:'🫧'};

function cfg(w){
 return {
  feedInterval: w<=2?150 : w<=6?170 : w<=9?190 : 210,
  awakeWindow: 45 + w*4,
  feedDur: w<=2?30 : w<=6?25 : 20,
  purple: (w>=5&&w<=8)?0.012 : (w>=3&&w<=10)?0.004 : 0,
  nap:[30, 55+w*4],
  night:[90+w*10, 150+w*20],
  // Parent energy: strain scales passive drain and the cost of each care action.
  // It rises with the crying peak (weeks 5–8) and eases either side. Rest recovers
  // energy more slowly than a real night's sleep because naps are short and broken.
  strain: (w>=5&&w<=8)?1.5 : (w>=3&&w<=10)?1.25 : 1,
  restRate: 0.15,
 };
}

/* ============ State ============ */
const rand=(a,b)=>a+Math.random()*(b-a);
const clamp=(v,a=0,b=100)=>Math.max(a,Math.min(b,v));
const freshStats=()=>({feeds:0,wet:0,dirty:0,sleep:0,right:0,cues:0,tummy:0,baths:0,helps:0,cry:0,joy:0});
function freshBaby(){return {hunger:45,sleepy:15,diaper:null,dAge:0,gas:0,sinceFeed:150,hyg:45,asleep:false,sleepLeft:0,awake:0,purple:0,sincePlay:30,over:0,busy:null,glow:0,joyCd:0};}
function fresh(){return {v:2,g:G.newBaby(),week:1,min:0,speed:1,paused:false,meters:false,b:freshBaby(),p:{energy:85,resting:false,helpsToday:0},helper:0,ws:freshStats(),total:freshStats(),cards:[],flags:{},started:false,dayOver:false,inSummary:false,finished:false,bestToday:null};}
/* Region wording: {tokens} in content and UK/US spelling of nappies. Never touches game logic. */
function tx(str){
 const us=S.region==='us';
 let o=String(str).replace(/\{(\w+)\}/g,(m,k)=>TOKENS[k]?TOKENS[k][us?1:0]:m);
 if(us) o=o.replace(/\bnappies\b/g,'diapers').replace(/\bNappies\b/g,'Diapers').replace(/\bnappy\b/g,'diaper').replace(/\bNappy\b/g,'Diaper');
 return o;
}
let S = fresh();
function save(){try{localStorage.setItem(SAVE_KEY,JSON.stringify(S));}catch(e){}}
function load(){try{const r=localStorage.getItem(SAVE_KEY); if(!r) return null; const o=JSON.parse(r); return o&&o.v===2&&o.g?o:null;}catch(e){return null;}}

/* ============ Clock ============ */
const clockMin=()=>(START_HOUR*60+S.min)%1440;
const hour=()=>clockMin()/60;
const isNight=()=>{const h=hour(); return h>=21||h<6;};
const fmt=()=>{const m=clockMin(); return String(Math.floor(m/60)).padStart(2,'0')+':'+String(m%60).padStart(2,'0');};
// Weights [day, dusk, night] for the scene pictures by hour; they always add up to 1.
const SKY=[[0,[0,0,1]],[5,[0,0,1]],[6.5,[0,1,0]],[7.75,[1,0,0]],[17,[1,0,0]],[18.5,[0,1,0]],[20.5,[0,0,1]],[24,[0,0,1]]];
function skyMix(h){
 for(let i=1;i<SKY.length;i++){
  const [h1,w1]=SKY[i];
  if(h<=h1){const [h0,w0]=SKY[i-1], t=(h-h0)/(h1-h0); return w0.map((v,k)=>v+(w1[k]-v)*t);}
 }
 return SKY[SKY.length-1][1];
}
function sleepLen(){const c=cfg(S.week); const r=isNight()?c.night:c.nap; return Math.round(rand(r[0],r[1]));}

/* ============ Needs ============ */
function needs(){
 const b=S.b; if(b.asleep) return [];
 const L=[{k:'hunger',v:b.hunger},{k:'sleep',v:b.sleepy}];
 if(b.diaper) L.push({k:'diaper',v:Math.min(95,(b.diaper==='dirty'?42:34)+b.dAge*1.1)});
 if(b.gas>0 && b.sinceFeed>=2) L.push({k:'gas',v:Math.min(90,40+(b.sinceFeed-2)*1.6)});
 if(b.purple>0) L.push({k:'purple',v:92});
 if(b.hyg>70) L.push({k:'bath',v:Math.min(55,36+(b.hyg-70)*0.6)});
 const mx=Math.max(...L.map(x=>x.v));
 if(mx<35 && b.awake>=8 && b.sincePlay>=45) L.push({k:'bored',v:Math.min(58,38+(b.awake-8)*0.3)});
 return L.sort((a,c)=>c.v-a.v);
}
function top(){const L=needs(); return L.length&&L[0].v>=35?L[0]:null;}
const level=v=>v<35?'calm':v<60?'early':v<85?'mid':'late';

/* ============ Simulation ============ */
function wake(){
 const b=S.b; b.asleep=false; b.awake=0; b.sleepLeft=0;
 if(S.p.resting){S.p.resting=false;}
 if(!S.helper) toast('Baby is waking up.','info');
}
function putToSleep(){const b=S.b; b.asleep=true; b.sleepLeft=sleepLen(); if(b.diaper==='dirty') b.sleepLeft=Math.round(b.sleepLeft*0.5); b.awake=0; b.over=0; b.purple=0;}

function stepMinute(){
 const b=S.b,p=S.p,c=cfg(S.week),night=isNight();
 S.min++;
 if(b.busy==='feed'){b.hunger=0;b.sinceFeed=0;} else b.sinceFeed++;
 b.sincePlay++;
 if(b.glow>0) b.glow--; if(b.joyCd>0) b.joyCd--; // happy-moment glow, never random
 if(b.asleep){
  b.hunger=clamp(b.hunger+100/c.feedInterval*(night&&S.week>=9?0.6:0.85));
  b.sleepy=clamp(b.sleepy-1.5);
  b.sleepLeft--; S.ws.sleep++;
  if(b.sleepLeft<=0||b.hunger>=80) wake();
 }else{
  if(b.busy!=='feed') b.hunger=clamp(b.hunger+100/c.feedInterval);
  b.sleepy=clamp(b.sleepy+100/c.awakeWindow*(night?1.25:1)*(b.busy==='feed'?0.4:1));
  b.awake++;
  if(b.sleepy>=100){
   b.over++;
   if(b.over>=35&&!b.busy){putToSleep(); toast('Exhausted, baby dozed off in your arms. You laid them in the crib, on their back.','info'); learn('overtired');}
  }else b.over=0;
 }
 if(b.gas>0&&b.sinceFeed>60) b.gas=0;
 if(b.diaper&&!b.asleep) b.dAge++;
 else{
  const pWet=b.sinceFeed<60?1/40:1/160;
  const pDirty=(S.week<=4?1/200:1/380)*(b.sinceFeed<40?2:1);
  const r=Math.random();
  if(r<pDirty){b.diaper='dirty';b.dAge=0;}
  else if(r<pDirty+pWet){b.diaper='wet';b.dAge=0;}
 }
 b.hyg=clamp(b.hyg+100/1500);
 const h=hour();
 if(b.purple>0) b.purple--;
 else if(!b.asleep&&c.purple&&h>=17&&h<23&&Math.random()<c.purple){b.purple=Math.round(rand(25,55));}
 const t=top(); if(t&&t.v>=85) S.ws.cry++;
 // helper shift
 if(S.helper>0){
  S.helper--;
  if(!b.asleep){
   if(b.hunger>=50){b.hunger=0;b.sinceFeed=0;S.ws.feeds++;}
   if(b.diaper){b.diaper==='wet'?S.ws.wet++:S.ws.dirty++; b.diaper=null;b.dAge=0;}
   b.gas=0;
   if(b.purple>0) b.purple=Math.max(0,b.purple-1);
   if(b.sleepy>=45&&b.hunger<60) putToSleep();
  }
  if(S.helper===0) toast('Your helper hands baby back. You got real rest.','ok');
 }
 if(S.helper>0) p.energy=clamp(p.energy+0.3);
 else if(p.resting&&b.asleep) p.energy=clamp(p.energy+c.restRate);
 else p.energy=clamp(p.energy-(night?0.12:0.05)*c.strain);
 if(p.energy<20&&!S.flags.lowE){S.flags.lowE=true; toast('Running on empty. Rest when baby sleeps, or ask for help. That’s part of the job.','learn'); learn('help');}
 if(S.min>=1440) S.dayOver=true;
}
function advance(n,k){S.b.busy=k; for(let i=0;i<n&&!S.dayOver;i++) stepMinute(); S.b.busy=null; if(S.dayOver) endDay();}

/* ============ Actions ============ */
const EFF={
 feed(t){const b=S.b;
  if(b.hunger<30) return {msg:'Not hungry yet. Turns away.',dur:3};
  const late=b.hunger>=85; let msg;
  if(late){msg='Fed, but it took a while to calm down. Early cues make feeding easier.'; learn('cues');}
  else if(t&&t.k==='hunger'&&level(t.v)==='early'){msg='Fed on an early cue. Calm and easy.'; learn('cues');}
  else msg=isNight()?'A quiet night feed. Night feeds are normal.':'A good feed. Content and milk-drunk.';
  if(b.sinceFeed<80){msg+=' Close together? That’s cluster feeding, and it’s normal.'; learn('cluster');}
  S.ws.feeds++; b.gas=rand(45,80);
  return {msg,dur:cfg(S.week).feedDur};
 },
 burp(){const b=S.b;
  if(b.gas<=0) return {msg:'No burp needed right now.',dur:2};
  b.gas=0; learn('burp');
  return {msg:'Upright on your shoulder, gentle pats… a satisfying burp.',dur:5};
 },
 change(){const b=S.b;
  if(!b.diaper) return {msg:'Still clean and dry. Checking is never wrong.',dur:2};
  let msg;
  if(b.diaper==='wet'){S.ws.wet++; msg='Wet nappy changed. Wet nappies show feeding is going well.'; learn('nappies');}
  else{S.ws.dirty++; msg=S.week===1?'Poo is turning from dark and sticky to mustard yellow. On track.':'Yellow, seedy poo. Normal.'; learn('poo');}
  b.diaper=null; b.dAge=0;
  return {msg,dur:5};
 },
 sleep(){const b=S.b,L=needs();
  if(b.hunger>=60) return {msg:'Fusses when laid down. Too hungry to settle.',dur:5};
  if(b.diaper==='dirty'&&b.dAge>=5) return {msg:'Protests in the crib. A dirty nappy needs changing first.',dur:5};
  if(b.sleepy<40) return {msg:'Wide awake. Not tired yet.',dur:4};
  const windy=b.gas>0&&b.sinceFeed>=2;
  const over=b.sleepy>=85; putToSleep(); learn('safesleep'); if(over) learn('overtired');
  if(windy){b.sleepLeft=Math.round(b.sleepLeft*0.4); learn('burp');}
  learn('swaddle'); const wrap='In a baby sleeping bag, on their back, in an empty crib.';
  return {msg:(over?'Overtired, so it took a while. ':'Drifting off. ')+wrap+(windy?' Trapped wind may wake them early. Burp after feeds.':''),dur:over?20:8};
 },
 soothe(t){const b=S.b;
  if(b.purple>0){b.purple=Math.max(0,b.purple-15); learn('purple'); if(S.p.energy<40) learn('nevershake');
   return {msg:b.purple?'A little calmer. Some crying has no fix. Staying calm with them is the job.':'The storm passes. You stayed with them through it.',dur:10};}
  if(b.gas>0) b.gas=Math.max(1,b.gas-20);
  learn('soothe');
  if(!t) return {msg:'A lovely cuddle. You can’t spoil a newborn with holding.',dur:10,counts:false};
  return {msg:'Calmer for a moment, but the need is still there.',dur:10};
 },
 play(t){const b=S.b;
  if(t&&t.k!=='bored'&&t.v>=50) return {msg:'Too unsettled for tummy time.',dur:2};
  if(b.sleepy>=55) return {msg:'Turns away, getting tired. Looking away means “break, please.”',dur:3};
  b.sincePlay=0; b.sleepy=clamp(b.sleepy+8); S.ws.tummy++; learn('tummy');
  let msg='Tummy time, then faces and chat. Short sessions add up.';
  if(S.week>=6&&!S.flags.smile){S.flags.smile=true; learn('smile'); msg='Tummy time, then face to face… and a real social smile! 💛';}
  else if(S.week>=10){learn('talk'); msg='Tummy time, then cooing back and forth. Yours is their favourite voice.';}
  return {msg,dur:10,counts:!!t};
 },
 bath(){const b=S.b;
  if(b.hyg<35) return {msg:'Already clean. 2–3 baths a week is plenty.',dur:2,counts:false};
  b.hyg=0; S.ws.baths++; b.sleepy=clamp(b.sleepy+6);
  if(S.week<=2){learn('stump'); return {msg:'A gentle sponge bath. Keep the stump dry.',dur:15};}
  learn('bath'); return {msg:'Warm bath (about 37°C). One hand on baby the whole time.',dur:15};
 },
};

/* ============ Happy moments: the lovely parts count too ============ */
// A smile after good care or play. Not random and it never changes a need, so the balance stays as it was.
// level 1 = a smile after care, 2 = playing together. Returns the line to show, or '' during the short cool-down.
const JOY={
 feed:()=>S.week<6?'A sleepy milk-smile. Early smiles are mostly reflex; the real social smile comes around week 6.':'A milk-drunk smile up at you.',
 change:()=>'Fresh nappy, happy wriggles.',
 burp:()=>'A big burp, then a little grin.',
 soothe:()=>'Calm and cosy in your arms.',
 bath:()=>'Warm water, wide eyes and a happy face.',
 cuddle:()=>'A lovely cuddle, and a sleepy smile just for you.',
 play:()=>S.week>=10?'Cooing back and forth, with a big smile.':S.week>=6?'Giggles and a real smile, face to face.':'Wide eyes on your face. They know you.',
};
function joy(kind,level){
 const b=S.b; if(b.asleep||b.joyCd>0) return '';
 const txt=JOY[kind](); b.joyLv=level; b.glow=level>1?14:9; b.joyCd=6;
 S.ws.joy=(S.ws.joy||0)+1;
 if(!S.bestToday||level>=S.bestToday.lv) S.bestToday={lv:level,txt};
 return txt;
}
function act(k){
 if(!S.started||S.paused||modalOpen||S.dayOver) return;
 if(S.helper>0){toast('Your helper is on shift. Enjoy the break.','info'); return;}
 if(k==='rest') return doRest();
 if(k==='help') return doHelp();
 const b=S.b;
 if(b.asleep){toast('Baby is asleep. Let them sleep, and rest if you can.','info'); return;}
 const t=top(), L=needs();
 const r=EFF[k](t);
 let judge='';
 if(t&&r.counts!==false){
  S.ws.cues++;
  const matched=MAP[t.k]===k||L.some(n=>MAP[n.k]===k&&n.v>=55);
  if(matched){S.ws.right++; judge='right';} else judge='wrong';
 }
 let happy='';
 if(judge==='right'&&k!=='sleep') happy=joy(k,1);
 else if(k==='soothe'&&!t&&r.counts===false) happy=joy('cuddle',1);
 else if(k==='play'&&S.b.sincePlay===0) happy=joy('play',2);
 const msg=r.msg+(judge==='wrong'?'<br>'+LESSON[t.k]:'')+(happy?'<br>💛 '+happy:'');
 toast(msg,judge==='right'?'ok':judge==='wrong'?'learn':'info',true);
 popFx(FX[k]); if(happy) popFx('💛',-24,false); AU.action(k);
 S.p.energy=clamp(S.p.energy-(isNight()?2:0.5)*cfg(S.week).strain);
 if(r.dur) advance(r.dur,k);
 if(happy&&!S.b.asleep){S.b.glow=S.b.joyLv>1?14:9; S.b.joyCd=6;} // the smile starts when the care is done
 render(); save();
}
function doRest(){
 if(!S.b.asleep){toast('Baby’s awake. To rest, try “Ask for help”.','info',true); return;}
 S.p.resting=!S.p.resting; if(S.p.resting) AU.action('rest');
 toast(S.p.resting?'Resting. Time passes faster.':'Back up and about.','info',true);
 render(); save();
}
function doHelp(){
 if(S.p.helpsToday>=2){toast('Your helper has gone home. Tomorrow’s another day.','info',true); return;}
 S.p.helpsToday++; S.ws.helps++; S.helper=120; S.p.resting=false; learn('help'); AU.action('help');
 toast('A helper takes a 2-hour shift. Rest up.','ok',true);
 render(); save();
}

/* ============ Learning cards ============ */
function learn(id){
 if(!CARD[id]||S.cards.includes(id)) return;
 S.cards.push(id); AU.card();
 toast('📖 New learning card: <b>'+CARD[id].t+'</b>','card');
}

/* ============ Health panel (growth from src/growth.js + today's tallies) ============ */
const wide=window.matchMedia('(min-width:900px)');
const barPos=z=>Math.max(2,Math.min(98,(z+2.4)/4.8*100));
let healthMore=false; // "More info" open?
function gmRow(label,o,text,showBar,tag){
 const lo=barPos(G.Z[0]), hi=barPos(G.Z[4]);
 const bar=showBar?'<div class="gbar" role="img" aria-label="'+label+', around the '+G.ordinal(o.pct)+' percentile"><i class="band" style="left:'+lo.toFixed(1)+'%;width:'+(hi-lo).toFixed(1)+'%"></i><i class="tick"></i><i class="dot" style="left:'+barPos(o.z).toFixed(1)+'%"></i></div>':'<div class="gbar off"></div>';
 return '<div class="gm"><span class="gm-k">'+label+'</span>'+bar+'<b class="gm-v">'+text+(tag?' <small>'+tag+'</small>':'')+'</b></div>';
}
function healthHTML(){
 const m=G.measure(S.g,S.week), birth=G.measure(S.g,0), prev=G.measure(S.g,S.week-1), ws=S.ws;
 const w=m.weight, l=m.length, h=m.head;
 const chip=(k,v)=>'<div class="chip"><small>'+k+'</small><b>'+v+'</b></div>';
 const dipPct=w.dip?Math.round((1-w.v/birth.weight.v)*100):0;
 let out='<h3>Growth <small>WHO</small></h3>'+
  gmRow('Weight',w,w.v.toFixed(2)+' kg',!w.dip,w.dip?'−'+dipPct+'%':'')+
  gmRow('Length',l,l.v.toFixed(1)+' cm',true)+
  gmRow('Head',h,h.v.toFixed(1)+' cm',true)+
  '<p class="gkey"><span><i class="kd"></i>your baby</span><span><i class="kb"></i>typical range</span><span><i class="kt"></i>middle</span></p>'+
  '<p class="gnote">Size is just one measurement to compare. It isn’t a score of your baby’s health.</p>'+
  '<h3>Today</h3><div class="chips">'+chip('Feeds',ws.feeds)+chip('Nappies',ws.wet+' / '+ws.dirty)+chip('Sleep',(ws.sleep/60).toFixed(1)+' h')+'</div>'+
  '<button class="more-btn" data-more aria-expanded="'+healthMore+'">'+(healthMore?'Less info ▴':'More info ▾')+'</button>';
 if(healthMore){
  const line=(k,parts)=>'<p><b>'+k+'</b> '+parts.filter(Boolean).join(' · ')+'</p>';
  const rng=(o,u,d)=>'typical '+o.lo.toFixed(d)+'–'+o.hi.toFixed(d)+' '+u;
  const pc=o=>'around the '+G.ordinal(o.pct)+' percentile';
  const lb=G.lbOz(w.v);
  out+='<div class="more">'+
   '<p><b>Reading the bars</b> The orange dot is your baby’s measurement. The green band is where about 94 in 100 babies of this age fall (3rd to 97th percentile). The green line is the middle: half are smaller, half larger.</p>'+
   '<p>Anywhere in the band is typical. Near an edge is still common and often fine, and a dot outside it isn’t a diagnosis. Your doctor or nurse looks at the trend over time, plus feeding, nappies, alertness and how your baby seems to you.</p>'+
   '<p>Weight, length and head size aren’t a measure of overall health. They’re numbers to compare against other babies of the same age.</p>'+
   line('Weight',[lb.lb+' lb '+lb.oz+' oz', w.dip?'down '+dipPct+'% from birth':rng(w,'kg',1), w.dip?'':pc(w), w.dip?'':'up '+(Math.round((w.v-prev.weight.v)*100)*10)+' g since last week'])+
   (w.dip?'<p>Most babies lose a little weight at first and regain it by about 2–3 weeks. Percentiles start at week 2.</p>':'')+
   line('Length',[G.inches(l.v)+' in', rng(l,'cm',1), pc(l), '+'+(l.v-birth.length.v).toFixed(1)+' cm since birth'])+
   line('Head',[G.inches(h.v)+' in', rng(h,'cm',1), pc(h), '+'+(h.v-birth.head.v).toFixed(1)+' cm since birth'])+
   '<p>Healthy babies follow their own curve. The trend matters more than one reading.</p>'+
   '<p>A typical day: 8–12 feeds, 6+ wet nappies (after day 5), 14–17 h sleep.</p>'+
   '<p>So far today: tummy time '+ws.tummy+', baths '+ws.baths+'.</p>'+
   '<p class="muted">WHO Child Growth Standards, boys’ and girls’ averaged. Not medical advice.</p></div>';
 }
 return out;
}
const hpWrap=()=>'<div class="hp">'+healthHTML()+'</div>';
let lastHealth='';
function updateHealth(){
 const m=G.measure(S.g,S.week);
 $('hsText').textContent=m.weight.v.toFixed(2)+' kg · '+m.length.v.toFixed(1)+' cm';
 if(!wide.matches) return;
 const html='<div class="kicker">Week '+S.week+' of 12</div><h2>Baby’s health</h2>'+hpWrap();
 if(html!==lastHealth){$('healthSide').innerHTML=html; lastHealth=html;}
}
function openHealth(){
 learn('growth');
 modal('<div class="kicker">Week '+S.week+' of 12</div><h2>Baby’s health</h2>'+hpWrap(),[{label:'Close',primary:true}]);
}

/* ============ Toasts ============ */
let tq=[],tShowing=null,tTimer=null;
function toast(html,kind,front){
 html=tx(html);
 const item={html,kind:kind||'info'};
 if(front){tq=tq.filter(x=>x.kind==='card'); tq.unshift(item); showNext(true);}
 else{tq.push(item); if(tq.length>4) tq.shift(); if(!tShowing) showNext();}
}
function showNext(force){
 if(tShowing&&!force) return;
 clearTimeout(tTimer);
 const el=document.getElementById('toasts');
 const it=tq.shift();
 if(!it){tShowing=null; return;}
 tShowing=it;
 el.innerHTML='<div class="toast '+it.kind+'">'+it.html+'</div>';
 if(it.kind==='card') el.firstChild.onclick=openJournal;
 tTimer=setTimeout(()=>{tShowing=null; showNext();}, it.kind==='card'?2600:(it.kind==='learn'?6500:4500));
}

/* ============ Rendering ============ */
const $=id=>document.getElementById(id);
/* ============ The baby: illustrated expressions, with a skin tone and amount of hair the player picks ============ */
// Each look is one picture in assets/baby/ (see the README there): 8 expressions in 4 columns x 2 rows.
const LOOKS={
 skin:[['light','Light','#f4cdb6'],['tan','Golden','#e2a574'],['brown','Brown','#a8683f'],['deep','Deep','#6b3d26']],
 hair:[['none','Hardly any'],['some','A little'],['full','Lots']],
};
const BABY={w:239,h:360,cols:4,dw:73,dh:110}; // one sprite cell in pixels, and the size it is drawn in the scene
const EXPR={calm:0,smile:1,curious:2,hungry:3,yawn:4,fussy:5,cry:6,sleep:7};
const LOOK_KEY='first12weeks.look';
const SKIN_HEX={light:'#f6d3bd',tan:'#e3a877',brown:'#b0714a',deep:'#7a4630'};
const HAIR_HEX={light:'#b88a5e',tan:'#4a3426',brown:'#241a17',deep:'#241a17'};
function loadLook(){
 try{const o=JSON.parse(localStorage.getItem(LOOK_KEY)||'null');
  if(o&&LOOKS.skin.some(s=>s[0]===o.skin)&&LOOKS.hair.some(h=>h[0]===o.hair)) return {skin:o.skin,hair:o.hair};}catch(e){}
 return {skin:'light',hair:'some'};
}
let look=loadLook();
const lookKey=()=>look.skin+'-'+look.hair;
const sheet={}; // look key -> 'loading' | 'ready' | 'failed'
function ensureSheet(key){
 if(sheet[key]) return;
 sheet[key]='loading';
 const im=new Image();
 im.onload=()=>{sheet[key]='ready'; if(key===lookKey()) render();};
 im.onerror=()=>{sheet[key]='failed';};
 im.src='assets/baby/'+key+'.webp';
}
function setLook(l){
 look={skin:l.skin||look.skin,hair:l.hair||look.hair};
 try{localStorage.setItem(LOOK_KEY,JSON.stringify(look));}catch(e){}
 const host=$('baby'); if(host){host.dataset.mode=''; host.dataset.ex='';}
 render();
}
// Where the baby is: lying on the rug when awake, in the crib when asleep. The sprite's origin is the bottom centre
// of the picture (the feet). When the place changes, the baby glides over in a gentle arc and turns to lie down.
const POS={rug:{x:174,y:224,r:0,s:.8},crib:{x:331,y:153,r:-90,s:.55}};
let lastPos=null, posAnim=null;
function moveBaby(asleep){
 const to=asleep?POS.crib:POS.rug, el=$('babyPos');
 const attr=p=>'translate('+p.x+' '+p.y+') rotate('+p.r+') scale('+p.s+')';
 const css=p=>'translate('+p.x+'px,'+p.y+'px) rotate('+p.r+'deg) scale('+p.s+')';
 el.setAttribute('transform',attr(to));
 if(lastPos&&lastPos!==to&&el.animate&&!(window.matchMedia&&matchMedia('(prefers-reduced-motion: reduce)').matches)){
  if(posAnim) posAnim.cancel();
  const mid={x:(lastPos.x+to.x)/2,y:Math.min(lastPos.y,to.y)-28,r:(lastPos.r+to.r)/2,s:(lastPos.s+to.s)/2};
  posAnim=el.animate([{transform:css(lastPos)},{transform:css(mid),offset:.5},{transform:css(to)}],{duration:1600,easing:'ease-in-out'});
 }
 lastPos=to;
}
// the picture of one expression, cut from the look's sheet
function babySprite(n,key){
 const c=BABY.cols, vx=(n%c)*BABY.w, vy=Math.floor(n/c)*BABY.h;
 return '<svg id="bSpr" x="'+(-BABY.dw/2)+'" y="'+(-BABY.dh)+'" width="'+BABY.dw+'" height="'+BABY.dh+'" viewBox="'+vx+' '+vy+' '+BABY.w+' '+BABY.h+'">'+
  '<image href="assets/baby/'+key+'.webp" width="'+(BABY.w*BABY.cols)+'" height="'+(BABY.h*2)+'"/></svg>';
}
// A plain drawn baby, in the chosen colours, shown only while the pictures load or if they can't.
function babyVector(ex){
 const m={sleep:'sleep',smile:'smile',curious:'alert',hungry:'early',yawn:'early',fussy:'mid',cry:'late',calm:'calm'}[ex]||'calm';
 const ink='#3a2e2a', st='stroke="'+ink+'" stroke-width="1.8" fill="none" stroke-linecap="round"';
 const skin=SKIN_HEX[look.skin], hair=HAIR_HEX[look.skin];
 const E={
  open:'<circle cx="-8" cy="-16" r="2.8" fill="'+ink+'"/><circle cx="8" cy="-16" r="2.8" fill="'+ink+'"/><circle cx="-7" cy="-17" r=".9" fill="#fff"/><circle cx="9" cy="-17" r=".9" fill="#fff"/>',
  closed:'<path d="M-12 -16 q4 3.5 8 0 M4 -16 q4 3.5 8 0" '+st+'/>',
  happy:'<path d="M-12 -15 q4 -4.5 8 0 M4 -15 q4 -4.5 8 0" '+st+'/>',
  squeeze:'<path d="M-13 -19 l7 2.6 l-7 2.6 M13 -19 l-7 2.6 l7 2.6" '+st+'/>',
  brows:'<path d="M-12 -23 l7 1.8 M12 -23 l-7 1.8" '+st+'/>',
 };
 const M={
  calm:'<path d="M-4 -5 q4 2.6 8 0" '+st+'/>',
  smile:'<path d="M-7 -6 q7 8 14 0 z" fill="#b9615c" stroke="'+ink+'" stroke-width="1.4"/>',
  o:'<ellipse cx="0" cy="-5" rx="3" ry="2.6" fill="#9b4a48"/>',
  fuss:'<path d="M-5 -3 q5 -3.8 10 0" '+st+'/>',
  cry:'<ellipse cx="0" cy="-4" rx="6.5" ry="5.2" fill="#9b4a48"/><ellipse cx="0" cy="-2" rx="3.5" ry="2" fill="#d98a86"/>',
 };
 let eyes=E.open, mouth=M.calm, extra='', blush=.45;
 if(m==='sleep'){eyes=E.closed;}
 else if(m==='smile'){eyes=E.happy; mouth=M.smile;}
 else if(m==='alert'||m==='early'){mouth=M.o;}
 else if(m==='mid'){eyes=E.open+E.brows; mouth=M.fuss; blush=.7;}
 else if(m==='late'){eyes=E.squeeze; mouth=M.cry; blush=.95; extra='<path d="M-15 -12 q-2 5 0 7 q2 -2 0 -7z M15 -12 q-2 5 0 7 q2 -2 0 -7z" fill="#8cc3ea"/>';}
 const hairSvg=look.hair==='full'?'<path d="M-22 -14 Q-25 -40 0 -40 Q25 -40 22 -14 Q13 -29 0 -27 Q-13 -29 -22 -14Z" fill="'+hair+'"/>'
  :look.hair==='some'?'<path d="M-9 -34 q4 -9 10 -3 q5 -6 9 1" stroke="'+hair+'" stroke-width="2.6" fill="none" stroke-linecap="round"/>':'';
 return '<g transform="translate(0 -50) scale(1.2)">'+
  '<path d="M-26 6 Q-31 42 0 46 Q31 42 26 6 Q14 -1 0 -1 Q-14 -1 -26 6Z" fill="#b7ccb0"/>'+
  '<path d="M-20 14 Q0 26 20 14" stroke="#9db797" stroke-width="2" fill="none"/>'+
  '<circle cx="-21" cy="-14" r="5" fill="'+skin+'"/><circle cx="21" cy="-14" r="5" fill="'+skin+'"/>'+
  '<circle cx="0" cy="-14" r="21" fill="'+skin+'"/>'+hairSvg+
  '<circle cx="-13" cy="-8" r="4.2" fill="#f19c92" opacity="'+blush+'"/><circle cx="13" cy="-8" r="4.2" fill="#f19c92" opacity="'+blush+'"/>'+
  eyes+mouth+extra+'</g>';
}
// Which expression fits: the early signs look like the need (hunger, tiredness); bigger ones are fussy, then crying.
function exprFor(mood,t){
 if(mood==='sleep') return 'sleep';
 if(mood==='smile') return 'smile';
 if(mood==='calm') return 'calm';
 if(mood==='alert') return 'curious';
 if(mood==='mid') return 'fussy';
 if(mood==='late') return 'cry';
 const k=t&&t.k; return k==='hunger'?'hungry':k==='sleep'?'yawn':'curious';
}
function paintBaby(ex){
 const key=lookKey(); ensureSheet(key);
 const ready=sheet[key]==='ready', mode=(ready?'s:':'v:')+key, host=$('baby');
 if(host.dataset.mode!==mode){
  host.dataset.mode=mode; host.dataset.ex='';
  host.innerHTML=ready?babySprite(EXPR[ex],key):'<g id="bVec"></g>';
 }
 if(host.dataset.ex===ex) return;
 host.dataset.ex=ex;
 if(ready){const c=BABY.cols, n=EXPR[ex]; $('bSpr').setAttribute('viewBox',((n%c)*BABY.w)+' '+(Math.floor(n/c)*BABY.h)+' '+BABY.w+' '+BABY.h);}
 else $('bVec').innerHTML=babyVector(ex);
}
// "Your baby" chooser, shown on the start screen and in Options.
function lookPicker(){
 const sw=LOOKS.skin.map(s=>'<button type="button" class="sw" data-skin="'+s[0]+'" aria-label="'+s[1]+' skin tone" style="background:'+s[2]+'"></button>').join('');
 const hp=LOOKS.hair.map(h=>'<button type="button" class="hp" data-hair="'+h[0]+'">'+h[1]+'</button>').join('');
 return '<h3>Your baby</h3><div class="look"><svg id="lookPrev" viewBox="-40 -114 80 118" aria-hidden="true"></svg>'+
  '<div class="look-opts"><div class="look-l">Skin tone</div><div class="sws" role="group" aria-label="Skin tone">'+sw+'</div>'+
  '<div class="look-l">Hair</div><div class="hps" role="group" aria-label="Amount of hair">'+hp+'</div></div></div>';
}
function wireLook(){
 const paint=()=>{
  document.querySelectorAll('#sheet .sw').forEach(el=>{const on=el.dataset.skin===look.skin; el.classList.toggle('on',on); el.setAttribute('aria-pressed',on?'true':'false');});
  document.querySelectorAll('#sheet .hp').forEach(el=>{const on=el.dataset.hair===look.hair; el.classList.toggle('on',on); el.setAttribute('aria-pressed',on?'true':'false');});
  const p=$('lookPrev'); if(p) p.innerHTML=babySprite(EXPR.smile,lookKey());
 };
 document.querySelectorAll('#sheet .sw,#sheet .hp').forEach(el=>el.onclick=()=>{setLook({skin:el.dataset.skin,hair:el.dataset.hair}); paint();});
 paint();
}
function render(){
 const b=S.b,p=S.p,t=top();
 $('wkLabel').textContent='Week '+S.week+' of 12';
 $('wkTitle').textContent=WEEKS[S.week].t;
 $('clock').textContent=fmt();
 const night=isNight(); $('dayIcon').textContent=night?'🌙':'☀️';
 $('dayFill').style.width=Math.min(100,S.min/1440*100)+'%';
 $('bPause').textContent=S.paused?'▶':'❚❚';
 $('bSpeed').textContent=S.speed+'×';
 $('bSound').textContent=AU.on?'🔊':'🔇'; $('bSound').setAttribute('aria-pressed',AU.on?'true':'false');
 AU.ambient(S.started&&!S.paused&&b.asleep);
 // scene: cross-fade the day, dusk and night pictures
 const mix=skyMix(hour());
 const aDay=mix[0], aDusk=mix[0]<1?mix[1]/(1-mix[0]):0;
 for(const sfx of ['','S']){
  $('imgDay'+sfx).setAttribute('opacity',aDay.toFixed(3));
  $('imgDusk'+sfx).setAttribute('opacity',aDusk.toFixed(3));
 }
 $('night').setAttribute('opacity',(0.2*mix[2]).toFixed(3)); // tones the baby down in the dark
 let mood;
 if(b.asleep) mood='sleep';
 else if(b.glow>0&&(!t||t.v<60)) mood='smile'; // a happy moment outshines a mild early cue
 else if(!t) mood=(S.flags.smile&&b.sincePlay<30)?'smile':'calm';
 else if(t.k==='bored') mood=S.flags.smile?'smile':'alert';
 else mood=level(t.v);
 moveBaby(b.asleep);
 $('bShadow').style.display=b.asleep?'none':'';
 paintBaby(exprFor(mood,t));
 $('zzzG').style.display=b.asleep?'':'none';
 $('baby').setAttribute('class',mood==='late'?'w3':mood==='mid'?'w2':mood==='early'?'w1':'breath');
 // cue panel
 const lvl=$('cueLvl');
 if(S.helper>0){$('cueText').textContent='Your helper has baby. Just rest.'; lvl.className='lvl sleep'; lvl.textContent='Resting';}
 else if(b.asleep){
  $('cueText').textContent=p.resting?'Asleep on their back. You’re resting too.':'Asleep on their back in an empty crib. Time to rest.';
  lvl.className='lvl sleep'; lvl.textContent='Asleep';
 }else if(!t){
  $('cueText').textContent=S.week>=6?'Content and calm. Watching you, making little sounds.':'Content and calm, looking around.';
  lvl.className='lvl calm'; lvl.textContent='Calm';
 }else{
  const L=level(t.v), c=CUES[t.k];
  let txt=c[L]||c.late||c.mid||c.early;
  const sec=needs().find(n=>n.k!==t.k&&n.v>=50);
  if(sec){const sc=CUES[sec.k], sl=level(sec.v); const st=sc[sl]||sc.mid||sc.early; if(st) txt+=' Also: '+st.charAt(0).toLowerCase()+st.slice(1);}
  $('cueText').textContent=tx(txt);
  const names={early:'Early cue',mid:'Getting louder',late:'Crying'};
  lvl.className='lvl '+L; lvl.textContent=t.k==='bored'?'Alert':names[L];
 }
 $('helperBanner').hidden=!(S.helper>0);
 // energy
 const e=Math.round(p.energy);
 $('eFill').style.width=e+'%';
 $('eFill').style.background=e<25?'#c9574a':e<50?'#d9a441':'#6f9473';
 $('eNum').textContent=e;
 // meters
 const m=$('meters'); m.hidden=!S.meters;
 if(S.meters){
  const rows=[['Hunger',b.hunger],['Tired',b.asleep?0:b.sleepy],['Nappy',b.diaper?(b.diaper==='dirty'?80:50):0],['Wind',b.gas>0?60:0]];
  m.innerHTML=rows.map(r=>'<div class="m"><span>'+r[0]+'</span><div class="bar"><i style="width:'+Math.round(r[1])+'%;background:#c96f4a"></i></div></div>').join('');
 }
 // actions
 const hintK=(S.meters&&t&&!b.asleep)?MAP[t.k]:null;
 document.querySelectorAll('.act').forEach(el=>{
  const k=el.dataset.k;
  el.classList.toggle('hint',k===hintK);
  el.classList.toggle('soft',(b.asleep||S.helper>0)&&k!=='rest'&&k!=='help');
  if(k==='rest'){el.classList.toggle('on',p.resting); el.querySelector('.lb').textContent=p.resting?'Stop resting':'Rest';}
 });
 updateHealth();
}
function popFx(emoji,dx,reset){
 if(!emoji) return;
 const b=S.b, x=b.asleep?301:174, y=b.asleep?118:128;
 const g=$('fx'), t='<text class="popfx" x="'+(x+18+(dx||0))+'" y="'+y+'" font-size="18">'+emoji+'</text>';
 if(reset===false) g.insertAdjacentHTML('beforeend',t); else g.innerHTML=t;
}

/* ============ Modals ============ */
let modalOpen=false;
function modal(html,buttons){
 modalOpen=true;
 html=tx(html); buttons=buttons.map(b=>Object.assign({},b,{label:tx(b.label)}));
 const sh=$('sheet');
 sh.innerHTML=html+'<div class="btns">'+buttons.map((b,i)=>'<button class="btn'+(b.primary?' primary':'')+'" data-i="'+i+'">'+b.label+'</button>').join('')+'</div>';
 sh.querySelectorAll('.btns .btn').forEach(el=>el.onclick=()=>{const b=buttons[+el.dataset.i]; if(!b.keep) closeModal(); b.fn&&b.fn();});
 $('overlay').hidden=false; sh.scrollTop=0;
}
function closeModal(){modalOpen=false; $('overlay').hidden=true;}

function startScreen(){
 const saved=load();
 const html='<div class="kicker">A gentle newborn care sim</div><h2>First 12 Weeks</h2>'+
  '<p>One nursery. One newborn. Twelve weeks, one day per week.</p>'+
  '<ul>'+
  '<li><b>Read the cue.</b> Babies show needs before they cry.</li>'+
  '<li><b>No losing.</b> A wrong guess teaches the cue.</li>'+
  '<li><b>Soak up the good bits.</b> Smiles, cuddles and giggles count too.</li>'+
  '<li><b>Look after yourself too.</b></li></ul>'+
  lookPicker()+
  '<label class="toggle"><span>Easy mode: meters & hints</span><input type="checkbox" id="optMeters"'+(S.meters?' checked':'')+'></label>'+
  '<label class="toggle"><span>Wording and helplines</span><select id="optRegion"><option value="uk"'+(S.region!=='us'?' selected':'')+'>UK (NHS)</option><option value="us"'+(S.region==='us'?' selected':'')+'>US</option></select></label>'+
  '<label class="toggle"><span>Sound</span><input type="checkbox" id="optSound"'+(AU.on?' checked':'')+'></label>'+
  '<p class="muted" style="font-size:12.5px">A day takes about 5 minutes. A prototype based on public NHS and AAP guidance. Educational only, not medical advice. Content is pending clinical review.</p>';
 const btns=[];
 if(saved&&saved.started&&!saved.finished) btns.push({label:'Continue — Week '+saved.week,primary:true,fn:()=>{const mm=readMeters(), rr=readRegion(); readSound(); S=saved; S.meters=mm; S.region=rr; S.paused=false; S.dayOver=false; S.inSummary=false; if(S.min>=1440){S.dayOver=true; endDay();} render();}});
 btns.push({label:saved&&saved.started&&!saved.finished?'Start over':'Start week 1',primary:!(saved&&saved.started&&!saved.finished),fn:()=>{const mm=readMeters(), rr=readRegion(); readSound(); S=fresh(); S.meters=mm; S.region=rr; S.started=true; weekIntro();}});
 modal(html,btns); wireLook();
}
function readRegion(){const el=document.getElementById('optRegion'); return el?el.value:(S.region||'uk');}
function readMeters(){const el=document.getElementById('optMeters'); return el?el.checked:S.meters;}
function readSound(){const el=document.getElementById('optSound'); if(el) AU.set({on:el.checked});}
function openFeedback(){window.open(FEEDBACK_URL,'_blank','noopener');}

/* ============ "Know when to call": one practice scene in some weeks, no scoring ============ */
const CHOICES=[['watch','Watch at home'],['today','Call a doctor or midwife today'],['now','Get urgent help now']];
const RANK={watch:0,today:1,now:2};
const sceneFor=w=>SCENARIOS.find(s=>s.week===w);
// Called from the real-time tick (never from stepMinute, so the seeded balance test is unaffected).
function maybeScenario(){
 const sc=sceneFor(S.week);
 if(!sc||S.flags['sc'+S.week]||S.min<300||isNight()) return false;
 S.flags['sc'+S.week]=true; save();
 openScenario(sc);
 return true;
}
function openScenario(sc){
 modal('<div class="kicker">Practice · what would you do?</div><h2>'+sc.t+'</h2>'+
  '<p>'+sc.q+'</p><p class="muted" style="font-size:12.5px">Baby is fine in the game. This is practice for real life.</p>',
  CHOICES.map(c=>({label:c[1],keep:true,fn:()=>answerScenario(sc,c[0])})));
}
function answerScenario(sc,pick){
 const best=sc.a, label=Object.fromEntries(CHOICES)[best];
 let lead;
 if(pick===best) lead='<b>Right call.</b> ';
 else if(RANK[pick]>RANK[best]) lead='<b>Better safe than sorry.</b> Calling is never wrong when you’re worried. For this one, the best step is: <b>'+label.toLowerCase()+'</b>. ';
 else lead='<b>This one needs more urgency.</b> The best step is: <b>'+label.toLowerCase()+'</b>. ';
 learn(sc.card); if(sc.card!=='urgent'&&best==='now') learn('urgent');
 modal('<div class="kicker">'+sc.t+'</div><h2>'+(pick===best?'Good instincts':'Now you know')+'</h2><p>'+lead+sc.why+'</p>'+
  '<div class="cardx"><div class="src">Source: '+sc.s+'. Educational only, not medical advice. If you’re worried about your baby, contact your doctor or midwife.</div></div>',
  [{label:'Back to baby',primary:true,fn:()=>{render(); save();}}]);
}

/* ============ Cheat sheet: unlocked cards on one printable page ============ */
const unlocked=()=>CARDS.filter(c=>S.cards.includes(c.id));
function openCheat(){
 const got=unlocked();
 const html='<div class="kicker">Cheat sheet · '+got.length+' of '+CARDS.length+' cards</div><h2>First 12 Weeks: what you’ve learned</h2>'+
  (got.length?got.map(c=>'<div class="cardx"><b>'+c.t+'</b>'+c.b+'<div class="src">Source: '+c.s+'</div></div>').join(''):'<p class="muted">Keep caring for baby to unlock cards.</p>')+
  '<p class="muted" style="font-size:12.5px">Public guidance, summarised. Not medical advice. If you’re worried about your baby, contact your doctor or midwife.</p>';
 modal(html,[
  {label:'Print or save as PDF',primary:true,keep:true,fn:()=>window.print()},
  {label:'Download as text',keep:true,fn:downloadCheat},
  {label:'Back',keep:true,fn:openJournal},
 ]);
}
function downloadCheat(){
 const lines=['First 12 Weeks: newborn cheat sheet','Public guidance, summarised. Not medical advice. If you’re worried about your baby, contact your doctor or midwife.',''];
 unlocked().forEach(c=>lines.push('- '+tx(c.t),'  '+tx(c.b),'  Source: '+c.s,''));
 try{
  const a=document.createElement('a'); a.href=URL.createObjectURL(new Blob([lines.join('\n')],{type:'text/plain'}));
  a.download='first-12-weeks-cheat-sheet.txt'; document.body.appendChild(a); a.click(); a.remove();
  setTimeout(()=>URL.revokeObjectURL(a.href),1000);
 }catch(e){}
}

function weekIntro(){
 const w=WEEKS[S.week];
 const html='<div class="kicker">Week '+S.week+' of 12</div><h2>'+w.t+'</h2><h3>This week</h3><ul>'+w.n.map(x=>'<li>'+x+'</li>').join('')+'</ul>';
 const go=()=>{w.c.forEach(learn); render(); save();};
 const btns=[{label:'Start the day (7:00)',primary:true,fn:go}];
 if(S.week===1&&!S.flags.crib) btns.unshift({label:'First, set up the crib (1 minute)',keep:true,fn:()=>cribSetup(go)});
 modal(html,btns);
}

/* ============ v2: crib set-up, quick check, parent check-ins (no scoring, never changes the simulation) ============ */
function backToSummary(){S.inSummary=false; endDayReshow();}

function cribSetup(done){
 const html='<div class="kicker">Set up the crib</div><h2>What belongs in a safe sleep space?</h2>'+
  '<p>Everything starts in the crib. Untick what should come out. Nothing is scored.</p>'+
  COT_ITEMS.map(it=>'<label class="toggle"><span>'+it.t+'</span><input type="checkbox" data-id="'+it.id+'" checked></label>').join('');
 modal(html,[{label:'Check my crib',primary:true,keep:true,fn:()=>{
  const boxes=[...document.querySelectorAll('#sheet input[data-id]')];
  const wrong=COT_ITEMS.filter(it=>{const b=boxes.find(x=>x.dataset.id===it.id); return b&&b.checked!==it.keep;});
  S.flags.crib=true; learn('safesleep'); learn('sleepspace'); save();
  const h='<div class="kicker">'+(wrong.length?'Almost there':'A safe, clear sleep space')+'</div><h2>Your crib</h2>'+
   (wrong.length?'<ul>'+wrong.map(it=>'<li><b>'+it.t+'</b>: '+(it.keep?'keep it in. ':'take it out. ')+it.why+'</li>').join('')+'</ul>':'<p>Firm flat mattress, a sleeping bag, and nothing else. Baby goes on their back, in your room, for the first 6 months.</p>')+
   '<p class="muted" style="font-size:12.5px">Source: NHS; Scottish Government safer sleep guide.</p>';
  modal(h,[{label:'Start the day (7:00)',primary:true,fn:done}]);
 }}]);
}

function quickCheck(){
 S.quiz=S.quiz||{};
 const got=CARDS.filter(c=>S.cards.includes(c.id)&&QUIZ[c.id]);
 const list=got.filter(c=>S.quiz[c.id]!==1).concat(got.filter(c=>S.quiz[c.id]===1)).slice(0,3).map(c=>c.id);
 if(!list.length){modal('<div class="kicker">Quick check</div><h2>Nothing to check yet</h2><p>Keep caring for baby to unlock a few learning cards first.</p>',[{label:'Back to summary',primary:true,fn:backToSummary}]); return;}
 askQ(list,0);
}
function askQ(list,i){
 const id=list[i], q=QUIZ[id];
 const html='<div class="kicker">Quick check · '+(i+1)+' of '+list.length+'</div><h2>'+q.q+'</h2><p class="muted" style="font-size:12.5px">Not a test. It just helps the guidance stick.</p>';
 modal(html,q.o.map((t,j)=>({label:t,keep:true,fn:()=>{
  const ok=j===q.a; S.quiz[id]=ok?1:0; save();
  const h='<div class="kicker">'+(ok?'Right':'Not quite')+'</div><h2>'+q.q+'</h2><p><b>Answer:</b> '+q.o[q.a]+'</p><p>'+q.fb+'</p>';
  const last=i===list.length-1;
  modal(h,[{label:last?'Back to summary':'Next question',primary:true,keep:!last,fn:last?backToSummary:()=>askQ(list,i+1)}]);
 }})));
}

function checkIn(next){
 const html='<div class="kicker">Week '+S.week+' check-in</div><h2>'+CHECKINS.t+'</h2><p>'+CHECKINS.q+'</p>';
 const fin=()=>{S.flags['ci'+S.week]=true; save(); next();};
 modal(html,CHECKINS.o.map(o=>({label:o.t,keep:true,fn:()=>{
  learn('pnd');
  modal('<div class="kicker">Thank you</div><h2>'+CHECKINS.t+'</h2><p>'+o.fb+'</p><p class="muted" style="font-size:12.5px">Source: NHS; NCT.</p>',[{label:'On to week '+(S.week+1),primary:true,fn:fin}]);
 }})).concat([{label:'Skip',fn:fin}]));
}

function pct(a,b){return b?Math.round(a/b*100)+'%':'—';}
function endDay(){
 if(S.inSummary) return; S.inSummary=true; AU.day();
 const ws=S.ws; Object.keys(ws).forEach(k=>S.total[k]=(S.total[k]||0)+(ws[k]||0));
 save();
 const row=(l,v,n)=>'<div class="stat"><span>'+l+(n?'<small>'+n+'</small>':'')+'</span><span class="v">'+v+'</span></div>';
 const bt=S.bestToday, jy=ws.joy||0;
 const happyBox='<div class="happy"><svg viewBox="-40 -114 80 118" aria-hidden="true">'+babySprite(EXPR.smile,lookKey())+'</svg><div><b>'+(jy?'Happy moments today: '+jy+' 💛':'A quiet day')+'</b><span>'+(jy&&bt?bt.txt:'Not every day has big smiles, and that’s normal. Showing up still builds trust. Tomorrow has smiles in it.')+'</span></div></div>';
 const html='<div class="kicker">Week '+S.week+' complete</div><h2>'+(S.week===12?'You made it.':'Day done.')+'</h2>'+happyBox+
  row('Feeds',ws.feeds)+
  row('Wet / dirty nappies',ws.wet+' / '+ws.dirty)+
  row('Baby’s sleep',(ws.sleep/60).toFixed(1)+' h')+
  row('Cue reading',pct(ws.right,ws.cues)+' <small>'+ws.right+' of '+ws.cues+'</small>')+
  row('Help accepted',ws.helps+(ws.helps?' 💛':''))+
  row('Learning cards',S.cards.length+' / '+CARDS.length)+
  '<p class="muted" style="font-size:12.5px">Typical: 8–12 feeds, 6+ wet nappies, 14–17 h sleep. Not a score; real babies vary.</p>';
 if(S.week===12){
  modal(html,[{label:'See your 12 weeks',primary:true,fn:finale}]);
 }else{
  modal(html,[{label:'On to week '+(S.week+1),primary:true,fn:()=>{ if([2,6,10].includes(S.week)&&!S.flags['ci'+S.week]) checkIn(nextWeek); else nextWeek(); }},
   {label:'Quick check (3 questions)',keep:true,fn:quickCheck},
   {label:'Open learning journal',keep:true,fn:()=>{openJournal(); }}]);
 }
}
function nextWeek(){
 S.bestToday=null; S.week++; S.min=0; S.dayOver=false; S.inSummary=false; S.ws=freshStats(); S.b=freshBaby();
 S.p.energy=Math.max(S.p.energy,75); S.p.resting=false; S.p.helpsToday=0; S.helper=0;
 save(); render(); weekIntro();
}
function finale(){
 S.finished=true; save();
 const T=S.total;
 const html='<div class="kicker">Twelve weeks</div><h2>From strangers to a team</h2>'+
  '<div class="stat"><span>Happy moments</span><span class="v">'+(T.joy||0)+' 💛</span></div>'+
  '<div class="stat"><span>Feeds given</span><span class="v">'+T.feeds+'</span></div>'+
  '<div class="stat"><span>Nappies changed</span><span class="v">'+(T.wet+T.dirty)+'</span></div>'+
  '<div class="stat"><span>Cue reading overall</span><span class="v">'+pct(T.right,T.cues)+'</span></div>'+
  '<div class="stat"><span>Learning cards</span><span class="v">'+S.cards.length+' / '+CARDS.length+'</span></div>'+
  '<h3>Before the real thing</h3><ul><li>Set up a safe sleep space: firm flat mattress, nothing else in the crib.</li><li>Agree how you’ll share nights, and who your “help” people are.</li><li>Save your doctor’s and health visitor’s numbers. Know the fever rule.</li><li>Consider an antenatal or newborn-care class.</li></ul>';
 modal(html,[{label:'Open learning journal',keep:true,fn:openJournal},{label:'Send feedback',keep:true,fn:openFeedback},{label:'Play again',primary:true,fn:()=>{const mm=S.meters, rr=S.region; S=fresh(); S.meters=mm; S.region=rr; S.started=true; weekIntro();}}]);
}

function openJournal(){
 const wasOpen=modalOpen, prev=wasOpen?$('sheet').innerHTML:null;
 const got=CARDS.filter(c=>S.cards.includes(c.id));
 const html='<div class="kicker">Learning journal</div><h2>'+got.length+' of '+CARDS.length+' cards</h2>'+
  CARDS.map(c=>S.cards.includes(c.id)?'<details class="cardx"><summary>'+c.t+'</summary>'+c.b+'<div class="src">Source: '+c.s+'</div></details>':'<div class="cardx locked">🔒 Keep caring to unlock</div>').join('')+
  '<p class="muted" style="font-size:12.5px">Public guidance, summarised. Not medical advice.</p>';
 if(wasOpen&&S.inSummary){
  modal(html,[{label:'Back',primary:true,fn:()=>{S.inSummary=false; endDayReshow();}},{label:'Cheat sheet (print or save)',keep:true,fn:openCheat}]);
 }else modal(html,[{label:'Close',primary:true},{label:'Cheat sheet (print or save)',keep:true,fn:openCheat}]);
}
function endDayReshow(){Object.keys(S.ws).forEach(k=>S.total[k]-=S.ws[k]); if(S.finished){finale(); return;} endDay();}

function openMenu(){
 const html='<div class="kicker">Settings</div><h2>Options</h2>'+
  '<label class="toggle"><span>Easy mode: need meters & hints</span><input type="checkbox" id="mMeters"'+(S.meters?' checked':'')+'></label>'+
  '<label class="toggle"><span>Wording and helplines</span><select id="mRegion"><option value="uk"'+(S.region!=='us'?' selected':'')+'>UK (NHS)</option><option value="us"'+(S.region==='us'?' selected':'')+'>US</option></select></label>'+
  '<label class="toggle"><span>Sound</span><input type="checkbox" id="mSound"'+(AU.on?' checked':'')+'></label>'+
  '<label class="toggle"><span>Baby crying sounds</span><input type="checkbox" id="mCry"'+(AU.cryOn?' checked':'')+'></label>'+
  lookPicker()+
  '<h3>Feedback</h3><p class="muted" style="font-size:13px">Opens GitHub in a new tab. It’s public, so please leave out personal details.</p>'+
  '<h3>Testing</h3><p class="muted" style="font-size:13px">Jump ahead to try later weeks.</p>';
 const apply=()=>{
  const el=$('mMeters'); if(el) S.meters=el.checked;
  const rg=$('mRegion'); if(rg) S.region=rg.value;
  const so=$('mSound'), cr=$('mCry'); if(so&&cr) AU.set({on:so.checked,cry:cr.checked});
  render(); save();
 };
 modal(html,[
  {label:'Done',primary:true,fn:apply},
  {label:'Cheat sheet (print or save)',keep:true,fn:()=>{apply(); openCheat();}},
  {label:'Send feedback',fn:()=>{apply(); openFeedback();}},
  {label:'Skip to end of this day',fn:()=>{apply(); S.min=1440; S.dayOver=true; endDay();}},
  {label:'About & sources',keep:true,fn:()=>{apply(); openAbout();}},
  {label:'Restart from week 1',fn:()=>{apply(); startScreen();}},
 ]);
 wireLook();
}
function openAbout(){
 const html='<div class="kicker">About</div><h2>First 12 Weeks</h2>'+
  '<p>An open-source, no-fail learning game for expecting parents. Prototype v0.2.</p>'+
  '<h3>Design principles</h3><ul><li>Teach cue-reading, not button-mashing.</li><li>No failure. Wrong guesses explain the cue.</li><li>Honest about tiredness and crying, never punishing.</li><li>Parent wellbeing is part of the loop.</li></ul>'+
  '<h3>Content sources</h3><ul>'+
  '<li><a href="https://www.healthychildren.org" target="_blank" rel="noopener">American Academy of Pediatrics — HealthyChildren.org</a></li>'+
  '<li><a href="https://www.nhs.uk/conditions/baby/" target="_blank" rel="noopener">NHS — Baby</a></li>'+
  '<li><a href="https://www.cdc.gov/ncbddd/actearly/milestones/" target="_blank" rel="noopener">CDC — Developmental milestones</a></li>'+
  '<li><a href="https://dontshake.org" target="_blank" rel="noopener">National Center on Shaken Baby Syndrome</a></li>'+
  '<li><a href="https://www.thensf.org" target="_blank" rel="noopener">National Sleep Foundation</a></li>'+
  '<li><a href="https://www.gov.scot/publications/safer-sleep-babies-guide-professionals-2/" target="_blank" rel="noopener">Scottish Government — Safer sleep for babies</a></li>'+
  '<li><a href="https://www.nhs.uk/baby/caring-for-a-newborn/reduce-the-risk-of-sudden-infant-death-syndrome/" target="_blank" rel="noopener">NHS — Reduce the risk of SIDS</a></li></ul>'+
  '<h3>Sound credits</h3><p style="font-size:13.5px">Baby cries: <a href="https://commons.wikimedia.org/wiki/File:Crying_newborn_baby.ogg" target="_blank" rel="noopener">“Crying newborn baby”</a> by the_yura (CC0) and <a href="https://commons.wikimedia.org/wiki/File:Baby_long_wanting_cry.ogg" target="_blank" rel="noopener">“Baby long wanting cry”</a> by natalie (public domain), via Wikimedia Commons.</p>'+
  '<p class="muted" style="font-size:12.5px">Educational only, not medical advice. Content pending clinical review. Follow your midwife, doctor or health visitor.</p>'+
  '<p><a href="'+FEEDBACK_URL+'" target="_blank" rel="noopener">Send feedback on GitHub</a> <span class="muted" style="font-size:12.5px">(public; please leave out personal details)</span></p>';
 modal(html,[{label:'Close',primary:true}]);
}

/* ============ Wiring ============ */
$('actions').innerHTML=ACTIONS.map(a=>'<button class="act" data-k="'+a[0]+'" aria-label="'+a[2]+'"><span class="ic" aria-hidden="true">'+a[1]+'</span><span class="lb">'+a[2]+'</span></button>').join('');
document.querySelectorAll('.act').forEach(el=>el.onclick=()=>act(el.dataset.k));
$('bPause').onclick=()=>{S.paused=!S.paused; render(); save();};
$('bSpeed').onclick=()=>{S.speed=S.speed===1?2:S.speed===2?4:1; render(); save();};
$('bJournal').onclick=()=>{if(!modalOpen) openJournal();};
$('bMenu').onclick=()=>{if(!modalOpen) openMenu();};
$('bHealth').onclick=()=>{if(!modalOpen) openHealth();};
$('bSound').onclick=()=>{AU.set({on:!AU.on}); render();};
$('fbLink').href=FEEDBACK_URL;
document.addEventListener('pointerdown',()=>AU.unlock()); // browsers only allow sound after a tap
document.addEventListener('click',e=>{
 if(!e.target.closest('[data-more]')) return;
 healthMore=!healthMore; lastHealth='';
 const hp=document.querySelector('#sheet .hp'); if(modalOpen&&hp) hp.innerHTML=healthHTML();
 updateHealth();
});
wide.addEventListener&&wide.addEventListener('change',()=>{lastHealth=''; render();});
$('aboutLink').onclick=e=>{e.preventDefault(); if(!modalOpen) openAbout();};

// What the baby would sound like right now: a recorded cry that matches the cue and its level.
function soundInfo(){
 const b=S.b; if(b.asleep||S.helper>0) return null;
 const t=top();
 if(!t||t.k==='bored'||t.k==='bath') return null;
 return {kind:t.k,level:level(t.v)};
}
let ticks=0;
setInterval(()=>{
 if(!S.started||modalOpen) return;
 if(S.dayOver){ if(!S.inSummary) endDay(); return; }
 if(S.paused) return;
 if(maybeScenario()) return;
 const fast=(S.helper>0||(S.p.resting&&S.b.asleep))?4:1;
 const n=5*S.speed*fast;
 for(let i=0;i<n&&!S.dayOver;i++) stepMinute();
 if(S.dayOver) endDay();
 AU.cry(S.dayOver?null:soundInfo());
 render();
 if(++ticks%5===0) save();
},1000);

// Offline support (only over http/https; opening index.html from disk skips it).
if('serviceWorker' in navigator && /^https?:$/.test(location.protocol)){
 window.addEventListener('load',()=>navigator.serviceWorker.register('sw.js').catch(()=>{}));
}
render();
startScreen();
window.__F12={get S(){return S;},stepMinute,act,needs,top,render,setLook,get look(){return look;},tx,endDay,nextWeek,quickCheck,cribSetup,checkIn,backToSummary};
})();
