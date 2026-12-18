/* Player tools, local to this page. Only a player's rendered view crosses
 * this boundary. No seed, engine, opponent cards, raw records or storage handle. */
(function(root){
'use strict';
const rev={type:'string',minLength:1,maxLength:128,description:'最近一次读到的 revision。每次改变后要使用新的值。'};
const slot={type:'string',pattern:'^h[1-9][0-9]{0,2}$',description:'按手牌显示顺序的槽位，例如 h1。'};
const options=xs=>({type:'string',enum:xs});
const int=(a,b)=>({type:'integer',minimum:a,maximum:b});
const list=(items,min=0,max=3)=>({type:'array',items,minItems:min,maxItems:max,uniqueItems:true});
function schema(name,description,props={},needs=[]){
  const read=name==='read_table';
  return {name:'miao_'+name,description,inputSchema:{type:'object',properties:read?{}:{revision:rev,...props},
      required:read?[]:['revision',...needs],additionalProperties:false},annotations:{readOnlyHint:read}};
}
const specs=[
  schema('read_table','只读当前喵局玩家视角：自己的手牌和说明、桌面、最近五条玩家可见动态、actions 和最新 revision。翻牌中或 blocked 时稍后再读。只有在相应牌面打开时才显示已获准看的牌顶。'),
  schema('select','仅选牌，不出牌。用手牌槽位完整替换已选项，[] 全部放下。同名可组对子或三张，新局也可选择五张不同牌名。',{cards:list(slot,0,5)},['cards']),
  schema('play','正式打出当前选牌一次。需要指定对象时必须传 targets 中的数字席号作为 targetSeat；用 opponents[].seat 查对手名；三张还要传可选的 requestName。不是打开选择面板。',{targetSeat:int(2,8),requestName:{type:'string',minLength:1,maxLength:16}}),
  schema('take_discard','五种牌通过否决后，从当前公开且可取回的弃牌槽位拿回一张。动作只执行一次。',{slot:{type:'string',pattern:'^d[1-9][0-9]?$'}},['slot']),
  schema('draw','从牌顶实际摸一张，结束一个回合，遇险会自动消耗泻火或出局。不要用来查询下一张。'),
  schema('react','回应当前可拦截行动：pass 放行，stop 打一张否决牌，亦可反制上一张否决牌。',{response:options(['pass','stop'])},['response']),
  schema('give','响应对方索要：实际交出你已选的一张手牌。'),
  schema('reorder','仅在重排窗口中，按你选择的次序提交所有展示牌的槽位。第一张会成为牌顶。',{order:list(options(['p1','p2','p3']),1)},['order']),
  schema('hide','仅在自己成功泻火后，把炸弹藏回牌库并完成本次摸牌。position 从 1 开始，1=牌顶，placement.max=牌底。',{position:int(1,118)},['position']),
  schema('panel','只打开或关闭玩家界面，不出牌。detail 要传自己手牌的 slot；memory 查看已知牌，order 打开重排，placement 打开藏牌位置，cancelTarget 返回选牌，close 关闭当前对话框。',{mode:options(['close','memory','order','placement','detail','cancelTarget','reclaim']),slot},['mode']),
  schema('restart','结束并替换整局游戏。只有本人明确要求重新开局，才可以传总人数 2–8 和 confirm:true；不会保留旧牌局。',{players:int(2,8),confirm:{type:'boolean',const:true}},['players','confirm'])
];
const owns=(x,key)=>Object.prototype.hasOwnProperty.call(x,key);
// The schema advertises the contract. Validate at runtime as well, including
// unknown keys, duplicates, sparse arrays, numeric strings and inherited data.
function valid(s,x){
  if(s.type==='string')return typeof x==='string'&&x.length>=(s.minLength||0)&&
    x.length<=(s.maxLength||128)&&(!s.enum||s.enum.includes(x))&&(!s.pattern||new RegExp(s.pattern).test(x));
  if(s.type==='integer')return Number.isInteger(x)&&x>=s.minimum&&x<=s.maximum;
  if(s.type==='boolean')return x===s.const;
  if(s.type==='array'){
    if(!Array.isArray(x)||x.length>s.maxItems||x.length<s.minItems||Reflect.ownKeys(x).length!==x.length+1)return false;
    const seen=new Set();
    for(let i=0;i<x.length;i++){
      const d=Object.getOwnPropertyDescriptor(x,i);
      if(!d||!owns(d,'value')||!valid(s.items,d.value)||seen.has(d.value))return false;
      seen.add(d.value);
    }
    return true;
  }
  if(!x||typeof x!=='object'||Array.isArray(x))return false;
  const p=Object.getPrototypeOf(x);
  if(p&&Object.getPrototypeOf(p)!==null)return false;
  if(s.required.some(k=>!owns(x,k)))return false;
  return Reflect.ownKeys(x).every(k=>{
    const d=Object.getOwnPropertyDescriptor(x,k);
    return typeof k==='string'&&owns(s.properties,k)&&d?.enumerable&&owns(d,'value')&&valid(s.properties[k],d.value);
  });
}
const errors={
  invalid:'参数不符合牌桌要求，请按当前手牌、目标及操作范围重新选择。',
  unavailable:'当前不是这一步，请重新读取牌桌的 actions 和 panels。',
  no_change:'已是这个选择，没有重复执行。',
  stale:'牌桌已变化。请重新读取，不要自动重试之前的动作。',
  busy:'牌桌暂未开放这项操作。请等待换手、动画或玩家松手后再读。',
  inactive:'当前页面已离开，请回到牌桌再读。'
};
const fail=code=>({ok:false,error:{code,message:errors[code]}});
function mount({doc,host,view,dispatch}){
  let life=null,generation=0,tokenSeq=0,session,revision,lastRound,lastChange,lastBlock;
  function token(){
    let text;
    try{text=root.crypto.randomUUID()}catch{text=Date.now().toString(36)+'-'+Math.random().toString(36).slice(2)}
    return text+'-'+(++tokenSeq).toString(36);
  }
  function read(){
    const {round,change,board}=view();
    if(round!==lastRound){session=token();lastRound=round;revision=null}
    if(!revision||lastChange!==change||lastBlock!==board.blocked){
      revision=token();lastChange=change;lastBlock=board.blocked;
    }
    return {ok:true,protocol:'miao/1',session,revision,...board};
  }
  function invoke(spec,input,epoch){
    if(epoch!==generation||!life||life.signal.aborted)return fail('inactive');
    try{
      if(!valid(spec.inputSchema,input))return fail('invalid');
      const before=read();
      if(spec.name==='miao_read_table')return before;
      if(before.revision!==input.revision)return fail('stale');
      if(!before.actions.includes(spec.name))return fail(before.blocked?'busy':'unavailable');
      // A move is synchronous. There is never an await between validation,
      // changing the real table and returning the newly rendered player view.
      const error=dispatch(spec.name,input,before);
      if(error)return fail(owns(errors,error)?error:'unavailable');
      const after=read();
      return after.revision===before.revision?fail('no_change'):after;
    }catch{return fail('invalid')}
  }
  function detach(){
    generation++;life?.abort();life=null;revision=null;
  }
  function attach(){
    if(life)return;
    let registry;
    try{
      if(host.top&&host.top!==host)return;
      registry=typeof doc.modelContext?.registerTool==='function'?doc.modelContext:host.navigator?.modelContext;
      if(typeof registry?.registerTool!=='function'||typeof AbortController!=='function')return;
      life=new AbortController();
    }catch{return}
    const epoch=++generation;
    // A blocked or partially supported browser API must not affect play.
    const onError=()=>{if(epoch===generation)detach()};
    for(const spec of specs){
      try{
        const tool={...JSON.parse(JSON.stringify(spec)),execute:input=>invoke(spec,input,epoch)};
        void Promise.resolve(registry.registerTool(tool,{signal:life.signal})).catch(onError);
      }catch{onError();break}
    }
  }
  host.addEventListener('pagehide',detach);host.addEventListener('pageshow',attach);
  attach();
  return detach;
}
const api=Object.freeze({mount});
if(typeof module!=='undefined')module.exports=api;else root.MiaoExperience=api;
})(globalThis);

