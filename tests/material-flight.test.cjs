'use strict';
const assert=require('node:assert/strict'),test=require('node:test'),path=require('node:path'),fs=require('node:fs');
const {create,plan}=require('../dist/motion');
function setup({fail=false}={}){
 const players=[],pieces=[],listeners={};
 const style={getPropertyValue(k){return k==='--tilt'?'-10deg':''}};
 const host={createElement(){return {style:{},animate(k,o){if(fail)throw Error('no animation');const rec={label:this.className,keys:k,options:o,cancel:false};players.push(rec);return {cancel(){rec.cancel=true}}},remove(){const i=pieces.indexOf(this);if(i>=0)pieces.splice(i,1)}}}};
 const reduced={matches:false,addEventListener(k,v){listeners[k]=v}};
 const layer={appendChild(e){pieces.push(e)},replaceChildren(){pieces.length=0}};
 const fx=create({host,layer,reduced,card:t=>t,back:'[back]',now:()=>0});
 const item={type:'shuffle',source:{left:510,top:360,width:64,height:94},target:{style,offsetWidth:90,offsetHeight:130,animate(k,o){players.push({label:'seated',keys:k,options:o})}},dest:{left:180,top:90,width:92,height:136},angle:-7};
 return {fx,item,players,pieces,reduced,listeners};
}

test('ordinary flight banks into exactly one contact, then seats flat in its original duration',()=>{
 const h=setup(),params={mode:'play',speed:1,beat:550},items=[h.item,h.item,h.item];
 try{
   const thePlan=plan({...params,count:3});
   assert.equal(h.fx.fly(items,params),thePlan.end);
   const moving=h.players.filter(p=>p.label!=='seated'),settled=h.players.filter(p=>p.label==='seated');
   assert.equal(moving.length,3);assert.equal(settled.length,3);
   for(let i=0;i<items.length;i++){
     const {keys,options}=moving[i];const slot=settled[i];
     assert.equal(options.duration,299);assert.equal(options.delay,thePlan.times[i].delay);
     assert.deepEqual(keys.map(k=>k.offset),[0,.69,.84,.94,1]);
     assert.match(keys[1].transform,/rotate\(-2deg\) scale\(1\.025\)/);
     assert.match(keys[2].transform,/^translate3d\(0px,0px,0\) rotate\(-10deg\) scale\(1\) scaleY\(\.986\)$/);
     assert.equal(keys[3].transform,keys[4].transform);assert.match(keys[4].transform,/^translate3d\(0px,0px,0\)/);
     assert.ok(keys[2].opacity>keys[3].opacity&&keys[3].opacity>keys[4].opacity);
     assert.equal(slot.keys[1].offset,.81);assert.equal(slot.keys.at(-1).opacity,1);
   }
   assert.equal(h.fx.delay(),thePlan.end+18);
 }finally{h.fx.clear()}
});

test('4×, 泻火 and backs retain the settled baseline; reduced, hidden clear, and WAAPI failure never trap a card',()=>{
 for(const [mode,speed,withFace] of [['play',4,true],['defuse',1,true],['draw',1,false],['deal',1,false]]){
  const h=setup(),params={mode,speed,beat:550};
  try{
    const item={...h.item,type:withFace?h.item.type:null};
    assert.equal(h.fx.fly([item],params),plan({...params,count:1}).end);
    assert.deepEqual(h.players[0].keys.map(k=>k.offset),[0,.48,.91,1]);
    h.reduced.matches=true;h.listeners.change();assert.equal(h.pieces.length,0);assert.equal(h.fx.delay(),0);
    assert.equal(h.fx.fly([item],params),0);
    h.reduced.matches=false;h.fx.fly([item],params);h.fx.clear();assert.equal(h.pieces.length,0);
  }finally{h.fx.clear()}
 }
 const h=setup({fail:true});
 try{assert.equal(h.fx.fly([h.item],{mode:'play'}),299);assert.equal(h.pieces.length,0)}finally{h.fx.clear()}
});

