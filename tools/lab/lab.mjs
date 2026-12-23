// node tools/lab/lab.mjs <videoId> <seconds> <look> <picture> <lang>: bundles the stage and stages made-up lines over a real video.
import { build } from 'esbuild';
const [id, at = '40', look = 'bold', picture = 'film', lang = 'en'] = process.argv.slice(2);
const r = await build({ entryPoints: [new URL('./entry.ts', import.meta.url).pathname], bundle: true, write: false, format: 'iife', target: 'chrome140' });
const LINES = {
  en: ['Neon rain', 'Every window is a tiny little stage', 'I keep the summer in my pocket', 'Louder now', 'Paper moons and borrowed records spinning on the floor', 'Hold the light', 'Hold the light', 'We were never going to sleep tonight', 'Gold', 'Tell the city I said goodnight and mean it this time around', 'Run it back'],
  ko: ['네온 비', '모든 창문은 작은 무대야', '여름을 주머니에 넣어 뒀어', '더 크게', '종이 달과 빌린 음반이 바닥에서 돌아가', '빛을 잡아', '빛을 잡아', '오늘 밤은 잠들지 않아'],
  ja: ['ネオンの雨', '窓はどれも小さな舞台', '夏をポケットに入れたまま', 'もっと大きく', '借りたレコードが床で回る', '光をつかんで', '光をつかんで', '今夜は眠らない'],
  hi: ['नियॉन की बारिश', 'हर खिड़की एक छोटा सा मंच है', 'गर्मियाँ मेरी जेब में हैं', 'और ज़ोर से', 'रोशनी थामो', 'आज रात हम नहीं सोएँगे'],
};
const ROM = { ko: ['neon bi', 'modeun changmuneun jageun mudaeya', 'yeoreumeul jumeonie neoeo dwosseo', 'deo keuge', 'jongi dalgwa billin eumbani badageseo doraga', 'bicheul jaba', 'bicheul jaba', 'oneul bameun jamdeulji ana'], ja: ['neon no ame', 'mado wa dore mo chiisana butai', 'natsu o poketto ni ireta mama', 'motto ookiku', 'karita rekoodo ga yuka de mawaru', 'hikari o tsukande', 'hikari o tsukande', 'konya wa nemuranai'], hi: ['neon ki baarish', 'har khidki ek chhota sa manch hai', 'garmiyaan meri jeb mein hain', 'aur zor se', 'roshni thaamo', 'aaj raat hum nahin soenge'] };
let t = Number(at) + 5.5; const lines = [];
for (let k = 0; k < 3; k++) LINES[lang].forEach((text, i) => {
  const ws = text.split(' '); const d = Math.max(1.5, ws.join('').length * (lang === 'en' ? 0.085 : 0.2)); let s = t;
  const words = ws.map((w) => { const e = s + (d * w.length) / ws.join('').length; const o = { text: w, start: s, end: e }; s = e; return o; });
  lines.push({ start: t, end: t + d, text, words: k === 1 ? null : words, romanized: ROM[lang]?.[i] ?? null, repeats: i === 5 || i === 6 ? 2 : 1 }); t += d + 0.35;
});
const body = `
const id=${JSON.stringify(id)};
const broken=await page.evaluate(()=>!!document.querySelector('.ytp-error')?.innerText);
if(broken||!page.url().includes(id)){ await page.goto('https://www.youtube.com/watch?v='+id+'&t=${at}',{waitUntil:'domcontentloaded'}); await sleep(3500); }
for(let i=0;i<70;i++){ const ad=await page.evaluate(()=>{document.querySelector('.ytp-skip-ad-button,.ytp-ad-skip-button-modern')?.click();return !document.querySelector('#movie_player')||document.querySelector('#movie_player').classList.contains('ad-showing')}); if(!ad)break; await sleep(1000);}
await page.evaluate(()=>{const f=document.querySelector('ytd-watch-flexy');if(!f.hasAttribute('theater'))document.querySelector('.ytp-size-button').click();if(!document.getElementById('lab-css')){const s=document.createElement('style');s.id='lab-css';s.textContent='#full-bleed-container.ytd-watch-flexy{height:100vh!important;max-height:none!important;min-height:0!important} #page-manager{margin-top:0!important} #masthead-container{opacity:0}';document.head.append(s)}window.scrollTo(0,0);window.dispatchEvent(new Event('resize'))});
await page.evaluate(${JSON.stringify(r.outputFiles[0].text)});
return await page.evaluate(async(ext,song,look,at)=>{ const v=document.querySelector('video'); window.__st?.destroy(); const {Stage,loadFonts}=window.__lab; await loadFonts(song.lines.map(l=>l.text+(l.romanized??'')).join(' ')+song.title,(f)=>'chrome-extension://'+ext+'/fonts/'+f);
 v.currentTime=at; await Promise.race([v.play(),new Promise(r=>setTimeout(r,8000))]); const err=document.querySelector('.ytp-error')?.innerText; if(err||v.readyState<2) return {playerError:err??'not ready '+v.readyState}; const mp=document.getElementById('movie_player'); window.__st=new Stage({host:mp,video:v,song,look,matteUrl:'chrome-extension://'+ext+'/matte.html',facesUrl:'chrome-extension://'+ext+'/faces.html',before:mp.querySelector('.html5-video-container').nextSibling,onDead:w=>console.error('stage died',w)}); return {fonts:[...document.fonts].filter(f=>f.family.includes('LV')).length};
},ext,${JSON.stringify({ id: 'lab', title: lang === 'ko' ? '네온 비' : lang === 'ja' ? 'ネオンの雨' : 'Neon Rain', artist: 'The Test Pattern', lines, picture })},${JSON.stringify(look)},${Number(at)});`;
const res = await fetch('http://127.0.0.1:9555/', { method: 'POST', body });
console.log(await res.text());
