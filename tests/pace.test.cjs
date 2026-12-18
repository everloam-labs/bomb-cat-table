const {desk}=require('./player-helper.cjs');
const {resume}=require('../dist/session.js');
const fs=require('node:fs'),path=require('node:path');
const a=require('node:assert/strict'),test=require('node:test');
test('1x stable header, keyboard explicit opt-in and in-place reaction legality',()=>{
 const h=desk({snapshot:resume(JSON.stringify({v:2,n:2,seed:23,moves:[]})).snapshot(),reduced:true});
 try{
 const pace=h.dom.nodes.get('pace');a.equal(pace.hidden,false);a.match(pace.getAttribute('aria-label'),/1 倍.*2 倍/);
 const before=h.read();h.click(pace);a.match(pace.getAttribute('aria-label'),/2 倍.*4 倍/);
 a.deepEqual(h.read().hand,before.hand);a.deepEqual(h.read().actions,before.actions);
 h.ok('draw');
 a.equal(pace.hidden,false);a.match(h.dom.nodes.get('hintline').textContent,/电脑行动中/);
 const r=h.until(x=>!!x.reaction&&!x.blocked);
 a.ok(r.actions.includes('miao_react'));h.ok('react',{response:'pass'});
 }finally{h.stop()}
});
test('fixed speed entry remains accessible and the bot timer still protects all input gates',()=>{
 const next=fs.readFileSync(path.resolve(__dirname,'../dist/table.js'),'utf8');
 const lines=(source,needle,end)=>{const i=source.indexOf(needle);return source.slice(i,source.indexOf(end,i+needle.length));};
 const timer=lines(next,'function schedule(', 'function applyGate(');
 a.match(timer,/s.phase==='end'\|\|g.humanAction\(\)/);
 a.match(timer,/const pace=botPace\(s,settings\.speed,changed\)/);
 a.match(timer,/const fast=aiEnabled\(\)&&budget>0&&\(s\.phase==='turn'\|\|s\.phase==='defuse'\)/);
 a.match(timer,/after\(Math\.max\(fx\.delay\(\),fast\?Math\.min\(pace,320\):pace\)/);
 a.match(next,/case 'speed':setPace\(nextPace\(settings.speed\)\)/);
 const css=fs.readFileSync(path.resolve(__dirname,'../dist/style.css'),'utf8');
 a.match(css,/#current\.waiting:after\{animation:none/);
 a.match(css,/@media \(max-width:419px\)/);
});
