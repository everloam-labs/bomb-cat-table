'use strict';
const a=require('node:assert/strict'),test=require('node:test'),fs=require('node:fs'),vm=require('node:vm'),{join}=require('node:path');
const html=fs.readFileSync(join(__dirname,'../dist/index.html'),'utf8');
const table=fs.readFileSync(join(__dirname,'../dist/table.js'),'utf8');
const path='/test-fresh/';
const raw=html.match(/<script>\s*\/\/ Keep the first frame[\s\S]*?<\/script>/)?.[0];
const src=raw?.slice('<script>'.length,-'</script>'.length);
function boot(payload){
 const lobby={hidden:true};let reads=0;
 const scope={location:{pathname:path},sessionStorage:{getItem(k){reads++;a.equal(k,'miaoyu.game.v2:'+path);if(payload instanceof Error)throw payload;return payload}},document:{getElementById:id=>{a.equal(id,'lobby');return lobby}}};
 vm.createContext(scope);vm.runInContext(src,scope);return {lobby,reads};
}
test('first HTML paints true rules but leaves every uninitialized round action disabled',()=>{
 a.ok(boot(null).lobby.hidden===false);a.equal(boot(null).reads,1);
 a.match(html,/<section id="lobby" aria-labelledby="lobbyTitle" hidden>/);
 a.match(html,/<button type="button" class="cta" data-act="begin" id="lobbyStart" disabled>准备中…<\/button>/);
 const seatRow=html.match(/<div id="lobbySeats"[^>]+>(.*?)<\/div>/)[1];
 a.equal((seatRow.match(/ disabled /g)||[]).length,7);
 a.match(html,/摸牌结束回合/);a.match(html,/<details class="lobbyRules">/);
 a.ok(html.indexOf(raw)>html.indexOf('id="lobbyStart"'));
 a.ok(html.indexOf(raw)<html.indexOf('id="arena"'));
 a.match(table,/lobbyStart'\)\.textContent='开始 '[\s\S]*?lobbyStart'\)\.disabled=false/);
});
test('all legacy versions and malformed data defer to real controller, blocked storage exposes fresh shell',()=>{
 for(const ver of [2,3,4])a.equal(boot(JSON.stringify({v:ver,n:4,seed:1,moves:[]})).lobby.hidden,true);
 for(const invalid of ['', '{bad', 'null'])a.equal(boot(invalid).lobby.hidden,true);
 a.equal(boot(new Error('denied')).lobby.hidden,false);
 a.ok(table.includes("if(restored)start(restored.s.n,restored);"));
 a.ok(!src.includes('setItem'));a.ok(!src.includes('JSON.parse'));
});
