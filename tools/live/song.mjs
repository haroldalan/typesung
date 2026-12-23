// node tools/live/song.mjs <videoId> [seconds]: opens a song as a listener would, waits out the ad, and says what came up.
const [id, at = '0'] = process.argv.slice(2);
const body = `await page.goto('https://www.youtube.com/watch?v=${id}'+(${at}?'&t=${at}s':''),{waitUntil:'domcontentloaded'});
let p=null; for(let i=0;i<90;i++){ await sleep(1000); p=await page.evaluate(()=>({p:JSON.parse(document.documentElement.dataset.lvPeek??'null'),ad:!!document.querySelector('#movie_player.ad-showing'),err:document.querySelector('.ytp-error')?.innerText?.slice(0,60)??null,skip:!!document.querySelector('.ytp-skip-ad-button,.ytp-ad-skip-button-modern')&&(document.querySelector('.ytp-skip-ad-button,.ytp-ad-skip-button-modern').click(),1)})); if(p.err||(!p.ad&&p.p&&(p.p.t!=null||p.p.why)))break; }
return {title:await page.title(),...p};`;
const r = await (await fetch('http://127.0.0.1:9555/', { method: 'POST', body })).json();
console.log(JSON.stringify(r.ok ? { title: r.out.title, err: r.out.err, ...(({ fit, look, pic, lines, why, plan }) => ({ fit, look, pic, lines, why, plan: plan?.slice(0, 90) }))(r.out.p ?? {}) } : r.error));
