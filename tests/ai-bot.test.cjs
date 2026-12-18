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
function input(){
  const g=create(2,2);g.draw();
  return {roundId:'test',model:AI.models[0],...AI.payload(g,1,g.personas[1],AI.choices(g,1))};
}
async function endpoint(t,ai){
  const server=http.createServer((req,res)=>ai.handle(req,res,(r,status,data)=>r.writeHead(status).end(JSON.stringify(data))));
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
  t.after(()=>server.close());
  return data=>fetch('http://127.0.0.1:'+server.address().port+'/api/ai-'+(data?'decide':'status'),
    data?{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(data)}:{});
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
test('four Fast model requests use bounded JSON, project only public fields and clean quips',async t=>{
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
    assert.equal(body.model,model);assert.equal(body.max_completion_tokens,70);
    assert.equal(body.response_format.type,'json_object');assert.ok(!('temperature' in body));
    assert.doesNotMatch(JSON.stringify(body),/PRIVATE|roundId|test-only/);
  }
});
test('round 19 and global 36 are stopped before dispatch, sliding window reopens',async()=>{
  let time=0,calls=0;
  const api=createAI({env,now:()=>time,request:async()=>{calls++;return answer()}});
  const data=input();
  for(let i=0;i<18;i++)assert.equal((await api.decide(data)).actionIndex,1);
  assert.equal((await api.decide(data)).reason,'round_budget');
  data.roundId='other';
  for(let i=0;i<17;i++)await api.decide(data);
  assert.equal((await api.decide(data)).reason,'rate_limit');assert.equal(calls,35);
  time=60000;assert.equal((await api.decide(data)).actionIndex,1);
});
test('abort at 1500ms, network failure, malformed JSON and invalid indices fall back',async()=>{
  let aborted=false;
  const request=(_,opts)=>new Promise((_,reject)=>opts.signal.addEventListener('abort',()=>{aborted=true;reject(Error())}));
  const start=Date.now();
  assert.ok((await createAI({env,request}).decide(input())).fallback);
  assert.ok(aborted&&Date.now()-start>=1450);
  for(const bad of [()=>answer(99),()=>answer(-1),()=>answer('1'),()=>response({choices:[{message:{content:'{'}}]}),()=>{throw Error()}]){
    assert.ok((await createAI({env,request:bad}).decide(input())).fallback);
  }
});
test('solo table plays selected targeted attack, displays speech and replays without a model',async t=>{
  const g=create(2,2);let data;
  const h=desk({snapshot:g.snapshot(),preferences:{'miao.aiMode':'ai'},fetch:async(url,opts)=>{
    if(url.endsWith('status'))return response({available:true});
    data=JSON.parse(opts.body);
    return response({actionIndex:2,quip:'你上次偷我的还没还呢'});
  }});t.after(h.stop);
  await settle();h.click(h.by('commands','draw'));
  const bubble=h.dom.nodes.get('catSpeech');
  assert.equal(bubble.textContent,'琢磨中…');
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
  const h=desk({snapshot:create(2,2).snapshot(),preferences:{'miao.aiMode':'ai'},fetch:async(url,opts)=>{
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
  const jobs=[],seen=[];
  const ai={status:()=>({available:true}),decide:async data=>{seen.push(data);return {actionIndex:0,quip:'你倒是先摸一张啊'}}};
  const room=createRoom('CATS',{ai,rng:()=>.4,scheduleTimer:fn=>jobs.push(fn)});
  const {token}=room.join({name:'玩家'});
  room.configure(token,{maxSeats:2});room.start(token,AI.models[0]);
  room.emote(token,'hurry',()=>{});await settle();
  assert.match(seen[0].playerEmote,/快点啊/);assert.equal(seen[0].phase,'emote_reply');
  assert.equal(room.snapshotFor(token).state.speech.seat,1);
  room.act(token,{action:'draw'});await settle();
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
  assert.doesNotMatch(JSON.stringify(data),/PRIVATE|555|seed|known|deck/);
});
test('silent network hang never blocks the local rule turn, even if fetch ignores abort',async t=>{
  const h=desk({snapshot:create(2,2).snapshot(),preferences:{'miao.aiMode':'ai'},fetch:async url=>
    url.endsWith('status')?response({available:true}):new Promise(()=>{})});t.after(h.stop);
  await settle();h.click(h.by('commands','draw'));const initial=h.read().revision;
  h.clock.tick(1501);await settle();
  assert.notEqual(h.read().revision,initial);assert.ok(h.dom.nodes.get('catSpeech').hidden);
});
test('emote reply is speech only and disabling the brain restores the rule controls',async t=>{
  let payload;
  const h=desk({snapshot:create(2,2).snapshot(),preferences:{'miao.aiMode':'ai'},fetch:async(url,opts)=>{
    if(url.endsWith('status'))return response({available:true});
    payload=JSON.parse(opts.body);
    return response({actionIndex:0,quip:'别急呀轮到你了'});
  }});t.after(h.stop);
  await settle();const before=h.read();
  h.click(h.dom.nodes.get('faceBtn'));h.click(h.by('faces','emote'));await settle();
  assert.equal(payload.phase,'emote_reply');assert.ok(Object.values(AI.faces).includes(payload.playerEmote));
  assert.equal(h.dom.nodes.get('catSpeech').textContent,'别急呀轮到你了');
  assert.deepEqual(h.read().hand,before.hand);
  h.dom.emit('doc/change',{target:{dataset:{brain:'mode'},value:'rules'}});
  assert.ok(h.dom.nodes.get('catSpeech').hidden);assert.doesNotMatch(h.dom.nodes.get('soloBrain').innerHTML,/Fast 模型/);
});
