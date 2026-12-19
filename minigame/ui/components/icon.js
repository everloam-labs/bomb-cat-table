'use strict';

// Web role glyphs in a 24-unit view box. Keep paths independent of DOM / Path2D.
function icon(ctx,key,x,y,size,color){
  const k=size/24;
  ctx.save();ctx.translate(x,y);
  ctx.strokeStyle=ctx.fillStyle=color;ctx.lineWidth=k*(key==='nope'?5:2.5);
  ctx.lineJoin=ctx.lineCap='round';
  const pt=n=>(n-12)*k;
  function line(...a){
    ctx.beginPath();ctx.moveTo(pt(a[0]),pt(a[1]));
    for(let i=2;i<a.length;i+=2)ctx.lineTo(pt(a[i]),pt(a[i+1]));
    ctx.stroke();
  }
  function circle(a,b,r,fill=false){
    ctx.beginPath();ctx.arc(pt(a),pt(b),r*k,0,2*Math.PI);fill?ctx.fill():ctx.stroke();
  }
  function curve(a,b,c,d,e,f){
    ctx.beginPath();ctx.moveTo(pt(a),pt(b));ctx.quadraticCurveTo(pt(c),pt(d),pt(e),pt(f));ctx.stroke();
  }
  switch(key){
    case 'cards':line(6,5,3,7,6,21,10,20);line(8,3,20,2,21,18,9,19,8,3);line(14,7,16,10,14,13,12,10,14,7);break;
    case 'menu':for(const j of [6,12,18])line(4,j,20,j);break;
    case 'history':case 'reverse':
      ctx.beginPath();ctx.arc(0,0,9*k,Math.PI,Math.PI*1.23,true);ctx.stroke();
      line(2,4,2,10,8,10);if(key==='history')line(12,7,12,12,16,14);break;
    case 'paw':
      for(const [a,b] of [[4,9],[9,5],[15,5],[20,9]])circle(a,b,1.6);
      curve(6,19,12,2,18,19);line(6,19,8,21,12,19,16,21,18,19);break;
    case 'wink':
      circle(12,12,11,true);ctx.strokeStyle=ctx.fillStyle='#392017';
      circle(8,10,1.5,true);curve(14,10,16,7,18,10);curve(7,15,12,21,17,14);break;
    case 'bomb':
      ctx.beginPath();ctx.moveTo(pt(11),pt(1));
      for(const [a,b,c,d] of [[17,4,17,11],[20,9,20,7],[26,21,12,23],[0,22,5,7],[8,18,11,1]])ctx.quadraticCurveTo(pt(a),pt(b),pt(c),pt(d));
      ctx.fill();ctx.fillStyle='#ffe5ac';circle(12,17,3,true);break;
    case 'defuse':circle(6,18,3.5);circle(18,18,3.5);line(8,15,20,2);line(16,15,4,2);break;
    case 'skip':line(18,4,18,20);line(5,5,15,12,5,19,5,5);ctx.fill();break;
    case 'attack':line(14,2,3,14,11,14,10,22,21,9,13,9,14,2);break;
    case 'target':circle(12,12,8);circle(12,12,2,true);line(1,12,7,12);line(17,12,23,12);line(12,1,12,7);line(12,17,12,23);break;
    case 'favor':line(7,13,7,4,10,4,10,10,10,2,14,2,14,10,14,4,17,4,17,11,17,7,21,7,21,16,17,22,10,22,2,12,4,10,7,13);break;
    case 'shuffle':line(2,6,7,6,17,18,22,18);line(2,18,7,18,17,6,22,6);for(const j of [6,18])line(19,j-3,22,j,19,j+3);break;
    case 'future':curve(2,12,12,-3,22,12);curve(2,12,12,27,22,12);circle(12,12,3);break;
    case 'alter':for(const j of [5,12,19])line(2,j,9,j);line(17,3,17,21);line(14,6,17,3,20,6);line(14,18,17,21,20,18);break;
    case 'bottom':line(5,3,19,3,19,21,5,21,5,3);line(12,7,12,17);line(8,13,12,17,16,13);break;
    case 'nope':line(5,5,19,19);line(19,5,5,19);break;
    case 'swap_tb':line(7,21,7,3);line(3,7,7,3,11,7);line(17,3,17,21);line(13,17,17,21,21,17);break;
    case 'swap_hand':line(2,8,21,8,17,4);line(22,16,3,16,7,20);break;
    case 'catomic':circle(12,12,2,true);for(const j of [0,2,4]){
      ctx.beginPath();ctx.arc(0,0,9*k,j*Math.PI/3,(j+1)*Math.PI/3);ctx.lineWidth=k*6;ctx.stroke();
    }break;
    default:line(12,2,15,9,22,12,15,15,12,22,9,15,2,12,9,9,12,2);
  }
  ctx.restore();
}
module.exports={icon};
