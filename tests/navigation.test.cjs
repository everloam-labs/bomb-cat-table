const test=require('node:test');
const assert=require('node:assert/strict');
const {create}=require('../dist/navigation.js');
function fake(embedded=false){
  let index=1,listener,open=false,closes=0,backCalls=0;
  const stack=[{previous:true},{page:true}];
  const host={history:{get state(){return stack[index]},
    pushState(state){index++;stack.splice(index);stack[index]=state},back(){backCalls++}},
    addEventListener(t,fn){if(t==='popstate')listener=fn}};
  host.top=embedded?{}:host;
  const nav=create({host,opened:()=>open,onBack:()=>{open=false;closes++}});
  return {open:()=>{open=true;nav.push()},close:()=>{open=false;nav.release()},
    flush:()=>{if(index>0){index--;listener?.({state:stack[index]})}},state:()=>[index,open,closes,backCalls]};
}
test('opening, choosing and re-choosing use only one back step; native back closes without leaving table',()=>{
  const n=fake();n.open();n.open();n.open();assert.deepEqual(n.state(),[2,true,0,0]);
  n.flush();assert.deepEqual(n.state(),[1,false,1,0]);
  n.flush();assert.deepEqual(n.state(),[0,false,1,0]);
});
test('manual close, immediate re-open and later popstate cannot close a new modal',()=>{
  const n=fake();n.open();n.close();n.open();n.flush();assert.deepEqual(n.state(),[2,true,0,1]);
  n.close();n.flush();assert.deepEqual(n.state(),[1,false,0,2]);
});
test('embedded previews never manipulate the embedding application navigation',()=>{
  const n=fake(true);n.open();assert.deepEqual(n.state(),[1,true,0,0]);
  n.close();assert.deepEqual(n.state(),[1,false,0,0]);
});
