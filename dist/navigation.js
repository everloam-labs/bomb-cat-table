/* One history step per modal sheet; no entries for moves, dialog choices
 * or ordinary page visits. Embedded games never change a host's history. */
(function(root){
'use strict';
function create({host,opened,onBack}){
  const key='miaoDialog2';
  let own=false,returning=false;
  const enabled=!!host&&host.top===host&&typeof host.history?.pushState==='function';
  const push=()=>{
    if(!enabled||own||returning)return;
    try{
      // After a manual reload, reuse the old modal slot instead of creating another.
      if(!host.history.state?.[key])host.history.pushState({[key]:true},'');
      own=true;
    }catch{/* Sandboxed navigation: native <dialog> and Escape still work. */}
  };
  const release=()=>{
    if(!enabled||!own)return;
    own=false;
    try{
      if(host.history.state?.[key]){
        returning=true;
        host.history.back();
      }
    }catch{returning=false}
  };
  if(enabled)host.addEventListener('popstate',event=>{
    const wasReturning=returning;returning=false;
    if(wasReturning){if(opened())push();return}
    if(own&&!event.state?.[key]){
      own=false;if(opened())onBack();
    }
  });
  return {push,release};
}
if(typeof module!=='undefined')module.exports={create};else root.MiaoNav={create};
})(globalThis);
