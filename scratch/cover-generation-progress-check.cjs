const {chromium}=require('C:/Users/User/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright');
(async()=>{const b=await chromium.launch({channel:'msedge',headless:true});try{const p=await b.newPage();let preparations=0,lookups=0;await p.addInitScript(()=>localStorage.setItem('auth_token','fixture'));
await p.route('**/*',async r=>{const u=new URL(r.request().url());if(u.hostname==='localhost'&&!u.pathname.startsWith('/api-proxy'))return r.continue();if(u.hostname==='media.example')return r.fulfill({contentType:'image/svg+xml',body:'<svg xmlns="http://www.w3.org/2000/svg" width="640" height="360"><rect width="640" height="360" fill="gold"/></svg>'});u.pathname=u.pathname.replace('/api-proxy','');let data=[];
if(u.pathname==='/auth/profile')data={id:'fixture',nome:'Teste',role:'admin',ativo:true};
if(u.pathname==='/exercicios-biblioteca')data={items:[{id:'v',nome:'Teste de capa',video_url:'https://media.example/test.mp4',categoria:'Teste'}],total:1};
if(u.pathname==='/upload/video-thumbnail'){lookups++;data=preparations?{status:'ready',url:'https://media.example/cover.jpg'}:{status:'unavailable'};}
if(u.pathname==='/upload/prepare-video-thumbnail'){preparations++;data={status:'pending'};}
return r.fulfill({contentType:'application/json',body:JSON.stringify(data)});});
await p.goto('http://localhost:3000/admin/biblioteca');await p.getByRole('button',{name:'Acessar',exact:true}).click();await p.getByRole('button',{name:'Gerar capa',exact:true}).waitFor();await p.waitForTimeout(500);if(preparations!==0||lookups<1)throw Error('Opening must only look up');
await p.getByRole('button',{name:'Gerar capa',exact:true}).click();await p.getByText('Gerando capa no servidor… Vídeos maiores podem levar alguns minutos.',{exact:true}).waitFor();await p.getByRole('button',{name:'Gerando…',exact:true}).waitFor();await p.getByAltText('Capa automática do vídeo').waitFor();if(preparations!==1)throw Error('Must generate exactly once');console.log('PASS admin opens without generation; explicit click generates and displays cover');
}finally{await b.close()}})().catch(e=>{console.error(e);process.exitCode=1});
