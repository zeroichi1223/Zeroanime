// ===== SPA Navigation =====
const VIEWS = ['home','quiz','results','stats','settings'];
document.querySelectorAll('.tab').forEach(btn=>{
  btn.addEventListener('click',()=>show(btn.dataset.view));
});
function show(name){
  document.querySelectorAll('.tab').forEach(b=>b.classList.toggle('active', b.dataset.view===name));
  VIEWS.forEach(v=>document.getElementById('view-'+v).classList.toggle('show', v===name));
  if(name==='stats') renderStats();
  if(name==='results') renderResults();
  location.hash = '#'+name;
}
window.addEventListener('load',()=>{
  const target=(location.hash||'#home').slice(1);
  if(VIEWS.includes(target)) show(target); else show('home');
});

// ===== Settings & Audio =====
const elTTS = document.getElementById('optTTS');
const elRate = document.getElementById('optRate');
const elSFX = document.getElementById('optSFX');
const SETKEY='kn_set';
const savedSet = JSON.parse(localStorage.getItem(SETKEY)||'{}');
if(savedSet.tts!==undefined) elTTS.checked=savedSet.tts;
if(savedSet.rate) elRate.value=savedSet.rate;
if(savedSet.sfx!==undefined) elSFX.checked=savedSet.sfx;
[elTTS,elRate,elSFX].forEach(el=>el.addEventListener('change',()=>{
  localStorage.setItem(SETKEY, JSON.stringify({tts:elTTS.checked, rate:+elRate.value, sfx:elSFX.checked}));
}));

let audioCtx;
function ensureAudio(){ if(!audioCtx){ try{audioCtx=new (window.AudioContext||window.webkitAudioContext)();}catch(e){} } }
function tone(freq=880,dur=.15,type='sine'){
  if(!elSFX.checked) return;
  ensureAudio(); if(!audioCtx) return;
  const o=audioCtx.createOscillator(), g=audioCtx.createGain();
  o.type=type; o.frequency.value=freq; o.connect(g); g.connect(audioCtx.destination);
  g.gain.setValueAtTime(0.0001,audioCtx.currentTime);
  g.gain.exponentialRampToValueAtTime(0.22,audioCtx.currentTime+0.02);
  g.gain.exponentialRampToValueAtTime(0.0001,audioCtx.currentTime+dur);
  o.start(); o.stop(audioCtx.currentTime+dur);
}
function ding(){ tone(920,.12,'triangle'); setTimeout(()=>tone(1220,.12,'triangle'),110); }
function buzz(){ tone(160,.22,'sawtooth'); }

document.getElementById('btn-audio').addEventListener('click',()=>{ ensureAudio(); ding(); alert('Audio enabled!'); });

function speakJa(txt){
  if(!elTTS.checked) return;
  try{ const u=new SpeechSynthesisUtterance(txt); u.lang='ja-JP'; u.rate=+elRate.value||.95; speechSynthesis.cancel(); speechSynthesis.speak(u); }catch(_){}
}

// ===== Data & Categories =====
const GRID = document.getElementById('grid');
const CATNAMES = [
  "Ninja Spirit","Pirate Dreams","Heroic Plus","Alchemy Resolve","Titan Will",
  "Soul Reaper","Demon Hunt","Samurai Path","Sports Guts","Slice of Life"
];
let DATA = {}; // map category -> items

function buildGrid(){
  GRID.innerHTML='';
  CATNAMES.forEach(name=>{
    const tile = document.createElement('button');
    tile.className='tile';
    tile.innerHTML = `<strong>${name}</strong><br><small id="cnt-${name}">— items</small>`;
    tile.addEventListener('click',()=>selectCategory(name,tile));
    GRID.appendChild(tile);
  });
}
buildGrid();

// load all category json files
Promise.all(CATNAMES.map(n=>fetch(`data/${slug(n)}.json`).then(r=>r.json()))).then(list=>{
  list.forEach((obj,idx)=>{
    const name=CATNAMES[idx];
    DATA[name]=obj.items;
    const cnt=document.getElementById('cnt-'+name);
    if(cnt) cnt.textContent = `${obj.items.length} items`;
  });
});

function slug(s){ return s.toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/(^-|-$)/g,''); }

let currentCat=null, order=[], qi=0, correct=0, wrongList=[];

function selectCategory(name, tile){
  currentCat = name;
  document.querySelectorAll('.tile').forEach(t=>t.classList.remove('sel'));
  tile.classList.add('sel');
  document.getElementById('btn-start').disabled=false;
}

document.getElementById('btn-start').addEventListener('click',startQuiz);
document.getElementById('btn-next').addEventListener('click',()=>{ qi++; if(qi>=order.length) finish(); else renderQ(); });
document.getElementById('btn-quit').addEventListener('click',()=>{ finish(); });
document.getElementById('btn-home').addEventListener('click',()=>show('home'));
document.getElementById('btn-retry-wrongs').addEventListener('click',retryWrongs);

function startQuiz(){
  const arr = DATA[currentCat]||[];
  order = shuffle([...Array(arr.length).keys()]);
  qi=0; correct=0; wrongList=[]; streak=0;
  document.getElementById('catName').textContent=currentCat;
  document.getElementById('qTot').textContent=arr.length;
  show('quiz'); renderQ();
}

// ===== Quiz Render & Logic =====
let streak=0;
function renderQ(){
  const arr = DATA[currentCat];
  const item = arr[ order[qi] ];
  document.getElementById('qIdx').textContent = qi+1;
  document.getElementById('qStreak').textContent = streak;
  const prompt = document.getElementById('prompt');
  const reading = document.getElementById('reading');
  prompt.textContent = item.en; // English only on dark card
  reading.textContent = item.romaji ? `(${item.romaji})` : '';
  const wrap = document.getElementById('choices'); wrap.innerHTML='';
  // Build 4 unique choices
  const opts = new Set([item.jp]);
  while(opts.size<4){ opts.add(arr[ Math.floor(Math.random()*arr.length) ].jp); }
  const list = shuffle([...opts]); const answerIdx = list.indexOf(item.jp);
  list.forEach((txt,idx)=>{
    const b=document.createElement('button'); b.className='choice'; b.textContent=txt;
    b.addEventListener('click',()=>{
      document.querySelectorAll('.choice').forEach(x=>x.disabled=true);
      if(idx===answerIdx){ b.classList.add('correct'); correct++; streak++; ding(); speakJa(item.jp); }
      else { b.classList.add('wrong'); document.querySelectorAll('.choice')[answerIdx].classList.add('correct'); streak=0; buzz();
             wrongList.push({en:item.en, jp:item.jp}); }
      document.getElementById('qStreak').textContent = streak;
      incStats(currentCat, idx===answerIdx);
    });
    wrap.appendChild(b);
  });
}

function finish(){
  const arr = DATA[currentCat];
  const scoreText = `${currentCat}: ${correct} / ${arr.length}`;
  document.getElementById('resultText').textContent = scoreText;
  const review = document.getElementById('review'); review.innerHTML='';
  if(wrongList.length){
    const ul=document.createElement('ol');
    wrongList.forEach(w=>{
      const li=document.createElement('li'); li.textContent = `${w.en} → ${w.jp}`; ul.appendChild(li);
    });
    review.appendChild(document.createElement('hr'));
    review.appendChild(document.createTextNode('Review your mistakes:'));
    review.appendChild(ul);
    document.getElementById('btn-retry-wrongs').disabled=false;
  }else{
    review.textContent='Perfect! No mistakes 🎉';
    document.getElementById('btn-retry-wrongs').disabled=true;
  }
  show('results');
}

function retryWrongs(){
  if(!wrongList.length) return;
  // build a temporary dataset using wrongs + random fillers from same category
  const arr = DATA[currentCat];
  const subset = wrongList.map(w=>({en:w.en, jp:w.jp, romaji:arr.find(x=>x.jp===w.jp)?.romaji}));
  // Overwrite order with subset indices mapped into arr for uniformity
  order = subset.map(x=> arr.findIndex(y=>y.jp===x.jp));
  qi=0; correct=0; wrongList=[]; streak=0;
  show('quiz'); renderQ();
}

// ===== Stats =====
const STKEY='kn_stats_v2';
function incStats(cat, ok){
  const obj = JSON.parse(localStorage.getItem(STKEY)||'{}');
  obj[cat] = obj[cat] || {played:0, right:0, wrong:0, best:0};
  obj[cat].played++; if(ok) obj[cat].right++; else obj[cat].wrong++;
  obj[cat].best = Math.max(obj[cat].best || 0, streak);
  localStorage.setItem(STKEY, JSON.stringify(obj));
}
function renderStats(){
  const obj = JSON.parse(localStorage.getItem(STKEY)||'{}');
  const box=document.getElementById('statsBox'); box.innerHTML='';
  CATNAMES.forEach(cat=>{
    const s=obj[cat]||{played:0,right:0,wrong:0,best:0};
    const total = s.right+s.wrong;
    const acc = total? Math.round(100*s.right/total):0;
    const row=document.createElement('div'); row.className='row between';
    row.innerHTML = `<strong>${cat}</strong><span>✔ ${s.right} ✖ ${s.wrong} • ${acc}% • 🔥 ${s.best}</span>`;
    box.appendChild(row);
  });
}
document.getElementById('btn-reset-stats').addEventListener('click',()=>{ localStorage.removeItem(STKEY); renderStats(); });

// ===== Utils =====
function shuffle(a){ for(let i=a.length-1;i>0;i--){ const j=Math.floor(Math.random()*(i+1)); [a[i],a[j]]=[a[j],a[i]] } return a; }
