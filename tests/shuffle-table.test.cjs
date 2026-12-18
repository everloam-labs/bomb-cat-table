const fs=require('node:fs'),vm=require('node:vm'),test=require('node:test'),a=require('node:assert/strict');
const {join}=require('node:path');
const mod={exports:require('../dist/motion.js')};
function kit({off=false,fail=0}={}){
 let events={},nodes=[],calls=[];
 const reduced={matches:off,addEventListener(k,fn){events[k]=fn}};
 const x=mod.exports.create({now:()=>0,reduced,back:'<img src="back.svg">',card(){throw Error('Never request a face')},
  layer:{appendChild(e){nodes.push(e)},replaceChildren(){nodes.length=0}},
  host:{createElement(){return {style:{},remove(){nodes.splice(nodes.indexOf(this),1)},animate(keys,d){
   if(calls.length+1===fail)throw Error('WAAPI');
   const item={keys,d,cancelled:false};calls.push(item);return {cancel(){item.cancelled=true}};
  }}}}});
 return {x,nodes,calls,reduced,events};
}
const box={left:45,top:64,width:54,height:75};
test('two strictly face-down packets split, stagger their inner edges, meet and square on stock at every speed',()=>{
 for(const [speed,expected] of [[1,825],[2,475],[4,238]]){
  const {x,nodes,calls}=kit();a.equal(x.mix({},box,speed),expected);a.equal(nodes.length,2);
  a.ok(nodes.every(n=>n.innerHTML==='<img src="back.svg">'));
  a.equal(parseFloat(nodes[0].style.left),box.left);a.equal(parseFloat(nodes[1].style.top),box.top);
  a.match(calls[0].keys[1].transform,/translate3d\(-/);a.doesNotMatch(calls[1].keys[1].transform,/translate3d\(-/);
  a.ok(calls[0].keys[3].offset<calls[1].keys[3].offset);
  for(const c of calls){a.equal(c.keys.at(-2).transform,'translate3d(0px,0px,0) rotate(0deg) scale(1)');a.equal(c.keys.at(-1).opacity,0)}
  a.equal(x.delay(),0); // no shift to game/reaction/selection timing
 }
});
test('optional bot-beat cap, missing layout, reduced motion and resize/background cancellation stay fail-open',()=>{
 const q=kit();a.equal(q.x.mix({},box,2,345),321);q.x.clear();a.equal(q.nodes.length,0);
 a.ok(q.calls.every(c=>c.cancelled));a.equal(q.x.mix({},box,4,150),0);a.equal(q.x.mix({},null,1),0);
 a.equal(q.x.mix({},box,1),825);q.reduced.matches=true;q.events.change();a.equal(q.nodes.length,0);a.equal(q.x.mix({},box,1),0);
 const fail=kit({fail:2});a.equal(fail.x.mix({},box,1),0);a.equal(fail.nodes.length,0);a.ok(fail.calls.every(c=>c.cancelled));
});
