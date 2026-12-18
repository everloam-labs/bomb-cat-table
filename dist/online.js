/* 炸弹猫 | Browser WebSocket multiplayer client with reconnect & room links. */
(function(root){
'use strict';
let ws=null,roomCode='',myName='',myToken='',connEpoch=0,reconnectTimer=0,pingTimer=0,attempts=0;
let handlers={onRoom:null,onError:null,onStatus:null};

const tokenKey=code=>'bombcat.room.token:'+code;
const readToken=code=>{try{return sessionStorage.getItem(tokenKey(code))||''}catch{return ''}};
const writeToken=(code,tok)=>{try{if(tok)sessionStorage.setItem(tokenKey(code),tok);else sessionStorage.removeItem(tokenKey(code))}catch{}};

function wsUrl(code){
  const proto=location.protocol==='https:'?'wss:':'ws:';
  return proto+'//'+location.host+'/ws?room='+encodeURIComponent(code);
}

function stopTimers(){
  clearTimeout(reconnectTimer);reconnectTimer=0;
  if(pingTimer)clearInterval(pingTimer);pingTimer=0;
}

function send(obj){
  if(ws&&ws.readyState===1){
    try{ws.send(JSON.stringify(obj));return true}catch{}
  }
  return false;
}

function openSocket(){
  stopTimers();
  if(!roomCode)return;
  handlers.onStatus?.(attempts?'reconnecting':'connecting');
  const epoch=connEpoch;
  try{ws=new WebSocket(wsUrl(roomCode))}catch{
    handlers.onError?.('当前环境不支持联机连接');
    return;
  }
  const sock=ws,current=()=>sock===ws&&epoch===connEpoch;
  sock.addEventListener('open',()=>{
    if(!current())return;
    attempts=0;
    handlers.onStatus?.('open');
    send({type:'join',name:myName,token:myToken||readToken(roomCode)});
    pingTimer=setInterval(()=>{if(current())send({type:'ping'})},20000);
  });
  sock.addEventListener('message',ev=>{
    if(!current())return;
    let msg;
    try{msg=JSON.parse(ev.data)}catch{return}
    if(msg.type==='joined'){
      roomCode=msg.code||roomCode;
      myToken=msg.token||'';
      writeToken(roomCode,myToken);
      return;
    }
    if(msg.type==='rtc_peers')return handlers.onPeers?.(msg.peers);
    if(msg.type==='rtc_signal')return handlers.onSignal?.(msg);
    if(msg.type==='rtc_reset')return handlers.onReset?.();
    if(msg.type==='emote')return handlers.onEmote?.(msg);
    if(msg.type==='room'){
      handlers.onRoom?.(msg);
      return;
    }
    if(msg.type==='error'){
      handlers.onError?.(msg.message||'联机操作失败');
    }
  });
  sock.addEventListener('close',()=>{
    if(!current())return;
    stopTimers();
    ws=null;
    if(attempts<6){
      attempts++;
      handlers.onStatus?.('reconnecting');
      reconnectTimer=setTimeout(()=>{if(epoch===connEpoch&&!ws)openSocket()},Math.min(4000,700*attempts));
    }else{
      handlers.onStatus?.('offline');
      handlers.onError?.('连接已断开，请重新加入房间');
    }
  });
  sock.addEventListener('error',()=>{if(!current())return; /* close handles retry */});
}

async function createRoom(){
  disconnect();
  const epoch=connEpoch;
  try{
    const res=await fetch('/api/rooms',{method:'POST'});
    if(!res.ok)throw new Error('no backend');
    const data=await res.json();
    if(epoch!==connEpoch)return {ok:false,cancelled:true};
    if(data?.ok&&data.code)return {ok:true,code:data.code};
  }catch{}
  if(epoch!==connEpoch)return {ok:false,cancelled:true};
  return {ok:false,error:'当前是纯静态托管，联机请用 node server/local-server.mjs 或部署到 Cloudflare Workers。'};
}

function connect({code,name,onRoom,onEmote,onError,onStatus,onPeers,onSignal,onReset}){
  disconnect();
  roomCode=String(code||'').toUpperCase().replace(/[^A-Z0-9]/g,'').slice(0,6);
  myName=String(name||'').trim().slice(0,12);
  myToken=readToken(roomCode);
  handlers={onRoom,onEmote,onError,onStatus,onPeers,onSignal,onReset};
  attempts=0;
  openSocket();
}

function disconnect({explicit=false}={}){
  if(explicit===true){
    send({type:'leave'});
    if(roomCode)writeToken(roomCode,'');
  }
  connEpoch++;
  stopTimers();
  if(ws){try{ws.close()}catch{} ws=null}
  roomCode='';myToken='';
}

const api={
  createRoom,connect,disconnect,send,
  isActive:()=>!!roomCode,
  code:()=>roomCode,
  inviteUrl:()=>location.origin+location.pathname+'?room='+encodeURIComponent(roomCode)
};
if(typeof module!=='undefined')module.exports=api;else root.MiaoOnline=api;
})(globalThis);
