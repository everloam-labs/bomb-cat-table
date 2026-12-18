'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),http=require('node:http');
const AI=require('../dist/ai-personas.js');
const {create,resume}=require('../dist/session.js');
const {createAI}=require('../server/ai-decide.cjs');
const {createRoom}=require('../server/room-core.cjs');
const {desk}=require('./player-helper.cjs');
const env={OPENAI_API_KEY:'test-only'};
const response=data=>({ok:true,json:async()=>data});
const answer=(actionIndex=1,quip='刚才那笔账还没算呢')=>response({choices:[{message:{content:JSON.stringify({actionIndex,quip})}}]});
const settle=()=>new Promise(resolve=>setImmediate(resolve));
test('model and persona names stay out of speech even if echoed by the model',()=>{
  for(const name of [...AI.models,...AI.personas.map(p=>p.split('，')[0])]){
    assert.equal(AI.clean('我就是'+name+'呀'),'');
  }
  assert.equal(AI.clean('刚才那笔账还没算呢'),'刚才那笔账还没算呢');
});
function input(){
  const g=create(2,126);g.draw();
  return {roundId:'test',model:AI.models[0],...AI.payload(g,1,g.personas[1],AI.choices(g,1))};
}
async function endpoint(t,ai){
  const server=http.createServer((req,res)=>ai.handle(req,res,(r,status,data)=>r.writeHead(status).end(JSON.stringify(data))));
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
  t.after(()=>server.close());
  return (data,headers={})=>fetch('http://127.0.0.1:'+server.address().port+'/api/ai-'+(data?'decide':'status'),
    data?{method:'POST',headers:{'content-type':'application/json',...headers},body:JSON.stringify(data)}:{});
}
test('ten distinct personas shuffled per table and stable on replay',()=>{
  assert.equal(new Set(AI.assign(10)).size,10);
  const a=create(8,1),b=create(8,2);
  assert.equal(new Set(a.personas).size,8);
  assert.notDeepEqual(a.personas,b.personas);
  assert.deepEqual(a.personas,resume(a.snapshot()).personas);
});
test('HTTP status exposes only availability and models, no key falls back, bad model and oversized input rejected',async t=>{
  const call=await endpoint(t,createAI({env:{}}));
  assert.deepEqual(await (await call()).json(),{available:false,models:AI.models});
  assert.deepEqual(await (await call(input())).json(),{fallback:true});
  assert.equal((await call({...input(),model:'other'})).status,400);
  assert.equal((await call({...input(),extra:'猫'.repeat(5500)})).status,413);
});
test('five model requests use bounded JSON, project only public fields and clean quips',async t=>{
  const seen=[];
  const call=await endpoint(t,createAI({env,request:async(url,opts)=>{
    seen.push(JSON.parse(opts.body));return answer(0,'「别急」<br>\n你刚刚抢我的那张牌我可一直都记着呢！');
  }}));
  assert.deepEqual(await (await call()).json(),{available:true,models:AI.models});
  for(const model of AI.models){
    const data=input();data.publicPlayers[0].h=['PRIVATE'];data.deck=['PRIVATE'];
    const out=await (await call({...data,model})).json();
    assert.equal(out.actionIndex,0);assert.equal([...out.quip].length,16);
    assert.doesNotMatch(out.quip,/[<>「」\n]/);
    const body=seen.at(-1);
    assert.equal(body.model,model);assert.equal(body.max_completion_tokens,model===AI.models[0]?160:140);
    assert.equal(AI.models[0],'gpt-6.2-sol');
    assert.equal(body.service_tier,model===AI.models[0]?'priority':undefined);
    assert.equal(body.reasoning_effort,model===AI.models[0]?'low':model.startsWith('gpt-5.4-')?'none':undefined);
    assert.equal(body.response_format.type,'json_object');
    if(/^(openai\/)?gpt-[56]\./.test(model))assert.ok(!('temperature' in body));
    else assert.equal(body.temperature,0.25);
    assert.doesNotMatch(JSON.stringify(body),/PRIVATE|roundId|test-only/);
  }
});
test('round 25 and global 36 are stopped before dispatch, sliding window reopens',async()=>{
  let time=0,calls=0;
  const api=createAI({env,now:()=>time,request:async()=>{calls++;return answer()}});
  const data=input();
  for(let i=0;i<24;i++)assert.equal((await api.decide(data)).actionIndex,1);
  assert.equal((await api.decide(data)).reason,'round_budget');
  data.roundId='other';
  for(let i=0;i<11;i++)await api.decide(data,undefined,'second');
  assert.equal((await api.decide(data)).reason,'rate_limit');assert.equal(calls,35);
  time=60000;assert.equal((await api.decide(data)).actionIndex,1);
});
test('injected timeout, network failure, malformed JSON and invalid indices fall back',async()=>{
  let aborted=false;
  const request=(_,opts)=>new Promise((_,reject)=>opts.signal.addEventListener('abort',()=>{aborted=true;reject(Error())}));
  assert.ok((await createAI({env,request,timeoutMs:10}).decide(input())).fallback);
  assert.ok(aborted);
  for(const bad of [()=>answer(99),()=>answer(-1),()=>answer('1'),()=>response({choices:[{message:{content:'{'}}]}),()=>{throw Error()}]){
    assert.ok((await createAI({env,request:bad}).decide(input())).fallback);
  }
});
test('solo table plays selected targeted attack, displays speech and replays without a model',async t=>{
  const g=create(2,126);let data;
  const h=desk({snapshot:g.snapshot(),fetch:async(url,opts)=>{
    if(url.endsWith('status'))return response({available:true});
    data=JSON.parse(opts.body);
    return response({actionIndex:2,quip:'你上次偷我的还没还呢'});
  }});t.after(h.stop);
  await settle();h.click(h.by('commands','draw'));
  const bubble=h.dom.nodes.get('catSpeech');
  assert.equal(bubble.textContent,'琢磨中…');
  assert.equal(data.model,AI.models[0]);
  assert.equal(data.legalActions[2].desc,'对你打出指定攻击');
  assert.deepEqual(data.recentEvents,['你摸牌']);
  assert.ok(!JSON.stringify(data).includes('privateType'));
  assert.deepEqual(data.myHand,input().myHand);
  await settle();assert.equal(bubble.textContent,'你上次偷我的还没还呢');
  h.clock.tick(1050);await settle();
  assert.deepEqual(h.read().lastPlay.cards,['指定攻击']);
  g.draw();assert.ok(g.aiChoice(2));assert.equal(g.s.pending.target,0);
  assert.deepEqual(resume(g.snapshot()).s,g.s);
  h.clock.tick(1551);assert.ok(bubble.hidden);
});
test('restart aborts the old model and ignores a stale reply',async t=>{
  let signal,finish;
  const h=desk({snapshot:create(2,2).snapshot(),fetch:async(url,opts)=>{
    if(url.endsWith('status'))return response({available:true});
    signal=opts.signal;return new Promise(resolve=>{finish=resolve});
  }});t.after(h.stop);
  await settle();h.click(h.by('commands','draw'));assert.ok(!signal.aborted);
  h.clock.tick(300);h.ok('restart',{players:4,confirm:true});
  assert.ok(signal.aborted);finish(response({actionIndex:0,quip:'过期了'}));await settle();
  assert.equal(h.read().players,4);assert.ok(h.dom.nodes.get('catSpeech').hidden);
});
test('bot reaction and hidden insertion are real replayable choices',()=>{
  let nope=false,insert=false;
  for(let seed=0;seed<500&&!(nope&&insert);seed++){
    const g=create(2,seed),c=g.s.p[0].h.find(c=>c.type==='skip');
    if(!nope&&c&&g.play([c.id])&&AI.responder(g)===1){
      assert.ok(g.aiChoice(1));assert.equal(g.s.event.mode,'nope');nope=true;
      assert.deepEqual(resume(g.snapshot()).s,g.s);
    }
    const d=create(2,seed);d.draw();
    if(!insert&&d.s.actor===1&&d.aiChoice(0)&&d.s.phase==='defuse'){
      assert.ok(d.aiChoice(0));assert.equal(d.s.deck[0].type,'bomb');insert=true;
      assert.deepEqual(resume(d.snapshot()).s,d.s);
    }
  }
  assert.ok(nope&&insert);
});
test('authoritative fill bot uses its own hand and can reply to a human sticker',async()=>{
  const jobs=[],seen=[],delays=[];
  const ai={status:()=>({available:true}),decide:async data=>{seen.push(data);return {actionIndex:0,quip:'你倒是先摸一张啊'}}};
  const room=createRoom('CATS',{ai,rng:()=>.4,scheduleTimer:(fn,ms)=>{delays.push(ms);return jobs.push(fn)}});
  const {token}=room.join({name:'玩家'});
  room.configure(token,{maxSeats:2});room.start(token,AI.models[0]);
  room.emote(token,'hurry',()=>{});await settle();
  assert.match(seen[0].playerEmote,/快点啊/);assert.equal(seen[0].phase,'emote_reply');
  assert.equal(room.snapshotFor(token).state.speech.seat,1);
  room.act(token,{action:'draw'});await settle();
  assert.deepEqual(seen[1].recentQuips,['你倒是先摸一张啊']);
  assert.deepEqual(seen[0].tableChat,['玩家(表情): 快点啊']);
  assert.deepEqual(seen[1].tableChat,['玩家(表情): 快点啊',seen[0].seatName+': 你倒是先摸一张啊']);
  assert.ok(!('aiMemory' in room.snapshotFor(token).state));
  assert.equal(delays.at(-1),320);
  assert.equal(seen[1].phase,'turn');assert.deepEqual(seen[1].recentEvents,['玩家摸牌']);
  jobs.shift()();await settle();assert.equal(room.snapshotFor(token).state.event.who,1);
});

test('public grudge names both seats without copying a stolen face or human cards',()=>{
  const g=create(3,3),s=g.s;
  s.p[0].h=[{type:'PRIVATE',id:555}];
  s.event={mode:'steal',who:0,text:'你拿走了 PRIVATE',privateType:'PRIVATE'};
  AI.remember(s,{source:0,target:1});
  const data=AI.payload(g,1,g.personas[1],AI.choices(g,1,'emote_reply'),'就这？');
  assert.deepEqual(data.recentEvents,['你抢牌→团子']);
  assert.doesNotMatch(JSON.stringify(data),/PRIVATE|555|seed|"known"|deck/);
});
test('silent network hang never blocks the local rule turn, even if fetch ignores abort',async t=>{
  const h=desk({snapshot:create(2,2).snapshot(),fetch:async url=>
    url.endsWith('status')?response({available:true}):new Promise(()=>{})});t.after(h.stop);
  await settle();h.click(h.by('commands','draw'));
  h.clock.tick(3799);await settle();
  assert.equal(h.read().actorSeat,2);assert.ok(!h.dom.nodes.get('catSpeech').hidden);
  h.clock.tick(1);await settle();
  assert.equal(h.read().actorSeat,1);assert.ok(h.dom.nodes.get('catSpeech').hidden);
});
test('emote reply is speech only and the menu toggle persists without exposing the model',async t=>{
  let payload;
  const h=desk({snapshot:create(2,2).snapshot(),fetch:async(url,opts)=>{
    if(url.endsWith('status'))return response({available:true});
    payload=JSON.parse(opts.body);
    return response({actionIndex:0,quip:'别急呀轮到你了'});
  }});t.after(h.stop);
  await settle();const before=h.read();
  h.click(h.dom.nodes.get('faceBtn'));h.click(h.by('faces','emote'));await settle();
  assert.equal(payload.phase,'emote_reply');assert.ok(Object.values(AI.faces).includes(payload.playerEmote));
  assert.equal(h.dom.nodes.get('catSpeech').textContent,'别急呀轮到你了');
  assert.deepEqual(h.read().hand,before.hand);
  h.click(h.dom.nodes.get('menu'));
  assert.ok(!h.dom.nodes.get('catSpeech').hidden);
  const toggle=()=>h.by('paper','toggleAI');
  assert.equal(toggle().getAttribute('aria-pressed'),'true');
  assert.doesNotMatch(h.dom.nodes.get('paper').innerHTML,/<select|gpt-|电脑大脑/);
  h.click(toggle());
  assert.equal(toggle().getAttribute('aria-pressed'),'false');
  assert.equal(h.dom.localStorage.getItem('miao.aiMode'),'rules');
  assert.ok(h.dom.nodes.get('catSpeech').hidden);
  h.click(toggle());
  assert.equal(h.dom.localStorage.getItem('miao.aiMode'),'ai');
  assert.equal(toggle().getAttribute('aria-pressed'),'true');
});

test('server accepts a 2076ms response and bounds normal and reaction requests independently',async t=>{
  t.mock.timers.enable({apis:['setTimeout']});
  const slow=createAI({env,request:()=>new Promise(resolve=>setTimeout(()=>resolve(answer()),2076))});
  const result=slow.decide(input());
  t.mock.timers.tick(2076);
  assert.equal((await result).actionIndex,1);
  for(const [phase,timeoutMs,limit] of [['turn',undefined,4800],['defuse',undefined,4800],
    ['emote_reply',undefined,4800],['reaction',undefined,2600],['reaction',25,25]]){
    let signal;
    const api=createAI({env,timeoutMs,request:(_,opts)=>{signal=opts.signal;return new Promise(()=>{})}});
    const pending=api.decide({...input(),phase});
    t.mock.timers.tick(limit-1);assert.equal(signal.aborted,false);
    t.mock.timers.tick(1);assert.ok(signal.aborted);
    assert.ok((await pending).fallback);
  }
});

test('HTTP address limit survives round rotation and ignores forwarded addresses',async t=>{
  let time=0,calls=0;
  const ai=createAI({env,now:()=>time,request:()=>{calls++;return answer()}});
  const call=await endpoint(t,ai);
  const data=input();
  for(let i=0;i<25;i++){
    time=i*10;
    const r=await call({...data,roundId:'round.'+i});
    assert.equal((await r.json()).actionIndex,1);
  }
  time=59999;
  assert.equal((await (await call(data,{'X-Forwarded-For':'192.0.2.9'})).json()).reason,'rate_limit');
  assert.equal(calls,25);
  assert.equal((await ai.decide(data,undefined,'192.0.2.1')).actionIndex,1);
  time=60000;
  assert.equal((await (await call(data)).json()).actionIndex,1);
  assert.equal((await (await call(data)).json()).reason,'rate_limit');
});

test('local WS upgrades reject foreign, malformed and non-HTTP origins before joining', {timeout:8000},async t=>{
  const {spawn}=require('node:child_process'),{once}=require('node:events');
  const child=spawn(process.execPath,[require.resolve('../server/local-server.mjs')],{
    env:{HOST:'127.0.0.1',PORT:'0'},stdio:['ignore','pipe','inherit']
  });
  t.after(()=>child.kill());
  const [line]=await once(child.stdout,'data');
  const port=Number(String(line).match(/127\.0\.0\.1:(\d+)/)[1]);
  const host='127.0.0.1:'+port;
  function handshake(origin){
    return new Promise((resolve,reject)=>{
      const req=http.get({host:'127.0.0.1',port,path:'/ws',headers:{
        Connection:'Upgrade',Upgrade:'websocket','Sec-WebSocket-Version':'13',
        'Sec-WebSocket-Key':'dGhlIHNhbXBsZSBub25jZQ==',...(origin===undefined?{}:{Origin:origin})
      }},res=>{res.resume();resolve(res.statusCode)});
      req.on('upgrade',(res,socket)=>{socket.destroy();resolve(res.statusCode)});
      req.on('error',reject);
    });
  }
  for(const origin of ['https://example.org','http://127.0.0.1:1','null','bad origin','ftp://'+host]){
    assert.equal(await handshake(origin),403,origin);
  }
  for(const origin of [undefined,'http://'+host,'https://'+host])assert.equal(await handshake(origin),101,origin);
});

test('solo veto stays private while thinking and passing, speech follows a committed veto only',async t=>{
  for(const actionIndex of [0,1]){
    const g=create(2,101);
    assert.ok(g.play([g.s.p[0].h.find(c=>c.type==='shuffle').id]));
    let finish,data;
    const h=desk({snapshot:g.snapshot(),fetch:async(url,opts)=>{
      if(url.endsWith('status'))return response({available:true});
      data=JSON.parse(opts.body);
      return new Promise(resolve=>{finish=resolve});
    }});t.after(h.stop);
    await settle();
    const bubble=h.dom.nodes.get('catSpeech');
    assert.equal(data.phase,'reaction');assert.ok(bubble.hidden);
    finish(response({actionIndex,quip:'想洗牌可没那么容易'}));await settle();
    assert.ok(bubble.hidden);
    h.clock.tick(1050);await settle();
    assert.equal(bubble.hidden,actionIndex===0);
    assert.deepEqual(h.read().lastPlay.cards,[actionIndex?'否决':'洗牌']);
    if(actionIndex)assert.equal(bubble.textContent,'想洗牌可没那么容易');
    else assert.doesNotMatch(bubble.textContent,/琢磨中|想洗牌/);
  }
});

test('no veto, silent pass and late veto resolve on the same public beat at every speed',async t=>{
  for(const [rate,beat] of [[.5,2100],[1,1050],[2,275],[4,145]]){
    for(const scenario of ['none','pass','late']){
      const g=create(2,scenario==='none'?126:101);
      assert.ok(g.play([g.s.p[0].h.find(c=>c.type==='shuffle').id]));
      assert.equal(AI.responder(g),scenario==='none'?undefined:1);
      let signal,finish;
      const h=desk({snapshot:g.snapshot(),rate,fetch:async(url,opts)=>{
        if(url.endsWith('status'))return response({available:true});
        signal=opts.signal;
        if(scenario==='pass')return response({actionIndex:0,quip:'悄悄放你一马'});
        return new Promise(resolve=>{finish=resolve});
      }});t.after(h.stop);
      await settle();
      const bubble=h.dom.nodes.get('catSpeech');
      assert.equal(!!signal,scenario!=='none');
      h.clock.tick(beat-1);await settle();
      assert.equal(h.read().phase,'reaction');assert.ok(bubble.hidden);
      if(scenario==='late')assert.equal(signal.aborted,beat>1400);
      h.clock.tick(1);await settle();
      assert.equal(h.read().phase,'turn',rate+'× '+scenario);
      assert.ok(bubble.hidden);
      if(scenario==='late'){
        assert.ok(signal.aborted);
        finish(response({actionIndex:1,quip:'这句不该出现'}));await settle();
        assert.deepEqual(h.read().lastPlay.cards,['洗牌']);assert.ok(bubble.hidden);
      }
    }
  }
});

test('room decisions share the global budget but use distinct room buckets',async()=>{
  let calls=0;
  const ai=createAI({env,request:()=>{calls++;return answer(0)}});
  const data=input();
  for(let i=0;i<25;i++){
    assert.equal((await ai.decide({...data,roundId:'round.'+i},undefined,'room:FULL')).actionIndex,0);
  }
  for(const code of ['FULL','FREE']){
    const room=createRoom(code,{ai,rng:()=>.4});
    const {token}=room.join({name:'玩家'});
    room.configure(token,{maxSeats:2});room.start(token,AI.models[0]);
    room.emote(token,'hurry',()=>{});await settle();
    assert.equal(!!room.snapshotFor(token).state.speech,code==='FREE');
    room.stopAllTimers();
  }
  assert.equal(calls,26);
  for(let i=0;i<9;i++)await ai.decide(data,undefined,'room:FREE');
  assert.equal((await ai.decide(data,undefined,'room:THIRD')).reason,'rate_limit');
  assert.equal(calls,35);
});

test('no model, persona or native picker in the lobby, room or menu markup',()=>{
  const fs=require('node:fs');
  for(const file of ['index.html','table.js']){
    const source=fs.readFileSync(require.resolve('../dist/'+file),'utf8');
    assert.doesNotMatch(source,/<select\b|gpt-|soloBrain|roomBrain|电脑大脑/i);
    if(file==='index.html')for(const id of ['soloAI','roomAI']){
      const tag=source.match(new RegExp('<button[^>]*id="'+id+'"[^>]*>[\\s\\S]*?</button>'))[0];
      assert.match(tag,/class="aiSwitch" role="switch" aria-checked="false" data-act="toggleAI"/);
      assert.match(tag,/AI 大脑/);
    }
    for(const role of AI.personas)assert.ok(!source.includes(role.split('，')[0]));
  }
});
test('solo switch controls the menu and a menu change updates both lobby switches',async t=>{
  const h=desk({snapshot:null,reduced:true,fetch:async()=>response({available:true})});
  t.after(h.stop);await settle();
  const node=id=>h.dom.nodes.get(id);
  function check(on){
    for(const id of ['soloAI','roomAI']){
      assert.equal(node(id).getAttribute('aria-checked'),String(on));
      assert.equal(node(id).disabled,false);
      assert.ok(node(id+'Hint').hidden);
    }
  }
  check(true);h.click(node('soloAI'));check(false);
  assert.equal(h.dom.localStorage.getItem('miao.aiMode'),'rules');
  h.click(node('lobbyStart'));h.clock.tick(3000);h.click(node('menu'));
  const toggle=h.by('paper','toggleAI');
  assert.equal(toggle.getAttribute('aria-pressed'),'false');
  h.click(toggle);check(true);
  assert.equal(h.dom.localStorage.getItem('miao.aiMode'),'ai');
});
test('missing key, offline, HTTP and timeout failures silently run rules with no speech',async t=>{
  for(const status of [
    async()=>response({available:false}),async()=>({ok:false,status:503}),
    async()=>{throw Error()},()=>new Promise(()=>{})
  ]){
    const urls=[];
    const h=desk({snapshot:create(2,2).snapshot(),fetch:url=>{urls.push(url);return status()}});
    t.after(h.stop);h.clock.tick(3000);await settle();
    for(const id of ['soloAI','roomAI']){
      const control=h.dom.nodes.get(id),hint=h.dom.nodes.get(id+'Hint');
      assert.ok(control.disabled);assert.equal(control.getAttribute('aria-checked'),'false');
      assert.ok(!hint.hidden);assert.equal(hint.textContent,'普通电脑');
      h.dom.emit('doc/click',{target:control,detail:0});
    }
    h.click(h.dom.nodes.get('menu'));assert.ok(h.by('paper','toggleAI').disabled);
    assert.doesNotMatch(h.dom.nodes.get('paper').innerHTML,/OpenAI|暂不可用|<select|gpt-/);
    h.click(h.by('paper','close'));h.click(h.by('commands','draw'));
    h.clock.tick(1050);await settle();
    assert.equal(h.read().actorSeat,1);assert.ok(h.dom.nodes.get('catSpeech').hidden);
    assert.deepEqual(urls,['/api/ai-status']);
  }
});
test('saved rules preference wins, stale model choice is ignored on re-enable',async t=>{
  const seen=[];
  const h=desk({snapshot:create(2,2).snapshot(),preferences:{'miao.aiMode':'rules','miao.aiModel':AI.models[2]},
    fetch:async(url,opts)=>{
      if(url.endsWith('status'))return response({available:true});
      seen.push(JSON.parse(opts.body));return response({fallback:true});
    }});
  t.after(h.stop);await settle();
  h.click(h.dom.nodes.get('menu'));
  const toggle=h.by('paper','toggleAI');
  assert.equal(toggle.getAttribute('aria-pressed'),'false');
  h.click(toggle);h.click(h.by('paper','close'));h.click(h.by('commands','draw'));await settle();
  assert.equal(seen[0].model,AI.models[0]);assert.ok(h.dom.nodes.get('catSpeech').hidden);
});
test('server-only relay models keep provider names and send only supported options',async()=>{
  for(const model of ['openai/gpt-6.2-sol','deepseek-chat']){
    let body;
    const api=createAI({env:{...env,OPENAI_AI_MODEL:model},request:(_,opts)=>{
      body=JSON.parse(opts.body);return answer();
    }});
    assert.ok(!api.status().models.includes(model));
    assert.equal((await api.decide({...input(),model})).reason,'model');
    await api.decide(input());
    assert.equal(body.model,model);
    if(model==='openai/gpt-6.2-sol'){
      assert.deepEqual([body.service_tier,body.reasoning_effort,body.max_completion_tokens],['priority','low',160]);
    }else{
      assert.ok(!('service_tier' in body)&&!('reasoning_effort' in body));
    }
  }
});
test('server override is restricted to allowed models and never legitimizes an invalid request',async()=>{
  for(const override of [AI.models[1],'unsupported']){
    const seen=[];
    const api=createAI({env:{...env,OPENAI_AI_MODEL:override},request:(_,opts)=>{
      seen.push(JSON.parse(opts.body).model);return answer();
    }});
    await api.decide(input());
    assert.equal((await api.decide({...input(),model:'invalid'})).reason,'model');
    assert.deepEqual(seen,[override==='unsupported'?AI.models[0]:override]);
  }
});

test('tactical context sees only own peek, last three lines and own turn debt',async()=>{
  const g=create(3,3),s=g.s,history=[];
  s.actor=1;s.due=4;s.attacked=true;
  s.p[0].known=[{type:'attack'}];s.p[0].h=[{type:'target'}];
  s.p[1].known=[{type:'bomb'},null,{type:'skip'},{type:'attack'}];
  for(const text of ['甲','乙','丙','丁'])AI.recordQuip(history,1,text);
  assert.equal(AI.recordQuip(history,1,'乙'),'');
  assert.equal(AI.recordQuip(history,2,'乙'),'乙');
  const data={...input(),...AI.payload(g,1,g.personas[1],AI.choices(g,1,'emote_reply'),'快点',history[1])};
  const other=AI.payload(g,2,g.personas[2],[]);
  assert.deepEqual(other.knownTop,[]);assert.equal(other.myDueTurns,0);assert.equal(other.underAttack,false);
  let context;
  const api=createAI({env,request:(_,opts)=>{
    context=JSON.parse(JSON.parse(opts.body).messages[1].content);
    return response({choices:[{message:{content:JSON.stringify({thought:'私有策略',actionIndex:0,quip:'丁'})}}]});
  }});
  assert.deepEqual(await api.decide(data),{actionIndex:0,quip:''});
  assert.deepEqual(context.knownTop,['炸弹','未知','跳过']);
  assert.deepEqual(context.recentQuips,['乙','丙','丁']);
  assert.equal(context.myDueTurns,4);assert.equal(context.underAttack,true);
  for(const key of ['knownTop','recentQuips','myDueTurns','underAttack'])delete data[key];
  assert.deepEqual(await api.decide(data),{actionIndex:0,quip:'丁'});
  for(const extra of [{knownTop:[null]},{knownTop:['a','b','c','d']},{recentQuips:[1]},{recentQuips:['a','b','c','d']},
    {myDueTurns:21},{myDueTurns:-1},{myDueTurns:1.2},{underAttack:1}]){
    assert.ok((await api.decide({...data,...extra})).fallback);
  }
  for(const name of ['OPEN AI','GPT','Claude'])assert.equal(AI.clean('我是'+name),'');
});
test('only secure or loopback AI endpoints can receive a request',async()=>{
  for(const base of ['https://example.test/v1///','http://localhost:9000','http://127.0.0.1/v1','http://localhost.example.test','http://localhost@evil.test','file:///tmp','invalid']){
    const calls=[];
    const ai=createAI({env:{...env,OPENAI_BASE_URL:base},request:(url,options)=>{
      calls.push(url);assert.equal(options.redirect,'error');return answer();
    }});
    await ai.decide(input());
    assert.deepEqual(calls,/^(https:|http:\/\/localhost:|http:\/\/127\.)/.test(base)?[base.replace(/\/+$/,'')+'/chat/completions']:[]);
  }
});
test('AI starts immediately, plays at 320ms or on later response and remembers speech',async t=>{
  for(const ms of [100,1300]){
    let finish;
    const seen=[];
    const h=desk({snapshot:create(2,126).snapshot(),reduced:true,fetch:async(url,opts)=>{
      if(url.endsWith('status'))return response({available:true});
      seen.push(JSON.parse(opts.body));
      if(seen.length===1)return response({actionIndex:0,quip:'别急呀轮到你了'});
      return new Promise(resolve=>{finish=()=>resolve(response({actionIndex:2,quip:'我可记着呢'}))});
    }});
    t.after(h.stop);await settle();
    h.click(h.dom.nodes.get('faceBtn'));h.click(h.by('faces','emote'));await settle();
    h.click(h.by('commands','draw'));
    assert.deepEqual(seen[1].recentQuips,['别急呀轮到你了']);
    assert.deepEqual(seen[0].tableChat,['你(表情): 就这？']);
    assert.deepEqual(seen[1].tableChat,['你(表情): 就这？',seen[0].seatName+': 别急呀轮到你了']);
    h.clock.tick(ms);await settle();assert.equal(h.read().actorSeat,2);
    finish();await settle();
    assert.equal(h.dom.nodes.get('catSpeech').textContent,'我可记着呢');
    assert.ok(!h.dom.nodes.get('catSpeech').hidden);
    if(ms<320){h.clock.tick(319-ms);await settle();assert.equal(h.read().actorSeat,2);h.clock.tick(1);await settle()}
    assert.deepEqual(h.read().lastPlay.cards,['指定攻击']);
  }
});

function memoryTable(n=4){
  const g=create(n,34),s=g.s;
  const view=i=>AI.payload(g,i,g.personas[i],[]);
  function event(mode,who,previous=null,depth){
    s.event={mode,who,text:'PRIVATE',privateType:'PRIVATE'};
    s.pending=mode==='play'?previous:null;
    AI.remember(s,previous,depth);
  }
  return {s,view,event};
}
test('peek clues come from public resolutions and the very next action only',()=>{
  for(const key of ['skip','attack','target','bottom','shuffle']){
    const {event,view}=memoryTable();
    event(key==='shuffle'?'arranged':'peek',1);
    event('play',1,{key,title:key});
    assert.match(view(2).publicClues[0],/团子刚看顶牌就.*疑似有雷/);
  }
  const {event,view}=memoryTable();
  event('peek',2);event('draw',2);
  assert.deepEqual(view(1).publicClues,['乌龙看完顶牌直接摸了']);
  event('play',2,{key:'attack',title:'攻击'});
  assert.equal(view(1).publicClues.length,1);
  for(let i=0;i<6;i++){event('peek',1);event('draw',1)}
  assert.equal(view(2).publicClues.length,4);assert.equal(view(2).recentEvents.length,6);
});
test('private plant countdown and public elapsed draws distinguish bottom, defuse, exit and shuffle',()=>{
  const {view,event}=memoryTable();
  event('insert',1,null,2);
  assert.equal(view(1).myPlantedBomb,2);
  for(const i of [0,2,3])assert.ok(!('myPlantedBomb' in view(i)));
  event('draw',0,{key:'bottom'});
  assert.equal(view(1).myPlantedBomb,2);assert.match(view(2).publicClues[0],/已过 0 次顶摸/);
  event('draw',2);event('out',3);
  assert.equal(view(1).myPlantedBomb,0);assert.match(view(0).publicClues[0],/已过 2 次顶摸/);
  event('defuse',0);assert.ok(!('myPlantedBomb' in view(1)));
  event('insert',2,null,4);event('arranged',1);
  assert.ok(!('myPlantedBomb' in view(2)));
  event('insert',1,null,5);event('arranged',1);
  assert.ok(!('myPlantedBomb' in view(1)));
  event('insert',1,null,3);event('shuffle',0);
  assert.ok(!('myPlantedBomb' in view(1)));assert.deepEqual(view(2).publicClues,[]);
});
test('real bot insert choices survive replay without sharing depth or recording raw memory',()=>{
  for(let seed=0;seed<500;seed++){
    const g=create(2,seed);g.draw();
    if(g.s.actor!==1||!g.aiChoice(0)||g.s.phase!=='defuse')continue;
    const before=g.snapshot();
    for(const choice of [1,'rules']){
      const d=resume(before);
      assert.ok(choice==='rules'?d.advanceBots():d.aiChoice(choice));
      const depth=AI.payload(d,1,'',[]).myPlantedBomb;
      if(choice===1)assert.equal(depth,1);
      assert.equal(d.s.deck[depth].type,'bomb');
      assert.ok(!('myPlantedBomb' in AI.payload(d,0,'',[])));
      assert.doesNotMatch(d.snapshot(),/aiMemory|plants|planted/i);
      assert.deepEqual(resume(d.snapshot()).s,d.s);
    }
    return;
  }
  assert.fail('no bot bomb among seeds');
});
test('failed public triple flags vulnerability until fresh cards, not a veto or a private transfer',()=>{
  const {event,view,s}=memoryTable();
  const triple={key:'triple',source:1,target:2,wanted:'defuse'};
  event('cancel',1,triple);event('note',1,{...triple,wanted:'nope'});
  assert.equal(view(1).publicPlayers[2].noDefuseSeen,false);
  event('note',1,triple);
  assert.match(view(3).recentEvents[0],/团子向乌龙要泻火落空/);
  assert.match(view(3).publicClues[0],/乌龙.*大概率无泻火/);
  assert.equal(view(1).publicPlayers[2].noDefuseSeen,true);
  s.p[2].defusedCount=2;event('draw',2);
  assert.equal(view(1).publicPlayers[2].defused,2);
  assert.equal(view(1).publicPlayers[2].noDefuseSeen,false);
  assert.deepEqual(view(1).publicClues,[]);
});
test('grudges persist beyond the event window, count counter-vetoes against the last speaker and project only public discard',()=>{
  const {s,event,view}=memoryTable();
  event('steal',2,{source:2,target:1});event('attack',1,{source:2,target:1});
  event('nope',2,{source:1,chain:[2]});event('nope',3,{source:1,chain:[2,3]});
  for(let i=0;i<9;i++)event('draw',0);
  s.discard=['attack','nope','nope','wild','defuse'].map(type=>({type}));
  s.p[0].h=[{type:'PRIVATE'}];s.p[0].known=[{type:'PRIVATE'}];
  s.deck=new Proxy(s.deck,{get(target,key){assert.equal(key,'length');return target.length}});
  const data=view(1);
  assert.deepEqual(data.grudge,[{name:'乌龙',steals:1,attacks:1,nopes:1}]);
  assert.deepEqual(view(2).grudge,[{name:'麻薯',steals:0,attacks:0,nopes:1}]);
  assert.deepEqual(view(3).grudge,[]);
  assert.deepEqual(data.discardCounts,{nope:2,defuse:1,attack:1,skip:0,future:0,alter:0,shuffle:0,reverse:0,swap_tb:0,swap_hand:0,catomic:0});
  assert.doesNotMatch(JSON.stringify(data),/PRIVATE|aiMemory|plants|debts/);
});
test('balanced draws cover all personas and give real bot seats all three groups',()=>{
  const kinds=[[0,7,6],[2,1,5],[4,3,8,9]];
  const seen=new Set();
  const mixed=roles=>{
    assert.equal(new Set(roles).size,roles.length);
    for(const group of kinds)assert.ok(group.some(i=>roles.includes(AI.personas[i])));
  };
  for(let seed=0;seed<60;seed++){
    const roles=create(4,seed).personas.slice(1);mixed(roles);
    for(const role of roles)seen.add(role);
    mixed(AI.assign(3,()=>seed/60));
    mixed(AI.assign(6,()=>seed/60,[3,4,5]).slice(3));
  }
  assert.equal(seen.size,10);
});
test('public chat is chronological and capped independently of per-seat lines',()=>{
  const g=create(4,1),history=[],chat=[];
  for(const [i,text] of [[1,'甲'],[2,'乙'],[3,'丙'],[2,'丁'],[2,'丁']]){
    AI.recordQuip(history,i,text,chat,g.s.p[i].name);
  }
  const data=AI.payload(g,1,'',[],'',history[1],chat);
  assert.deepEqual(data.tableChat,['乌龙: 乙','麻薯: 丙','乌龙: 丁']);
  assert.deepEqual(data.recentQuips,['甲']);
});
test('room bots answer across seats without sending the previous seat’s private speech history',async()=>{
  const seen=[],jobs=[];
  const ai={status:()=>({available:true}),decide:async data=>{
    seen.push(data);return {actionIndex:0,quip:'下一张谁敢摸呀'};
  }};
  const room=createRoom('CHAT',{ai,rng:()=>.4,scheduleTimer:fn=>jobs.push(fn)});
  const {token}=room.join({name:'玩家'});
  room.configure(token,{maxSeats:4});room.start(token,AI.models[0]);
  room.act(token,{action:'draw'});await settle();jobs.shift()();await settle();
  assert.notEqual(seen[0].seatName,seen[1].seatName);
  assert.deepEqual(seen[1].tableChat,[seen[0].seatName+': 下一张谁敢摸呀']);
  assert.deepEqual(seen[1].recentQuips,[]);
});
test('solo restart forgets the last table conversation',async t=>{
  const seen=[];
  const h=desk({snapshot:create(2,2).snapshot(),reduced:true,fetch:async(url,opts)=>{
    if(url.endsWith('status'))return response({available:true});
    seen.push(JSON.parse(opts.body));return response({actionIndex:0,quip:'谁说我不敢摸了'});
  }});
  t.after(h.stop);await settle();
  for(let i=0;i<2;i++){
    h.click(h.dom.nodes.get('faceBtn'));h.click(h.by('faces','emote'));await settle();
    assert.deepEqual(seen[i].tableChat,['你(表情): 就这？']);assert.deepEqual(seen[i].recentQuips,[]);
    if(!i){h.ok('restart',{players:2,confirm:true});h.clock.tick(5000);await settle()}
  }
});
test('decision endpoint bounds deduction inputs, strips unrelated keys and accepts old clients',async t=>{
  let context,calls=0;
  const call=await endpoint(t,createAI({env,request:(_,opts)=>{
    calls++;const body=JSON.parse(opts.body);context=JSON.parse(body.messages[1].content);
    return response({choices:[{message:{content:JSON.stringify({thought:'不应回传',actionIndex:0,quip:'你刚才还嘴硬呢'})}}]});
  }}));
  const debt={name:'团子',steals:1,attacks:0,nopes:2};
  const data={...input(),publicClues:['疑似有雷'],recentEvents:Array(6).fill('摸牌'),tableChat:['团子: 你来呀'],
    discardCounts:{nope:3,secret:'PRIVATE'},grudge:[{...debt,secret:'PRIVATE'}],myPlantedBomb:0};
  data.publicPlayers[0].noDefuseSeen=true;
  assert.deepEqual(await (await call(data)).json(),{actionIndex:0,quip:'你刚才还嘴硬呢'});
  assert.deepEqual(context.grudge,[debt]);assert.deepEqual(context.discardCounts,{nope:3});
  assert.equal(context.myPlantedBomb,0);assert.equal(context.publicPlayers[0].noDefuseSeen,true);
  assert.deepEqual(context.tableChat,data.tableChat);assert.deepEqual(context.publicClues,data.publicClues);
  assert.doesNotMatch(JSON.stringify(context),/PRIVATE/);
  for(const extra of [{publicClues:Array(5).fill('a')},{publicClues:['a'.repeat(129)]},{discardCounts:[]},{discardCounts:null},
    {discardCounts:{skip:-1}},{discardCounts:{attack:151}},{discardCounts:{future:1.5}},{grudge:Array(8).fill(debt)},
    {grudge:[{...debt,nopes:'0'}]},{grudge:[null]},{myPlantedBomb:-1},{myPlantedBomb:151},{myPlantedBomb:'1'},
    {tableChat:[{}]},{tableChat:['a'.repeat(65)]},{tableChat:Array(4).fill('a')},{publicPlayers:[{...data.publicPlayers[0],noDefuseSeen:1}]}]){
    assert.ok((await (await call({...data,...extra})).json()).fallback);
  }
  assert.equal(calls,1);
  const old=input();
  for(const k of ['publicClues','discardCounts','grudge','myPlantedBomb','tableChat'])delete old[k];
  for(const p of old.publicPlayers)delete p.noDefuseSeen;
  assert.equal((await (await call(old)).json()).actionIndex,0);
  assert.equal((await (await call({...old,myPlantedBomb:null})).json()).actionIndex,0);
});

test('only spoken lines advance the six-second table and twelve-second seat clocks',()=>{
  const chat=AI.createChat();
  const say=(i,time,text,key='draw')=>chat.say(i,'猫'+i,key,text,time);
  assert.equal(say(1,0,'第一句'),'第一句');
  for(const key of ['draw','skip','future','alter','shuffle','bottom']){
    assert.equal(say(2,5999,'不该说',key),'');
  }
  assert.equal(say(2,6000,''),'');
  assert.equal(say(2,6000,'路过','pass'),'');
  assert.equal(say(2,6000,'第二句'),'第二句');
  assert.equal(say(1,11999,'太早了'),'');
  assert.equal(say(1,12000,'第一句'),'');
  assert.equal(say(1,12000,'第三句'),'第三句');
  assert.equal(say(1,18000,'还得再等等'),'');
  assert.equal(say(1,23999,'还差一点'),'');
  assert.deepEqual(chat.recentQuips[1],['第一句','第三句']);
  assert.deepEqual(chat.recentQuips[2],['第二句']);
  assert.deepEqual(chat.tableChat,['猫1: 第一句','猫2: 第二句','猫1: 第三句']);
  assert.equal(say(1,24000,'第四句'),'第四句');
  const replies={attack:'轮到你了',target:'就点你了',favor:'借我一张',pair:'拿来吧你',triple:'交出泻火',
    five:'这张归我',nope:'想得倒美',defuse:'吓我一跳',emote_reply:'还敢挑衅我'};
  for(const [key,line] of Object.entries(replies))assert.equal(say(1,24001,line,key),line);
  assert.equal(say(2,30000,'被上句挡住'),'');
  assert.equal(AI.createChat().say(1,'猫1','draw','重新开局',0),'重新开局');
});

test('all accepted stickers share a three-line public window without consuming speech time',()=>{
  const chat=AI.createChat();
  for(const [id,label] of Object.entries(AI.faces)){
    chat.emote('玩家',id);
    assert.equal(chat.tableChat.at(-1),'玩家(表情): '+label);
  }
  chat.emote('无效','unknown');
  assert.equal(chat.tableChat.length,3);
  assert.ok(chat.tableChat.every(line=>line.startsWith('玩家(表情): ')));
  assert.deepEqual(chat.recentQuips,[]);
  assert.equal(chat.say(1,'团子','draw','你可真能闹啊',0),'你可真能闹啊');
});

test('empty model quip keeps the solo bubble hidden while the bot still draws',async t=>{
  const api=createAI({env,request:()=>answer(0,'')});
  assert.deepEqual(await api.decide(input()),{actionIndex:0,quip:''});
  const h=desk({snapshot:create(2,2).snapshot(),reduced:true,fetch:async(url,opts)=>
    response(url.endsWith('status')?{available:true}:await api.decide(JSON.parse(opts.body)))});
  t.after(h.stop);await settle();
  h.click(h.by('commands','draw'));await settle();
  assert.ok(h.dom.nodes.get('catSpeech').hidden);
  h.clock.tick(320);await settle();
  assert.equal(h.read().actorSeat,1);
  assert.ok(h.dom.nodes.get('catSpeech').hidden);
});

test('room keeps stickers during pending decisions and drops muted draws from later requests',async()=>{
  const jobs=[],seen=[];
  let time=0,resolveFirst;
  const ai={status:()=>({available:true}),decide:async data=>{
    seen.push(data);
    if(seen.length===1)return new Promise(resolve=>{resolveFirst=resolve});
    return {actionIndex:0,quip:'第'+seen.length+'句没说出口'};
  }};
  const room=createRoom('PACE',{ai,now:()=>time,rng:()=>.4,scheduleTimer:fn=>jobs.push(fn)});
  const {token}=room.join({name:'玩家'});
  room.configure(token,{maxSeats:4});room.start(token,AI.models[0]);
  room.act(token,{action:'draw'});
  assert.ok(room.emote(token,'mercy',()=>{}));
  assert.equal(room.emote(token,'smug',()=>{}),false);
  assert.equal(seen.length,1);
  resolveFirst({actionIndex:0,quip:'这张我先摸了'});await settle();
  const chat=['玩家(表情): 跪了别打',seen[0].seatName+': 这张我先摸了'];
  for(const n of [1,2]){
    time+=320;jobs.shift()();await settle();
    assert.equal(seen[n].phase,'turn');
    assert.deepEqual(seen[n].tableChat,chat);
    assert.equal(room.snapshotFor(token).state.speech.text,'这张我先摸了');
  }
  time=2600;
  assert.equal(room.snapshotFor(token).state.speech,undefined);
});

test('specific bomb placements never reach the public bubble, chat, or speech cooldown',async()=>{
  const chat=AI.createChat();
  for(const line of ['埋牌顶了','我埋到牌底','埋在第十二层','埋第3张','第2张是雷','第三张，炸弹','雷藏在第二层','第十层有炸弹','雷在第３张','埋在牌<br>顶',
    '第四张我埋了雷','雷就在第六张','我把雷放在第三张','第二层下塞好了','炸弹就在第7张之后','第五张藏好了',
    '放回了牌顶','塞到了牌底','藏在了那张牌顶','我埋好雷了！就在第三张','雷就在第叁张','我放好了！就在牌底']){
    assert.equal(AI.clean(line),'');
    assert.equal(chat.say(1,'团子','defuse',line,0),'');
  }
  for(const line of ['顶上有雷吧','我摸了一张，顶上有雷吧','第叁张','第四张是啥呀','摸了两张。顶上有雷吧','有雷吗？我摸了两张'])assert.equal(AI.clean(line),line);
  assert.deepEqual(chat.tableChat,[]);assert.deepEqual(chat.recentQuips,[]);
  assert.equal(chat.say(1,'团子','draw','顶上怕是有雷吧',1),'顶上怕是有雷吧');
  const api=createAI({env,request:()=>answer(0,'我埋在第3张')});
  assert.deepEqual(await api.decide(input()),{actionIndex:0,quip:''});
});

test('late solo speech survives the next ponder and silent answers until its original expiry',async t=>{
  for(const next of [null,{actionIndex:0,quip:''},{actionIndex:0,quip:'我也来摸一张'},{actionIndex:2,quip:'这下轮到你了'}]){
    const seen=[],replies=[];
    const h=desk({snapshot:create(4,1).snapshot(),reduced:true,fetch:async(url,opts)=>{
      if(url.endsWith('status'))return response({available:true});
      seen.push(JSON.parse(opts.body));
      return new Promise(resolve=>replies.push(data=>resolve(response(data))));
    }});
    t.after(h.stop);await settle();h.click(h.by('commands','draw'));
    h.clock.tick(1300);await settle();
    replies[0]({actionIndex:0,quip:'我先摸一张试试'});await settle();
    const bubble=h.dom.nodes.get('catSpeech');
    const visible=text=>{
      assert.equal(bubble.hidden,false);assert.equal(bubble.classList.contains('waiting'),false);
      assert.equal(bubble.textContent,text);
    };
    visible('我先摸一张试试');
    const chat=[seen[0].seatName+': 我先摸一张试试'];
    assert.deepEqual(seen[1].tableChat,chat);
    h.clock.tick(200);replies[1](next);await settle();
    if(next?.actionIndex===2){
      visible('这下轮到你了');
      h.ok('restart',{players:4,confirm:true});assert.ok(bubble.hidden);
      continue;
    }
    visible('我先摸一张试试');
    h.clock.tick(120);await settle();
    if(next)assert.deepEqual(seen[2].tableChat,chat);
    h.clock.tick(2279);await settle();visible('我先摸一张试试');
    h.clock.tick(1);assert.ok(bubble.hidden);
  }
});

test('new powers enumerate live seats, update grudges and invalidate old bomb positions',()=>{
  const {fixture}=require('./helpers.cjs');
  const cards=['reverse','swap_tb','swap_hand','catomic'];
  const g=fixture([cards,[],['fish'],[]]);g.s.p[3].alive=false;
  const actions=AI.choices(g,0);
  for(const k of cards)assert.ok(actions.some(a=>a.key===k));
  assert.deepEqual(actions.filter(a=>a.key==='swap_hand').map(a=>a.args[1]),[1,2]);
  const {s,event,view}=memoryTable();
  event('peek',1);event('play',1,{key:'reverse',title:'反转'});
  assert.match(view(2).publicClues[0],/疑似有雷/);
  for(const mode of ['catomic','swap_tb']){
    event('insert',2,null,2);event(mode,1);
    assert.equal(view(2).myPlantedBomb,undefined);
    assert.match(view(2).publicClues[0],mode==='catomic'?/聚雷术，牌顶全是炸弹/ : /对调了牌顶和牌底/);
  }
  event('swap_hand',1,{source:1,target:2});
  assert.equal(view(2).grudge[0].steals,1);assert.match(view(2).publicClues[0],/团子与乌龙互换/);
  s.discard=cards.map(type=>({type}));
  for(const k of cards)assert.equal(view(2).discardCounts[k],1);
});

const strategy=()=>response({choices:[{message:{content:JSON.stringify({thought:'先避开危险，再找机会反击',actionIndex:0,quip:'你先来试试手气'})}}]});
test('solo trace projects only bounded decision summaries, rejects cross-site, malformed and room IDs',async t=>{
  let time=0;
  const ai=createAI({env,now:()=>time,request:async()=>{time+=17;return strategy()}});
  const call=await endpoint(t,ai),data=input();
  data.publicPlayers[0].h=['PRIVATE'];data.deck=['SECRET'];
  const res=await call(data),url=new URL('/api/ai-trace',res.url);
  assert.deepEqual(await res.json(),{actionIndex:0,quip:'你先来试试手气'});
  const get=(id,headers={'X-Final-Seats':'10'})=>fetch(url+'?roundId='+encodeURIComponent(id),{headers});
  assert.equal((await get('test',{})).status,404);
  assert.equal((await get('test',{'Sec-Fetch-Site':'cross-site','X-Final-Seats':'10'})).status,403);
  assert.equal((await get('room-test')).status,403);
  for(const bad of ['','a/b','x'.repeat(97)])assert.equal((await get(bad)).status,400);
  const result=await (await get('test')).json();
  assert.deepEqual(result.aiTrace,[{seatName:data.seatName,personaTitle:data.persona.split('，')[0],phase:'turn',
    thought:'先避开危险，再找机会反击',decision:data.legalActions[0].desc,quip:'你先来试试手气',ms:17}]);
  assert.doesNotMatch(JSON.stringify(result),/PRIVATE|SECRET|knownTop|myHand|test-only/);
  for(let i=0;i<100;i++){
    time+=61000;await ai.decide({...data,roundId:'test'+i});
  }
  assert.equal((await get('test')).status,404);
  assert.equal((await get('test99')).status,200);
});

test('online trace is server-only until settlement, clears on rematch and opens in the result sheet',async t=>{
  const jobs=[],file=tempTrace(t),ai=createAI({env:{...env,AI_TRACE_LOG_PATH:file},request:async()=>strategy()});
  const room=createRoom('SHOW',{ai,rng:()=>.4,scheduleTimer:fn=>jobs.push(fn)});
  const {token}=room.join({name:'玩家'});
  room.configure(token,{maxSeats:2});room.start(token,AI.models[0]);
  const view=()=>room.snapshotFor(token).state;
  room.emote(token,'nice',()=>{});await settle();
  for(let i=0;i<150&&view().phase!=='end';i++){
    const s=view();
    assert.ok(!('aiTrace' in s));assert.doesNotMatch(JSON.stringify(s),/先避开危险|personaTitle/);
    if(jobs.length)jobs.shift()();
    else assert.ok(room.act(token,{action:s.phase==='defuse'?'hide':'draw',at:0}).ok);
    await settle();
  }
  const end=view();assert.equal(end.phase,'end');assert.ok(end.aiTrace.length>0);
  assert.equal(end.aiTrace[0].thought,'先避开危险，再找机会反击');
  await ai.flushTraces();
  const outcomes=fs.readFileSync(file,'utf8').trim().split('\n').map(JSON.parse).filter(r=>r.type==='outcome');
  assert.equal(outcomes.length,1);
  assert.deepEqual(outcomes[0].finalOrder,[...end.dead,end.winner]);
  assert.ok(end.aiTrace.every(step=>step.seatName!== '玩家'));
  assert.ok(room.start(token,AI.models[0]).ok);assert.ok(!('aiTrace' in view()));
  room.stopAllTimers();
});

test('solo results fetch the trace on demand without transmitting replay or private hands',async t=>{
  const g=create(2,126),calls=[];
  for(let i=0;i<150&&g.s.phase!=='end';i++){
    if(!g.humanAction())assert.ok(g.aiChoice(0)||g.advanceBots());
    else if(g.s.phase==='defuse')assert.ok(g.insert(0));
    else if(g.s.phase==='reaction')assert.ok(g.react(0,false));
    else assert.ok(g.draw());
  }
  assert.equal(g.s.phase,'end');
  const prefix='miaoyu.game.v2:/',store=new Map([[prefix+'.aiRound','demo'],[prefix+'.trace','demo']]);
  const h=desk({snapshot:g.snapshot(),storage:{getItem:k=>store.get(k),setItem:(k,v)=>store.set(k,v)},fetch:async(url,opts)=>{
    if(url.endsWith('status'))return response({available:true});
    calls.push({url,opts});
    return response({aiTrace:[{seatName:'团子',personaTitle:'记仇怪',thought:'牌顶可疑',phase:'turn',decision:'打出反转',quip:'你先来',ms:40}]});
  }});
  t.after(h.stop);await settle();assert.deepEqual(calls,[]);
  h.click(h.by('paper','aiTrace'));await settle();
  assert.equal(calls.length,1);assert.equal(calls[0].url,'/api/ai-trace?roundId=demo');
  assert.equal(calls[0].opts.body,undefined);
  assert.equal(calls[0].opts.headers['X-Final-Seats'],[...g.s.dead,g.s.winner].join(''));
  assert.match(h.dom.nodes.get('paper').innerHTML,/记仇怪.*牌顶可疑.*打出反转/);
});

const {fixture:comboGame}=require('./helpers.cjs');
const {project}=require('../server/ai-decide.cjs');
const dataset=require('../tools/ai-eval-dataset.json');
const fs=require('node:fs'),path=require('node:path');
function tempTrace(t){
  const dir=fs.mkdtempSync(path.join(require('node:os').tmpdir(),'cat-trace-'));
  t.after(()=>fs.rmSync(dir,{recursive:true,force:true}));
  return path.join(dir,'logs','trace.jsonl');
}
test('combo costs protect defuses, prefer junk over utility, and disclose exact payments',()=>{
  for(const n of [2,3]){
    const g=comboGame([[...Array(n).fill('defuse'),'attack','attack','nope','nope','wild','fish','fish','skip','leaf'],['leaf']]);
    g.s.fiveEnabled=true;
    g.s.discard=['attack','nope','defuse','defuse'].map((type,i)=>({type,id:100+i}));
    const combos=AI.choices(g,0).filter(a=>['pair','triple','five'].includes(a.key));
    assert.equal(combos.length,3);
    for(const a of combos){
      const types=a.args[0].map(id=>g.s.p[0].h.find(c=>c.id===id).type);
      assert.deepEqual(types,{pair:['fish','fish'],triple:['fish','fish','wild'],five:['fish','leaf','wild','skip','attack']}[a.key]);
      assert.ok(a.desc.startsWith('用'+types.length+'张['+types.map(require('../dist/engine.js').name).join('+')+']'));
    }
    assert.match(combos[0].desc,/对子（随机偷1张）/);
    assert.match(combos[1].desc,/三张（点名要泻火）/);
    assert.match(combos[2].desc,/弃牌堆可回收：泻火、否决/);
  }
});
test('nope cannot pay a pair, and can only complete five for emergency defuse recovery',()=>{
  const g=comboGame([['nope','nope','fish','leaf','skip','attack'],['leaf']]);
  g.s.fiveEnabled=true;
  const keys=()=>AI.choices(g,0).map(a=>a.key);
  g.s.discard=[{type:'attack',id:99}];
  assert.ok(!keys().includes('pair')&&!keys().includes('five'));
  g.s.discard[0].type='defuse';assert.ok(keys().includes('five'));
  g.s.p[0].h.push({type:'defuse',id:98});assert.ok(!keys().includes('five'));
});
test('trends depend only on public observations and own hand, knowledge and planted position',()=>{
  const {s,view,event}=memoryTable();
  s.p[0].h=['defuse','defuse','nope','reverse','bottom','attack','future'].map(type=>({type}));
  s.p[1].h=Array(12).fill({type:'fish'});s.p[2].defusedCount=2;s.p[3].alive=false;
  s.deck=Array(20).fill({type:'fish'});
  const trends=()=>view(0).trends;
  assert.deepEqual(trends(),{stage:'early',bombPct:10,myDefuseCount:2,myNopeCount:1,myEscapeCount:3,
    topThreat:'unknown',richestOpponent:s.p[1].name,fragileOpponent:s.p[2].name});
  const before=view(0);
  s.deck[0]={type:'bomb'};s.p[1].h[0]={type:'defuse'};s.p[2].known=[{type:'bomb'}];
  assert.deepEqual(view(0),before);
  s.deck.length=10;assert.equal(trends().stage,'mid');
  s.deck.length=8;assert.equal(trends().stage,'late');
  event('peek',1);event('play',1,{key:'skip',title:'跳过'});
  assert.equal(trends().topThreat,'suspected_bomb');
  event('shuffle',1);assert.equal(trends().topThreat,'unknown');
  event('catomic',1);assert.equal(trends().topThreat,'suspected_bomb');
  s.p[0].known=[{type:'fish'}];assert.equal(trends().topThreat,'known_safe');
  s.p[0].known=[];event('insert',0,null,0);assert.equal(trends().topThreat,'known_bomb');
  event('note',2,{source:2,target:1,key:'triple',wanted:'defuse'});
  assert.equal(trends().fragileOpponent,s.p[1].name);
});
test('all 16 benchmark cases project cleanly, old clients work, malformed trends fail closed',()=>{
  assert.equal(new Set(dataset.map(c=>c.id)).size,16);assert.equal(dataset.length,16);
  for(const {id,input,goodActions,blunderActions} of dataset){
    assert.deepEqual(JSON.parse(JSON.stringify(project(input))),input,id);
    assert.ok(goodActions.length&&blunderActions.length);
    for(const i of [...goodActions,...blunderActions])assert.equal(input.legalActions[i].index,i);
    assert.ok(goodActions.every(i=>!blunderActions.includes(i)));
  }
  const data=input(),{trends,...old}=data;
  assert.ok(project(old));
  for(const bad of [null,{},...Object.entries({stage:'end',bombPct:101,myDefuseCount:-1,myNopeCount:151,
    myEscapeCount:1.5,topThreat:'safe',richestOpponent:'x'.repeat(129),fragileOpponent:4,hands:[]}).map(([k,v])=>({...trends,[k]:v}))]){
    assert.equal(project({...data,trends:bad}),null);
  }
});
test('relay key is optional and fenced model JSON is accepted',async()=>{
  for(const secret of [undefined,'','relay-test']){
    let headers;
    const ai=createAI({env:{...env,OPENAI_RELAY_SHARED_SECRET:secret},request:async(url,opts)=>{
      headers=opts.headers;
      return response({choices:[{message:{content:'```json\n{"actionIndex":0,"quip":""}\n```'}}]});
    }});
    assert.equal((await ai.decide(input())).actionIndex,0);
    assert.equal(headers.Authorization,'Bearer test-only');
    assert.equal(headers['X-Relay-Key'],secret||undefined);
  }
});
test('projected JSONL decisions and deduplicated outcomes join offline, audit detects actual spend only',async t=>{
  const file=tempTrace(t),ai=createAI({env,traceLogPath:file,request:async()=>answer(0)});
  const call=await endpoint(t,ai),data={...input(),...dataset[0].input};
  data.publicPlayers[1].h=['PRIVATE'];data.deck=['PRIVATE'];
  const res=await call(data);await res.json();
  for(let i=0;i<2;i++)assert.equal((await fetch(new URL('/api/ai-trace?roundId=test',res.url),{headers:{'X-Final-Seats':'10'}})).status,200);
  await ai.flushTraces();
  const raw=fs.readFileSync(file,'utf8');
  assert.doesNotMatch(raw,/PRIVATE|test-only|127\.0\.0\.1|Authorization/);
  const rows=raw.trim().split('\n').map(JSON.parse);
  assert.deepEqual(rows.map(r=>r.type),['decision','outcome']);
  assert.deepEqual(rows[1].finalOrder,[1,0]);assert.equal(rows[1].winnerSeat,0);
  for(const decision of ['打出聚雷术炸弹聚顶并免摸一次','埋牌顶','用2张[泻火+泻火]对团子打出对子','用3张[猫+猫+猫]对团子打出三张（点名要泻火）']){
    fs.appendFileSync(file,JSON.stringify({...rows[0],decision,context:{myDueTurns:2}})+'\n');
  }
  const report=JSON.parse(require('node:child_process').execFileSync(process.execPath,
    [require.resolve('../tools/eval-ai-prompt.mjs'),'--audit-traces',file],{env:{}}));
  assert.equal(report.joined,5);assert.equal(report.blunders,4);assert.equal(report.malformed,0);
  fs.truncateSync(file,20*1024*1024);
  await ai.decide(input());await ai.flushTraces();assert.equal(fs.statSync(file).size,20*1024*1024);
});
test('benchmark CLI uses custom prompt, bounded local concurrency and credential-free reports',async t=>{
  const file=tempTrace(t),seen=[];
  fs.mkdirSync(path.dirname(file));fs.writeFileSync(file,'test prompt');
  let active=0,peak=0;
  const server=http.createServer(async(req,res)=>{
    peak=Math.max(peak,++active);
    let body='';for await(const chunk of req)body+=chunk;
    seen.push({headers:req.headers,...JSON.parse(body)});
    await new Promise(resolve=>setTimeout(resolve,10));
    active--;
    res.end(JSON.stringify({choices:[{message:{content:'```json\n{"actionIndex":0,"quip":"relay-secret"}\n```'}}]}));
  });
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));t.after(()=>server.close());
  const run=require('node:util').promisify(require('node:child_process').execFile);
  const {stdout,stderr}=await run(process.execPath,[require.resolve('../tools/eval-ai-prompt.mjs'),
    '--model','mock','--base-url','http://127.0.0.1:'+server.address().port+'/v1','--concurrency','2',
    '--api-key-env','TEST_KEY','--relay-secret-env','TEST_RELAY','--prompt-file',file,'--json-out',file+'.json'],
    {env:{TEST_KEY:'test-key',TEST_RELAY:'relay-secret'}});
  assert.equal(seen.length,16);assert.ok(peak<=2);
  for(const request of seen){
    assert.equal(request.headers.authorization,'Bearer test-key');
    assert.equal(request.headers['x-relay-key'],'relay-secret');
    assert.equal(request.messages[0].content,'test prompt');
  }
  assert.equal(fs.readFileSync(file+'.json','utf8'),stdout);
  assert.doesNotMatch(stdout+stderr,/test-key|relay-secret/);
  const report=JSON.parse(stdout);
  assert.equal(report.errors,0);assert.equal(report.total,16);
  assert.equal(report.good,dataset.filter(c=>c.goodActions.includes(0)).length);
});
