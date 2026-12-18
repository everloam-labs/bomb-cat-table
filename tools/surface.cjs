/* Non-shipping JS adapter. It supplies a minimal passive document and the
 * registration surface; all gameplay, validation, timing and rendering code
 * comes directly from the ordinary deferred scripts in dist/index.html.
 * This is not a browser, layout engine, screenshot tool or phone benchmark. */
'use strict';
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const crypto=require('node:crypto');
const base=path.resolve(__dirname,'../dist');
const own=(o,k)=>Object.prototype.hasOwnProperty.call(o,k);
const clean=x=>JSON.parse(JSON.stringify(x));
function surface({snapshot,storage,preferences={},reduced=true,animate=true,rate,registration='ok',clock,gesture=false,observe}={}){
  const handles=new Set(),registry=new Map(),nodes=new Map(),events=new Map(),frames=[];
  const current=clock||{setTimeout,clearTimeout,now:()=>performance.now()};
  const later=(fn,ms=0)=>{const id=current.setTimeout(()=>{handles.delete(id);fn()},ms);handles.add(id);return id};
  const clear=id=>{handles.delete(id);current.clearTimeout(id)};
  const register=(e,fn)=>{if(!events.has(e))events.set(e,[]);events.get(e).push(fn)};
  function emit(e,data={}){
    const event={target:null,detail:0,preventDefault(){this.defaultPrevented=true},stopPropagation(){this.stopped=true},
      stopImmediatePropagation(){this.stopped=true},...data};
    for(const fn of events.get(e)||[]){if(event.stopped)break;fn(event)}
    return event;
  }
  const doc={
    hidden:false,activeElement:null,addEventListener:(type,fn)=>register('doc/'+type,fn),
    getElementById:id=>nodes.get(id)||null,createElement:type=>element('',type),querySelectorAll:()=>[]
  };
  function element(id='',tag='div',parent=null){
    const attributes={},classes=new Set(),style={setProperty(k,v){this[k]=v}};
    let html='',text='',open=false;
    const el={
      id,tagName:tag.toUpperCase(),dataset:{},parentElement:parent,style,children:[],isConnected:true,
      ownerDocument:doc,
      disabled:false,hidden:false,scrollLeft:0,scrollTop:0,clientWidth:390,scrollWidth:390,
      offsetWidth:98,offsetHeight:140,
      get firstElementChild(){return this.children[0]||null},
      get open(){return open},
      get className(){return [...classes].join(' ')},
      set className(v){classes.clear();v.trim().split(/\s+/).filter(Boolean).forEach(k=>classes.add(k))},
      classList:{contains:k=>classes.has(k),add:(...ks)=>ks.forEach(k=>classes.add(k)),remove:(...ks)=>ks.forEach(k=>classes.delete(k)),
        toggle(k,v=!classes.has(k)){if(v)classes.add(k);else classes.delete(k);return !!v}},
      setAttribute(k,v){attributes[k]=String(v);if(k==='class')this.className=v;if(k==='id'){this.id=v;nodes.set(v,this)}
        if(k.startsWith('data-'))this.dataset[k.slice(5)]=String(v)},
      getAttribute(k){return own(attributes,k)?attributes[k]:null},
      removeAttribute(k){delete attributes[k];if(k.startsWith('data-'))delete this.dataset[k.slice(5)]},
      showModal(){open=true;this.prev=doc.activeElement;nodes.get('paper')?.firstElementChild?.focus()},
      close(){open=false;if(this.prev?.isConnected)this.prev.focus();else doc.activeElement=null},
      insertAdjacentHTML(where,code){if(code.includes('choice')){const c=element('','span',this);c.className='choice';this.children.push(c)}},
      addEventListener(type,fn){register(this.id+'/'+type,fn)},
      focus(){if(this.isConnected&&!this.disabled)doc.activeElement=this},
      matches(sel){
        if(sel.startsWith('#'))return this.id===sel.slice(1);
        if(sel.startsWith('.'))return classes.has(sel.slice(1));
        const key=sel.match(/^\[data-([\w-]+)(?:="([^"]*)")?\]$/);
        if(key)return own(this.dataset,key[1])&&(key[2]===undefined||this.dataset[key[1]]===key[2]);
        return this.tagName===sel.toUpperCase();
      },
      closest(sel){return this.matches(sel)?this:this.parentElement?.closest(sel)||null},
      contains(child){for(let n=child;n;n=n.parentElement)if(n===this)return true;return false},
      querySelectorAll(sel){return this.children.filter(c=>c.matches(sel))},
      querySelector(sel){return this.querySelectorAll(sel)[0]||null},
      appendChild(c){this.children.push(c);c.parentElement=this;c.isConnected=true;return c},
      append(...cs){cs.forEach(c=>this.appendChild(c))},
      cloneNode(deep){
        const clone=element('',tag);clone.className=this.className;
        clone.offsetWidth=this.offsetWidth;clone.offsetHeight=this.offsetHeight;
        for(const [k,v] of Object.entries(attributes))if(k!=='id')clone.setAttribute(k,v);
        for(const [k,v] of Object.entries(style))if(typeof v!=='function')clone.style[k]=v;
        if(deep)this.children.forEach(c=>clone.appendChild(c.cloneNode(true)));
        return clone;
      },
      setPointerCapture(pid){this.pointerCapture=pid},
      hasPointerCapture(pid){return this.pointerCapture===pid},
      releasePointerCapture(pid){if(this.hasPointerCapture(pid))this.pointerCapture=null},
      replaceChildren(...cs){for(const c of [...this.children])c.remove();cs.forEach(c=>this.appendChild(c))},
      remove(){if(!this.isConnected)return;this.isConnected=false;if(this.id&&nodes.get(this.id)===this)nodes.delete(this.id);
        if(doc.activeElement===this)doc.activeElement=null;
        const list=this.parentElement?.children,i=list?.indexOf(this);if(i>=0)list.splice(i,1)},
      get offsetLeft(){return parseFloat(this.style['--x'])||0},
      getBoundingClientRect(){
        function area(left,top,width,height){return {top,bottom:top+height,left,right:left+width,width,height}}
        const landscape=gesture==='landscape';
        if(this.id==='stage'&&landscape)return area(8,120,350,211);
        if(this.classList.contains('miao-drop-zone'))return landscape?area(16,125,334,201):area(8,180,374,235);
        if(this.classList.contains('miao-drag-ghost')){
          const m=this.style.transform?.match(/translate3d\((-?[\d.]+)px,(-?[\d.]+)px/);
          return area(Number(m?.[1]),Number(m?.[2]),parseFloat(this.style.width),parseFloat(this.style.height));
        }
        if(this.id==='scrollHand'&&gesture) return landscape?area(365,328,469,61):area(0,451,390,180);
        const rail=landscape&&(this.id==='hand'||this.parentElement?.id==='hand');
        return area(this.offsetLeft+(rail?365:0),rail?342:480,this.offsetWidth,this.offsetHeight);
      },
      scrollTo(o){this.scrollLeft=o.left},
      get textContent(){return text},
      set textContent(x){this.replaceChildren();text=String(x);html=text},
      get innerHTML(){return html},
      set innerHTML(raw){
        this.replaceChildren();html=String(raw);text=html.replace(/<[^>]*>/g,'');
        // Parse only the controls required by the real renderer. Nothing is
        // executed; test inputs are never used as HTML or source code.
        if(this.id==='opponents'){
          for(const m of html.matchAll(/id="(seat\d+)"/g)){
            const n=element(m[1],'div',this);this.children.push(n);
            const portrait=element('','span',n);portrait.className='portrait';n.children.push(portrait);
          }
        }
        if(this.id==='self')this.children.push(element('','img',this));
        if(!['hand','centerPlay','lobbySeats','commands','targetTrack','paper','hintline'].includes(this.id))return;
        for(const tag of html.matchAll(/<(button|input|p)\b([^>]*)>/g)){
          const child=element('',tag[1],this);child.disabled=/\sdisabled\b/.test(tag[2]);
          for(const kv of tag[2].matchAll(/([\w-]+)="([^"]*)"/g))child.setAttribute(kv[1],kv[2]);
          this.children.push(child);
        }
      },
      animate(keys,timing){
        const f={at:current.now(),element:this.className,delay:timing.delay||0,duration:timing.duration,done:false};
        frames.push(f);if(frames.length>180)frames.shift();
        let resolve,reject;
        const handle=later(()=>{f.done=true;resolve?.()},f.delay+f.duration);
        return {finished:{then(ok,no){resolve=ok;reject=no}},cancel(){clear(handle);f.cancelled=true;reject?.()}};
      }
    };
    if(!animate)delete el.animate;
    if(id)nodes.set(id,el);return el;
  }
  const read=file=>fs.readFileSync(path.join(base,file),'utf8');
  const page=read('index.html');
  for(const m of page.matchAll(/<([a-z]+)\b([^>]+?)\bid="([^"]+)"([^>]*)>/g)){
    const el=element(m[3],m[1]);
    const attr=m[2]+m[4];if(attr.includes(' hidden'))el.hidden=true;
    for(const p of attr.matchAll(/(data-\w+)="([^"]*)"/g))el.setAttribute(p[1],p[2]);
  }
  nodes.get('sheet').appendChild(nodes.get('paper'));
  if(gesture)nodes.get('scrollHand').appendChild(nodes.get('hand'));
  doc.body=element('body','body');
  const host={addEventListener:(type,fn)=>register('win/'+type,fn),
    requestAnimationFrame:fn=>later(fn,16),cancelAnimationFrame:clear,
    setTimeout:later,clearTimeout:clear,performance:{now:()=>current.now()}};
  if(gesture)doc.defaultView=host;
  host.top=host;
  if(registration!=='unsupported')doc.modelContext={
    registerTool(tool,{signal}){
      if(registration==='throw')throw Error('unsupported');
      if(registration==='reject')return Promise.reject(Error('unavailable'));
      if(registry.has(tool.name))throw Error('duplicate tool');
      registry.set(tool.name,tool);signal.addEventListener('abort',()=>registry.delete(tool.name),{once:true});
    }
  };
  const mem=initial=>{const data=new Map(Object.entries(initial||{}));return {
    getItem:k=>data.get(k)??null,setItem:(k,v)=>data.set(k,String(v)),removeItem:k=>data.delete(k)}};
  const sessionStorage=storage||mem();if(snapshot)sessionStorage.setItem('miaoyu.game.v2:/',snapshot);
  const localStorage=mem(preferences);if(rate)localStorage.setItem('miaoyu.3.speedChoiceR11',rate);
  const context=vm.createContext({window:host,document:doc,performance:{now:()=>current.now()},crypto:crypto.webcrypto,
    AbortController,matchMedia:()=>({matches:reduced,addEventListener(){}}),setTimeout:later,clearTimeout:clear,
    sessionStorage,localStorage,location:{pathname:'/'}
  },{codeGeneration:{strings:false,wasm:false}});
  for(const m of page.matchAll(/<script defer src="([\w-]+\.js)"><\/script>/g)){
    new vm.Script(read(m[1]),{filename:m[1]}).runInContext(context);
  }
  // Non-production test instrumentation observes only the rendered document,
  // the same registry the browser would see, and UI animation callbacks.
  observe?.({emit,doc,nodes,frames,registry});
  return Object.freeze({
    list(){return [...registry.values()].map(t=>clean({name:t.name,description:t.description,inputSchema:t.inputSchema}))},
    call(name,input){
      if(!registry.has(name))return {ok:false,error:{code:'unavailable',message:'没有这个玩家工具。'}};
      return clean(registry.get(name).execute(input));
    },
    stop(){emit('win/pagehide');for(const id of [...handles])clear(id)}
  });
}
module.exports={surface};

