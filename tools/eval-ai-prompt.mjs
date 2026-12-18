#!/usr/bin/env node
import {readFile,writeFile} from 'node:fs/promises';
import {parseArgs} from 'node:util';
import api from '../server/ai-decide.cjs';

function audit(text){
  const results=new Map(),steps=[],flags=[];
  let malformed=0,joined=0;
  for(const line of text.split(/\r?\n/)){
    if(!line.trim())continue;
    try{
      const row=JSON.parse(line);
      if(typeof row.roundId!=='string')throw Error();
      if(row.type==='outcome'&&Array.isArray(row.finalOrder))results.set(row.roundId,row);
      else if(row.type==='decision'&&row.context&&typeof row.decision==='string')steps.push(row);
      else malformed++;
    }catch{malformed++}
  }
  for(const {roundId,seatName,decision,context:c} of steps){
    const outcome=results.get(roundId);
    if(outcome)joined++;
    const flag=reason=>flags.push({roundId,seatName,reason,winnerSeat:outcome?.winnerSeat,finalOrder:outcome?.finalOrder});
    if(/^摸牌/.test(decision)&&(c.trends?.topThreat==='known_bomb'||c.knownTop?.[0]==='炸弹'||c.myPlantedBomb===0))flag('draw_known_bomb');
    if(c.myDueTurns>=2&&/^打出聚雷术/.test(decision))flag('catomic_due2');
    if(c.myDueTurns>=2&&decision==='埋牌顶')flag('plant_top_due2');
    if(/^用[235]张\[[^\]]*泻火/.test(decision))flag('burn_defuse');
  }
  return {decisions:steps.length,outcomes:results.size,joined,malformed,blunders:flags.length,flags};
}

async function benchmark(opts){
  const model=opts.model,url=api.endpoint(opts['base-url']||process.env.OPENAI_BASE_URL||undefined);
  const key=opts['api-key-env']?process.env[opts['api-key-env']]:process.env.OPENAI_PLATFORM_API_KEY||process.env.OPENAI_API_KEY;
  const relay=opts['relay-secret-env']&&process.env[opts['relay-secret-env']];
  const concurrency=Number(opts.concurrency??4);
  if(!model||!url||!key||(opts['relay-secret-env']&&!relay)||!Number.isSafeInteger(concurrency)||concurrency<1)throw Error();
  const family=model.replace(/^openai\//,'');
  const prompt=opts['prompt-file']?await readFile(opts['prompt-file'],'utf8'):api.prompt;
  const cases=JSON.parse(await readFile(opts.dataset||new URL('./ai-eval-dataset.json',import.meta.url),'utf8'));
  const jobs=cases.map(({id,input,category,goodActions,blunderActions})=>{
    const context=api.project(input);
    if(!context||![goodActions,blunderActions].every(xs=>Array.isArray(xs)&&xs.every(i=>Number.isInteger(i)&&context.legalActions[i])))throw Error();
    return {id,category,context,goodActions,blunderActions};
  });
  const results=[];
  let cursor=0;
  async function worker(){
    while(cursor<jobs.length){
      const i=cursor++,{id,category,context,goodActions,blunderActions}=jobs[i],start=Date.now();
      const result=results[i]={id,category,status:'error'};
      try{
        const res=await fetch(url,{method:'POST',redirect:'error',signal:AbortSignal.timeout(30000),
          headers:{Authorization:'Bearer '+key,'Content-Type':'application/json',...(relay?{'X-Relay-Key':relay}:{})},
          body:JSON.stringify({model,response_format:{type:'json_object'},max_completion_tokens:160,
            ...(family.startsWith('gpt-6.')?{reasoning_effort:'low'}:{}),
            ...(!family.startsWith('gpt-6.')&&!family.startsWith('gpt-5.')?{temperature:0.25}:{}),
            messages:[{role:'system',content:prompt},{role:'user',content:JSON.stringify(context)}]})});
        result.http=res.status;
        if(!res.ok)continue;
        const {actionIndex}=api.parseDecision((await res.json()).choices[0].message.content);
        if(!Number.isInteger(actionIndex)||!context.legalActions[actionIndex])continue;
        result.actionIndex=actionIndex;
        result.decision=context.legalActions[actionIndex].desc;
        result.status=goodActions.includes(actionIndex)?'good':blunderActions.includes(actionIndex)?'blunder':'neutral';
      }catch{/* Never echo provider responses or credentials. */}
      finally{result.ms=Date.now()-start}
    }
  }
  await Promise.all(Array.from({length:Math.min(concurrency,jobs.length)},worker));
  const count=status=>results.filter(r=>r.status===status).length;
  return {model,total:jobs.length,good:count('good'),blunders:count('blunder'),errors:count('error'),results};
}

try{
  const names=['dataset','prompt-file','base-url','model','api-key-env','relay-secret-env','concurrency','json-out','audit-traces'];
  const {values:opts}=parseArgs({options:Object.fromEntries(names.map(name=>[name,{type:'string'}]))});
  const report=Object.hasOwn(opts,'audit-traces')?audit(await readFile(opts['audit-traces'],'utf8')):await benchmark(opts);
  const secrets=['OPENAI_PLATFORM_API_KEY','OPENAI_API_KEY','OPENAI_RELAY_SHARED_SECRET',opts['api-key-env'],opts['relay-secret-env']]
    .filter(Boolean).map(name=>process.env[name]).filter(Boolean);
  const output=JSON.stringify(report,(_,value)=>typeof value==='string'
    ?secrets.reduce((text,secret)=>text.replaceAll(secret,'[redacted]'),value):value,2);
  if(opts['json-out'])await writeFile(opts['json-out'],output+'\n');
  console.log(output);
  if(report.errors)process.exitCode=1;
}catch{
  console.error('Check dataset, paths, --model, HTTPS endpoint, credential environment names and --concurrency, or use --audit-traces <file>.');
  process.exitCode=1;
}
