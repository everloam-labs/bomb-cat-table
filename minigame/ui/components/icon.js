'use strict';

// Web role glyphs in a 24-unit view box. Keep paths independent of DOM / Path2D.
function icon(ctx,key,x,y,size,color){
  const k=size/24;
  ctx.save();ctx.translate(x,y);
  ctx.strokeStyle=ctx.fillStyle=color;ctx.lineWidth=k*2.3;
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
    case 'history':case 'clockwise':case 'counterclockwise':
      if(key==='clockwise')ctx.scale(-1,1);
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
    case 'music':case 'muted':
      circle(6,18,3);circle(18,16,3);line(9,18,9,5,21,3,21,16);
      if(key==='muted')line(2,2,22,22);
      break;
    case 'book':
      line(2,5,6,4,12,6,18,4,22,5,22,20,18,19,12,21,6,19,2,20,2,5);line(12,6,12,21);break;
    case 'sliders':
      for(const [j,n] of [[5,9],[12,16],[19,7]]){
        line(2,j,n-2,j);circle(n,j,2);line(n+2,j,22,j);
      }
      break;
    case 'back':line(17,3,8,12,17,21);break;
    case 'forward':line(7,3,16,12,7,21);break;
    case 'check':line(3,12,9,18,21,5);break;
    case 'core':
      line(12,2,21,6,20,15,17,19,12,22,7,19,4,15,3,6,12,2);break;
    case 'cat':
      line(3,11,3,3,9,7,15,7,21,3,21,11);curve(3,11,1,22,12,21);curve(21,11,23,22,12,21);
      circle(8,13,1,true);circle(16,13,1,true);line(11,16,13,16);break;
    case 'attack':line(14,2,3,14,11,14,10,22,21,9,13,9,14,2);break;
    case 'control':line(10,5,12,11,18,13,12,15,10,21,8,15,2,13,8,11,10,5);
      line(19,2,19,8);line(16,5,22,5);break;
    default:line(12,2,15,9,22,12,15,15,12,22,9,15,2,12,9,9,12,2);
  }
  ctx.restore();
}
module.exports={icon};
