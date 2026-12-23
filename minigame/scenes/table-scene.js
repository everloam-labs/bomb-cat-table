'use strict';

const {theme}=require('../ui/theme.js');
const {configureCanvas}=require('../ui/canvas.js');
const {createMovingCard}=require('../ui/components/card-view.js');
const {createReaderLayer}=require('../ui/reader-layer.js');
const {createTableLayers}=require('./table-layers.js');
const {drawFelt,drawNav,tablePlane,drawOpponents,drawLog,drawSticker,drawDealCounts}=require('./table-surface.js');
const {chooseTarget}=require('./table-targeting.js');
const {tableSpace,drawTurnContext}=require('../ui/components/board-frame.js');
const {paintTablePage}=require('./table-panels.js');
const {tableReader}=require('./table-reader.js');
const rules=require('../core/engine.js');

const {createTableController,SAVE}=require('./table-controller.js');
const {eventRows}=require('./table-view.js');
const {queueEffects}=require('./table-effects.js');
const {createVfx}=require('../fx/vfx.js');
const {createPairFan,drawPairFan,TAKE}=require('../fx/pair-fan.js');
const {drawPlayerHand,drawDraggedCard}=require('./table-hand.js');
const {drawPiles}=require('./table-piles.js');
const {drawActions}=require('./table-actions.js');

const {rect:R,centered}=require('../ui/layout.js');
function write(ctx,value,box,{color='#f6e2af',size=14,weight=700,align='center'}={}){
  if(!box||box.width<=0)return;
  ctx.save();ctx.font=weight+' '+size+'px '+theme.font;ctx.fillStyle=color;
  ctx.textAlign=align;ctx.textBaseline='middle';
  ctx.fillText(String(value??''),align==='left'?box.x:box.x+box.width/2,box.y+box.height/2,box.width);
  ctx.restore();
}
function tableMetrics(adapter){
  const sys=adapter.getSystemInfoSync?.()??adapter.getSystemInfo?.()??adapter.systemInfo?.()??adapter.metrics?.()??{};
  return {...sys,width:sys.width??sys.windowWidth??sys.screenWidth??375,height:sys.height??sys.windowHeight??sys.screenHeight??667,
    menuButton:sys.menuButton??adapter.getMenuButtonBoundingClientRect?.()??adapter.menuButton?.()};
}

function createTableScene(context,deps={}){
  const {manager,adapter,services={},invalidate=()=>manager.invalidate()}=context;
  const {computeLayout}=deps.layout??require('../ui/layout.js');
  const components=deps.components??{
    ...require('../ui/components/card-view.js'),...require('../ui/components/button.js'),
    ...require('../ui/components/avatar.js'),...require('../ui/components/toast.js')
  };
  const {drawCard,drawButton,drawAvatar}=components;
  const {createAssetPool}=deps.assets??require('../ui/assets.js');
  const manifest=deps.manifest??require('../assets/manifest.js');
  const now=deps.now??Date.now;
  const media=services.assets??services.media??createAssetPool({manifest,createImage:()=>adapter.createImage?.()??canvas?.createImage?.(),onChange:invalidate});
  let disposed=false,subscribers=[],canvas,ctx,bounds,metrics,zones=[],plane={},overlay=null;
  const layers=createTableLayers(adapter,media),movingCard=createMovingCard(adapter,drawCard);
  const sheet=createReaderLayer(adapter,media);
  function releaseLayers(){layers.release();sheet.release();movingCard.release();ui.content?.release?.();ui.rows?.release();}
  const ui={scroll:0,content:null,origin:null,returnScroll:0};
  const rail={scroll:0,strip:layers.strip,fronts:layers.fronts},pair=createPairFan();
  let toast=null,five=false;
  const makeInput=()=> (deps.input??require('../ui/input.js')).createInput({invalidate,reducedMotion:()=>table.getView().prefs.reduced});
  // Reuse the app-wide router whenever booted through the lobby.
  const input=services.input??makeInput();
  const fx=createVfx({vibrate:()=>adapter.vibrateShort?.('light')});
  const table=createTableController({adapter,services,now,onChange:changed,onLobby:params=>manager.go('lobby',params),...(deps.timer??{})});
  function changed(kind,data){
    if(disposed)return;
    if(kind!=='emote'&&kind!=='deal'){layers.invalidate(kind);sheet.invalidate();}
    if(kind==='notice')toast={message:data,until:now()+2600};
    if(kind==='round'){ui.pick=null;ui.depth=null;ui.reveal=null;}
    if(kind==='round'){toast=null;open(null);fx.clear();five=false;rail.scroll=0;rail.focus=undefined;pair.clear();}
    if(kind==='state'||kind==='prefs'||kind==='notice'){
      const view=table.getView();
      const state=view.state;
      if(state && view.canAct && overlay && ['alter','defuse','reclaim','favor','reaction'].includes(state.phase)
          && !(overlay==='hand'&&state.phase==='favor'))open(null);
      if(overlay==='target'&&!view.canAct)open(null);
      if(state?.phase==='steal'&&!pair.current(now())){
        fx.clear();toast=null;
        if(overlay==='target'||overlay==='hand')open(null);
      }
      pair.sync(view,now());
    }
    if(kind==='prefs')fx.setReduced(table.getView().prefs.reduced);
    if(kind==='deal'){
      if(data.seat===0){
        if(!data.card)rail.started=now();
        if(!table.getView().prefs.muted)services.audio?.playSfx?.('deal');
        invalidate();
        return;
      }
      if(!plane.pile)return invalidate();
      const seat=plane.seats?.[data.seat]??plane.hand;
      fx.emit('deal',now(),{from:plane.pile,to:centered(seat,27,39),back:true,duration:data.duration});
    }
    if(kind==='event'){
      const {state}=table.getView();
      if(!state)return;
      if(data.mode==='play'){open(null);five=false}
      if(state.phase==='end'){open('result');if(state.winner===0&&!table.getView().prefs.muted){services.audio?.playSfx?.('win');services.audio?.play?.('win',1,1)}}
      else if(data.mode==='peek'&&data.who===0)open('peek');
      const at=now();
      queueEffects(fx,at,data,{state,plane,media,transferring:!!pair.current(at)});
      if(data.who===0&&(data.mode==='arrange'||data.mode==='peek'))ui.reveal={at,serial:state.serial};
      if(data.mode==='out'&&data.who===0)toast={message:'你已出局，可以继续观战。',until:now()+3000};
    }
    invalidate();
  }
  function open(name){
    if(overlay!==name){
      sheet.release();layers.strip.release();ui.pick=null;
      if(name==='detail'&&overlay==='discard')ui.returnScroll=ui.scroll;
      ui.scroll=name==='discard'&&overlay==='detail'?ui.returnScroll:0;
      if(name==='detail')ui.origin=overlay==='discard'?'discard':null;
      else if(name==='guide'||name==='codex'){
        if(overlay!=='guide')ui.origin=overlay==='menu'?'menu':null;
      } else ui.origin=null;
      overlay=name;
      ui.content?.release?.();
      ui.content=name==='codex'?(deps.codex??require('./codex-modal.js')).createCodexModal({
        adapter,invalidate,onClose:()=>open(ui.origin),returnLabel:ui.origin?'返回菜单':'返回牌桌'
      }):null;
    }
    table.pause(!!name&&!['result','recap'].includes(name));
    invalidate();
  }
  function add(rect,id,fn,extra={}){zones.push({rect,id,onTap:fn,...extra})}
  function btn(rect,id,label,fn,opts={}){
    drawButton(ctx,rect,{label,variant:opts.variant??'secondary',pressed:input.state.pressedId===id,...opts});
    if(!opts.disabled)add(rect,id,()=>{services.audio?.unlock?.();if(!table.getView().prefs.muted)services.audio?.playSfx?.('tap');return fn?.()});
  }
  function card(rect,card,{back=false,selected=false,angle=0,indexOnly=false,pressed=false,visibleWidth,moving=false}={},target=ctx){
    const type=back?undefined:card?.type;
    const art=rules.C[type]?.art;
    if(!Number.isInteger(art))back=true;
    const image=back?media.imageFor('back'):typeof art==='number'?media.imageFor('cards',art):null;
    const options=back?{back,backImage:image,selected,angle,pressed}:
      {type,image,back,selected,angle,indexOnly,pressed,visibleWidth};
    if(moving&&image)movingCard.paint(ctx,rect,options,bounds.dpr,media.revision);
    else drawCard(target,rect,options);
  }
  function buttonsIn(rect,defs,{gap=6}={}){
    if(!defs.length)return;
    const w=(rect.width-gap*(defs.length-1))/defs.length;
    defs.forEach(([id,label,fn,opts],i)=>btn(R(rect.x+i*(w+gap),rect.y,w,rect.height),id,label,fn,opts));
  }
  function touch(method,event){
    const e=(event?.changedTouches??event?.touches??[event])[0];
    if(!e)return;
    const x=e.clientX??e.pageX??e.x,y=e.clientY??e.pageY??e.y;
    if(!Number.isFinite(x)||!Number.isFinite(y))return;
    input[method]?.({x,y,id:e.identifier??e.id??0,time:now()});
  }
  function createSurface(supplied){
    const toolkit=context.services?.canvas??context.canvas;
    canvas=toolkit?.getContext?toolkit:adapter.createCanvas?.();
    ctx=services.ctx??canvas?.getContext?.('2d');
    resize(supplied??tableMetrics(adapter));
    if(!services.input)for(const [name,method] of [['onTouchStart','start'],['onTouchMove','move'],['onTouchEnd','end'],['onTouchCancel','cancel']]){
      const off=adapter[name]?.(e=>touch(method,e));
      if(typeof off==='function')subscribers.push(off);
    }
  }
  function resize(m){
    releaseLayers();
    metrics={...tableMetrics(adapter),...m};bounds=services.prepareCanvas?.(metrics)??computeLayout(metrics);
    if(ctx&&canvas&&!services.prepareCanvas){
      const d=bounds.dpr??1;
      configureCanvas(canvas,ctx,Math.round(bounds.width*d),Math.round(bounds.height*d),d);
    }
    input.reset?.();invalidate();
  }
  function attempt(){const key=table.selectionKey();if(!key)return false;
    if(rules.needsTarget(key)){open('target');return true}
    return table.playSelection();
  }
  function show(type){open('detail');ui.content=type;invalidate()}
  function lobby(view,configOpen=false){
    if(view.mode==='online')services.online?.disconnect?.({explicit:true});
    manager.go('lobby',{mode:view.mode,configOpen});
  }
  function drawBase(view,fan,at,shake,space){
    const s=view.state,area=bounds.table.arena;
    drawFelt(ctx,bounds,media);
    if(space?.surface==='page')return;
    if(space&&s)drawTurnContext(ctx,bounds.header,s,view.notice);
    else drawNav({ctx,view,head:bounds.header,controls});
    if(!s){write(ctx,'正在同步房间牌局…',area,{size:16});return}
    plane=tablePlane(bounds,s);
    ctx.save();if(shake.x||shake.y)ctx.translate(shake.x,shake.y);
    drawOpponents({ctx,view,plane,media,drawAvatar});
    if(!space&&(!fan||(fan.take!==undefined&&at-fan.take>TAKE*.6))){
      if(fan)ctx.globalAlpha=Math.min(1,(at-fan.take-TAKE*.6)/(TAKE*.4));
      drawPiles({ctx,view,plane,controls,table,services,locked:!!fan});
      if(!fan)drawLog({ctx,view,plane,controls});
    }
    ctx.restore();
  }
  function drawPlayer(view,fan){
    if(overlay==='target')return handRow(view);
    return drawActions({ctx,view,plane,fan,table,services,components,controls,media,five,
      invalidate(){layers.invalidate('choice');invalidate()},selectPair,handRow:rail.sliding?()=>{}:handRow,lobby,setFive(value){five=value;table.clearChoice();}});
  }
  function handRow(view,fan){
    return drawPlayerHand({ctx,view,plane,rail,fan,table,services,input,five,now,invalidate,
      controls,
      notice:message=>{toast={message,until:now()+2200}}});
  }
  function selectPair(slot){
    if(table.act('selectSteal',{slot})&&!table.getView().prefs.muted)services.audio?.playSfx?.('lift');
  }
  const controls={write,btn,buttonsIn,add,card,open,attempt,show};
  function drawLayer(layer,draw){
    const visible=ctx;
    ctx=layer;
    zones=[];
    try{return {landing:draw(),zones}}
    finally{ctx=visible}
  }
  function background(view,fan,at,mode,space){
    const shake=fx.getShakeOffset(at);
    const seconds=view.state?.phase==='reaction'?Math.ceil(table.reactionLeft(at)/1000):0;
    rail.dpr=bounds.dpr;
    rail.sliding=!mode&&!fan&&view.viewReady&&view.state?.p[0].alive&&input.state.scroll?.axis==='x';
    const frame=layers.paint(ctx,bounds,{view,fan,shake,mode,rail,seconds,input,space},
      layer=>drawLayer(layer,()=>drawBase(view,fan,at,shake,space)),
      layer=>drawLayer(layer,()=>space?handRow(view):drawPlayer(view,fan)));
    zones=frame.zones;
    if(rail.sliding)handRow(view);
    if(!space&&view.dealShown&&view.state.p[0].alive){
      layers.counts(ctx,bounds,view.dealShown,target=>drawDealCounts(target,plane,view,media));
      handRow(view);
    }
    return frame.landing;
  }
  function drawReader(reader,mode,host){
    const pressed=input.state.pressedId,visible=ctx;
    const page=sheet.paint(ctx,bounds,mode+':'+reader.frameKey(pressed),(layer,safe)=>{
      ctx=layer;
      zones=[];
      zones.pressedId=pressed;
      try{return {frame:reader.fixed(ctx,safe,media,zones),fixed:zones};}
      finally{ctx=visible}
    },host);
    zones=page.fixed.slice();
    reader.drawGrid(ctx,page.frame,media,zones);
  }
  function render(){
    if(!ctx||!bounds||disposed)return false;
    const view=table.getView(),s=view.state;
    const at=now(),fan=pair.current(at);
    if(toast?.until>at)view.notice=toast.message;
    if(!fan)rail.poses=null;
    const mandatory=s&&view.canAct&&['alter','defuse','reclaim'].includes(s.phase)?s.phase:null;
    const mode=mandatory??overlay;
    const grid=mode==='codex'?ui.content:s&&mode?tableReader(mode,{
      view,table,controls,components,ui,adapter,invalidate,five,
    }):null;
    if(ui.rows&&!grid?.cards){ui.rows.release();ui.rows=null;}
    if(!grid)sheet.release();
    const space=s?tableSpace(bounds,mode):null;
    const landing=background(view,fan,at,mode,space);
    if(s&&view.viewReady&&!mode)drawSticker({ctx,view,plane,media,at});
    drawDraggedCard(ctx,plane,rail.drag,input.state.drag,controls);
    const moving=!space&&fan&&drawPairFan(ctx,fan,plane,at,{card,add,landing,
      select:view.canAct&&s.phase==='steal'?selectPair:null});
    const active=space?fx.clear():fx.draw(ctx,at,(rect,c,angle,back)=>card(rect,c,{angle,back,moving:!!back}));
    if(!active&&!input.state.drag&&!view.dealShown)movingCard.release();
    if(mode==='target'&&s){
      zones=[];
      chooseTarget({ctx,plane,controls,view,table,input});
    }else if(grid?.fixed)drawReader(grid,mode,space.host);
    else if(mode&&s){
      zones=[];
      zones.pressedId=input.state.pressedId;
      if(grid)grid.render(ctx,space.host,media,zones);
      else paintTablePage({ctx,view,at,pile:plane.pile,name:mode,bounds,host:space?.host,ui,components,controls,services,adapter,
        media,input,zones,invalidate,table,deps,lobby});
    }
    input.setZones(zones,['table',view.roundId,s?.serial,s?.phase,s?.reactionId,mode,ui.content?.inputScope?.()].join(':'));
    const inputActive=input.tick?.(at);
    let deadline=Infinity;
    if(toast?.until>at)deadline=toast.until;
    if(view.emote?.until>at)deadline=Math.min(deadline,view.emote.until);
    if(s?.phase==='reaction'&&view.mode==='online'&&view.canAct){
      const left=table.reactionLeft(at);
      deadline=Math.min(deadline,at+(left%1000||1000));
    }
    manager.wakeAt?.(deadline,at,now);
    return !!(view.dealShown?.[0]||moving||active||inputActive);
  }
  function enter(params){
    disposed=false;overlay=null;ui.content=null;five=false;toast=null;rail.scroll=0;rail.focus=undefined;pair.clear();fx.clear();
    createSurface();table.enter(params);fx.setReduced(table.getView().prefs.reduced);invalidate();
  }
  function exit(){
    releaseLayers();
    disposed=true;pair.clear();table.leave();fx.clear();input.reset?.();
    for(const off of subscribers.splice(0))off();
  }
  return {enter,exit,resize,render,onShow(){table.setVisible(true);pair.sync(table.getView(),now());invalidate()},onHide(){releaseLayers();table.setVisible(false);fx.clear();pair.clear();input.reset?.()},table};
}
module.exports={createTableController,createTableScene,eventRows,SAVE};
