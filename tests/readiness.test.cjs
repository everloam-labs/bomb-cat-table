'use strict';
const a=require('node:assert/strict'),test=require('node:test'),fs=require('node:fs'),vm=require('node:vm'),{join}=require('node:path');
const js=fs.readFileSync(join(__dirname,'../dist/table.js'),'utf8'),css=fs.readFileSync(join(__dirname,'../dist/style.css'),'utf8');
const ready=js.slice(js.indexOf('const artUrl='),js.indexOf('const img='))+js.slice(js.indexOf('const warmArtRefs='),js.indexOf('const avatar='));
function rig({idle=true,withImage=true}={}){
 const images=[],jobs=[];
 class Image {
   constructor(){this.fetchPriority='auto';images.push(this)}
   set src(v){this.url=v}
 }
 const scope={window:idle?{requestIdleCallback(f,options){jobs.push({f,options})}}:{},Image:withImage?Image:undefined,setTimeout(f,delay){jobs.push({f,delay})}};
 vm.createContext(scope);vm.runInContext(ready+';warmCardArt();warmCardArt();',scope);return{scope,images,jobs};
}
test('public warm list fixed 0–16 and 20–23, no active session, one idle task and no prewarm wait',()=>{
 for(const idle of [true,false]){
  const {jobs,images}=rig({idle});a.equal(jobs.length,1);a.equal(images.length,0);
  a.equal(idle?jobs[0].options.timeout:jobs[0].delay,idle?450:0);
  jobs[0].f();a.deepEqual(images.map(x=>x.url),Array.from({length:21},(_,i)=>'art/'+(i<17?i+'.svg':(i+3)+'.svg?v=2')));
  a.ok(images.every(x=>x.fetchPriority==='low'&&x.decoding==='async'));
 }
 a.equal(rig({withImage:false}).jobs.length,0);
 a.doesNotMatch(ready,/\b(?:await|s\.|g\.|fetch\(|setAttribute\('src')/);
});
test('visible art stays in placeholder until connected and fully loaded with a real width',()=>{
 const {scope}=rig(),mark=scope.markFaceArt;
 const states=new Map([['data-face-art','']]);
 const art={tagName:'IMG',isConnected:true,complete:false,naturalWidth:0,hasAttribute:k=>states.has(k),setAttribute(k,v){states.set(k,v)}};
 mark(art);a.equal(states.has('data-art-ready'),false);
 art.complete=true;mark(art);a.equal(states.has('data-art-ready'),false);
 art.naturalWidth=150;art.isConnected=false;mark(art);a.equal(states.has('data-art-ready'),false);
 art.isConnected=true;mark(art);a.equal(states.has('data-art-ready'),true);
 const masked=js.slice(js.indexOf("button('pick','','card awaiting-face'"),js.indexOf("if(freshId){"));
 a.match(masked,/新牌正在翻面/);a.doesNotMatch(masked.split(':\n')[0],/img\(|artWaiting|face-art/);
 a.match(css,/cardArt:not\(\[data-art-ready\]\)\{opacity:0}/);a.match(css,/cardArt\[data-art-ready\]\+\.artWaiting\{display:none}/);
 a.match(js,/addEventListener\('load',ev=>markFaceArt\(ev.target\),true\)/);
});
test('only cards 20–23 get versioned URLs and fall back on load errors',()=>{
 const scope={essentialArt:{},keys:[],icons:{paw:'<path/>'}};
 vm.runInNewContext(js.slice(js.indexOf('const missingArt='),js.indexOf('const warmArtRefs='))+
   js.slice(js.indexOf('function artFailure('),js.indexOf("document.addEventListener('load',ev=>markFaceArt"))+
   'this.img=img;',scope);
 for(const id of [...Array(20).keys(),'back',...Array.from({length:8},(_,i)=>'avatar'+i)])
  a.ok(scope.img(id).includes('src="art/'+id+'.svg"'));
 for(const art of ['20','21','22','23']){
  let src='art/'+art+'.svg?v=2';
  a.ok(scope.img(Number(art)).includes('src="'+src+'"'));
  scope.artFailure({tagName:'IMG',isConnected:true,dataset:{art},getAttribute:()=>src,setAttribute(k,v){a.equal(k,'src');src=v}});
  a.ok(src.startsWith('data:image/svg+xml,'));
  a.ok(scope.img(art).includes('src="'+src+'"'));
 }
});
