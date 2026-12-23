const [at] = process.argv.slice(2);
const r = await (await fetch('http://127.0.0.1:9555/', { method: 'POST', body: `await page.evaluate((t)=>{const v=document.querySelector('video');v.currentTime=t;v.play()},${at});await sleep(2500);return await page.evaluate(()=>({ct:document.querySelector('video').currentTime,rs:document.querySelector('video').readyState}))` })).json();
console.log(JSON.stringify(r.out ?? r.error));
