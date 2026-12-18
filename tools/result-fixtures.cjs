/* QA only: find legal, reproducible test tables, never used by dist. */
'use strict';
const {create}=require('../dist/session');
function replay(n,goal){
  for(let seed=0;seed<2000;seed++){
    const g=create(n,seed),s=g.s;
    for(let i=0;i<250;i++){
      if(goal==='bad-draw'&&g.humanAction()&&s.phase==='turn'&&s.p[0].alive&&g.alive()===n&&s.deck[0]?.type==='bomb'&&!s.p[0].h.some(c=>c.type==='defuse'))return g.snapshot();
      if(s.phase==='end'){
        if(goal==='win'&&s.winner===0)return g.snapshot();
        break;
      }
      if(!g.humanAction())g.advanceBots();
      else if(s.phase==='turn')g.draw();
      else if(s.phase==='defuse')g.insert(Math.floor(s.deck.length/2));
      else if(s.phase==='reaction')g.react(0,false);
      else if(s.phase==='favor')g.gift(s.p[0].h[0].id);
      else throw Error(s.phase);
    }
  }
  throw Error('No legal fixture: '+n+' '+goal);
}
module.exports={replay};
