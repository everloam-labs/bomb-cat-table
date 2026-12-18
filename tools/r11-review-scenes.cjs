/* Only for exercising a short, legal result from a stored player action log. */
'use strict';
const {create}=require('../dist/session.js');
function find(goal){
 for(let seed=0;seed<180;seed++){
  const g=create(4,seed),s=g.s;
  for(let step=0;step<500&&s.phase!=='end'&&s.p[0].alive;step++){
   if(!g.humanAction()){if(!g.advanceBots())break;continue}
   if(s.phase==='turn'){
    const unique=new Set(s.p[0].h.map(c=>c.type));
    if(goal==='five'&&unique.size>=5&&s.p[0].h.length>unique.size&&g.reclaimOptions().length)return g.snapshot();
    if(goal==='shuffle'&&unique.has('shuffle'))return g.snapshot();
    g.draw();
   }else if(s.phase==='reaction')g.react(0,false);
   else if(s.phase==='favor')g.gift(s.p[0].h[0].id);
   else if(s.phase==='defuse')g.insert(Math.floor(s.deck.length/2));
   else if(s.phase==='alter')g.alter(s.pending.top.map(c=>c.id));
   else if(s.phase==='reclaim')g.reclaim(g.reclaimOptions()[0].id);
   else break;
  }
 }
 throw Error('No legal '+goal+' scenario');
}
module.exports={find};
