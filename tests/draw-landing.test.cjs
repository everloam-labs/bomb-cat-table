const test=require('node:test');
const assert=require('node:assert/strict');
const {create,plan}=require('../dist/motion');
const source={left:104,top:148,width:70,height:106};
const portrait={left:220,top:470,width:68,height:101};
const landscape={left:475,top:166,width:60,height:89};
function setup({off=false,throwOnTarget=false}={}){
 const children=[],calls=[],events={};let clock=0,reveals=0;
 function node(id='element'){return {id,style:{},outerHTML:'',offsetWidth:60,offsetHeight:89,
     animate(keys,timing){
       if(this.id==='target'&&throwOnTarget)throw Error('unsupported');
       const t={el:this,keys,timing,ended:false,cancelled:false};calls.push(t);
       return {finished:{then(cb){t.finish=cb}},cancel(){t.cancelled=true}};
     },remove(){const i=children.indexOf(this);if(i>=0)children.splice(i,1)}
 }}
 const reduced={matches:off,addEventListener(n,fn){events[n]=fn}};
 const host={createElement(){return node('traveller')}};
 const layer={appendChild(el){children.push(el)},replaceChildren(){children.length=0}};
 const fx=create({host,layer,reduced,card:t=>'<img src="secret-face-'+t+'">',back:'<img src="back.svg">',now:()=>clock});
 return {fx,children,calls,target:node('target'),reveal:()=>reveals++,reveals:()=>reveals,
  change(){reduced.matches=true;events.change()},clock(t){clock=t}};
}
const opt={mode:'draw',speed:1,beat:685};
test('portrait and landscape draw are both back-only until hand arrival; no added beat',()=>{
 for (const dest of [portrait,landscape]) for(const speed of [1,2,4]){
  const q=setup(),params={...opt,speed};
  const duration=q.fx.receive({source,dest,target:q.target,onReveal:q.reveal},params);
  const expected=plan({...params,count:1}).end;
  assert.equal(duration,expected);assert.equal(q.fx.delay(),expected+18);
  assert.equal(q.children.length,1);
  assert.equal(q.children[0].innerHTML,'<img src="back.svg">');
  assert.equal(parseFloat(q.children[0].style.left),dest.left+dest.width/2-q.target.offsetWidth/2);
  assert.match(q.calls[0].keys[3].transform,/scaleX\(.075\)/);
  assert.equal(q.calls[1].keys[2].filter,'brightness(1.25)');
  assert.ok(q.calls[1].keys.every(k=>!('opacity' in k)&&!('scale' in k)));
  q.calls[0].finish();q.calls[1].finish();q.calls[1].finish();
  assert.equal(q.children.length,0);assert.equal(q.reveals(),1);
  q.clock(expected+18);assert.equal(q.fx.delay(),0);
 }
});
test('bottom cue is anchored at the lower lip without injecting a face',()=>{
 const q=setup();
 q.fx.receive({source,dest:portrait,target:q.target,onReveal:q.reveal,fromBottom:true},opt);
 assert.ok(q.fx.bottomOrigin(source).top>source.top);
 assert.equal(q.children.filter(n=>n.innerHTML==='<b>牌底</b>').length,1);
 assert.equal(q.children.filter(n=>n.innerHTML.includes('secret-face')).length,0);
 q.fx.clear('cue');assert.equal(q.children.length,1);
 q.fx.clear('draw-reveal');assert.equal(q.children.length,0);assert.equal(q.reveals(),1);
});
test('missing box or target, disabled animation, and reduced motion fail open',()=>{
 for (const [env,params] of [[{off:true},{}],[{throwOnTarget:true},{}],[{},{dest:{...portrait,width:0}}],[{},{target:null}],[{},{source:{...source,top:NaN}}]]){
  const q=setup(env);
  assert.equal(q.fx.receive({source,dest:portrait,target:q.target,onReveal:q.reveal,...params},opt),0);
  assert.equal(q.children.length,0);assert.equal(q.reveals(),0);assert.equal(q.fx.delay(),0);
 }
 const q=setup();q.fx.receive({source,dest:portrait,target:q.target,onReveal:q.reveal},opt);
 q.change();assert.equal(q.children.length,0);assert.equal(q.reveals(),1);assert.equal(q.fx.delay(),0);
});
test('quench symbol is solitary, below header and entirely to the left at its peak',()=>{
 for (const speed of [1,2,4]){
   const q=setup(),pile={left:175,top:100,height:103,width:71};
   q.fx.flourish({mode:'defuse',speed,beat:1030/speed,title:'泻火',pile,topOfMessage:300,bottomOfLabel:235});
   const [wet]=q.children;
   assert.equal(q.children.length,1);assert.match(wet.className,/quench-mark/);
   assert.ok(parseFloat(wet.style.left)+parseFloat(wet.style.width)<pile.left);
   assert.ok(parseFloat(wet.style.top)>pile.top);
   assert.equal(q.fx.delay(),0);
   q.fx.clear('cue');assert.equal(q.children.length,0);
 }
});
