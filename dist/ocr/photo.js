'use strict';
// Local, bounded photo preprocessing in the owned OCR worker. No network/read of original image outside chosen crop.
self.KotobaPhoto=(()=>{
 const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
 function q(hist,n,p){let s=0;for(let i=0;i<256;i++){s+=hist[i];if(s>=p*n)return i;}return 255;}
 async function prepare(bytes,mode,psm){
  if(mode==='original'||psm===5||typeof OffscreenCanvas==='undefined'||typeof createImageBitmap==='undefined')return {bytes,changed:false};
  const bmp=await createImageBitmap(new Blob([bytes],{type:'image/png'}));
  try{
   const w=bmp.width,h=bmp.height,n=w*h;
   if(w<12||h<12||n>1600000||w>2400||h>2400)return {bytes,changed:false};
   const canvas=new OffscreenCanvas(w,h), ctx=canvas.getContext('2d',{willReadFrequently:true,alpha:false});
   ctx.fillStyle='#fff';ctx.fillRect(0,0,w,h);ctx.drawImage(bmp,0,0);
   const rgba=ctx.getImageData(0,0,w,h),gray=new Uint8Array(n),hist=new Uint32Array(256);
   for(let p=0,i=0;i<n;i++,p+=4){const v=(rgba.data[p]*77+rgba.data[p+1]*150+rgba.data[p+2]*29+128)>>8;gray[i]=v;hist[v]++;}
   // Estimate local paper tone, not text, from brightest 85% of neighboring tiles.
   const TILE=36,cols=Math.ceil(w/TILE),rows=Math.ceil(h/TILE),bg=new Float32Array(cols*rows),paper=[];
   for(let y=0;y<rows;y++)for(let x=0;x<cols;x++){
    const tilehist=new Uint32Array(256);let total=0;
    // Sample overlapping tiles to avoid visible tile boundaries.
    for(let j=Math.max(0,y*TILE-12);j<Math.min(h,(y+1)*TILE+12);j+=2)
    for(let i=Math.max(0,x*TILE-12);i<Math.min(w,(x+1)*TILE+12);i+=2){tilehist[gray[j*w+i]]++;total++;}
    const val=q(tilehist,total,.85);bg[y*cols+x]=Math.max(32,val);paper.push(val);
   }
   paper.sort((a,b)=>a-b);const lo=paper[Math.floor(.1*(paper.length-1))],hi=paper[Math.floor(.9*(paper.length-1))];
   const photo=mode==='photo'||(mode==='auto'&&(q(hist,n,.85)<232||hi-lo>30));
   // Clean digital screenshots should bypass photo adjustments (raw OCR unchanged).
   if(!photo)return {bytes,changed:false};
   const columnTone=w/h>2&&h<=470?new Float32Array(w):null;
   if(columnTone)for(let x=0;x<w;x++){const bins=new Uint32Array(256);let num=0;for(let y=0;y<h;y+=1){bins[gray[y*w+x]]++;num++;}columnTone[x]=q(bins,num,.88);}
   const ink=new Uint8Array(n),ih=new Uint32Array(256);
   for(let y=0;y<h;y++){
    const fy=clamp(y/TILE-.5,0,rows-1),ya=Math.floor(fy),yb=Math.min(rows-1,ya+1),ty=fy-ya;
    for(let x=0;x<w;x++){
     const fx=clamp(x/TILE-.5,0,cols-1),xa=Math.floor(fx),xb=Math.min(cols-1,xa+1),tx=fx-xa;
     const tileBg=(bg[ya*cols+xa]*(1-tx)+bg[ya*cols+xb]*tx)*(1-ty)+(bg[yb*cols+xa]*(1-tx)+bg[yb*cols+xb]*tx)*ty;
     const background=columnTone?Math.max(32,(columnTone[Math.max(0,x-1)]+2*columnTone[x]+columnTone[Math.min(w-1,x+1)])/4):tileBg;
     const v=clamp(Math.round(255*(background-gray[y*w+x])/Math.max(54,background)),0,255);
     ink[y*w+x]=v;ih[v]++;
    }
   }
   // Tone normalization retains grayscale edges; no hard threshold is written into the output.
   const darkness=Math.max(46,q(ih,n,.99)),gain=clamp(224/Math.max(30,darkness-10),1.1,3.0),thresh=clamp(Math.round(darkness*.30),18,54),mark=new Uint8Array(n);
   for(let i=0;i<n;i++)if(ink[i]>=thresh)mark[i]=1;
   // Measure true connected ink. Never suppress arbitrary horizontal bands or any
   // rule with a crossing character. Only remove a single thin isolated connected component
   // far below the heading, at least half the crop wide. Original mode remains available.
   const queue=new Int32Array(n),compHeights=[],dots=[]; let suppressed=0;
   for(let seed=0;seed<n;seed++){
    if(mark[seed]!==1)continue;
    let t=1,head=0,xmin=w,xmax=0,ymin=h,ymax=0; queue[0]=seed;mark[seed]=2;
    while(head<t){
     const idx=queue[head++],x=idx%w,y=(idx/w)|0;
     xmin=Math.min(xmin,x);xmax=Math.max(xmax,x);ymin=Math.min(ymin,y);ymax=Math.max(ymax,y);
     for(let dy=-1;dy<=1;dy++)for(let dx=-1;dx<=1;dx++){
      if((!dx&&!dy)||x+dx<0||x+dx>=w||y+dy<0||y+dy>=h)continue;
      const pos=idx+dy*w+dx;
      if(mark[pos]===1){mark[pos]=2;queue[t++]=pos;}
     }
    }
    const cw=xmax-xmin+1,ch=ymax-ymin+1;
    let rule=cw>=w*.42&&ch<=Math.min(65,cw*.16+12)&&ymin>h*.48&&t/cw<3&&cw/ch>5;
    if(rule){
     // Ensure no thick intersections or other dark content immediately beside the rule.
     const counts=new Uint8Array(cw);
     for(let j=0;j<t;j++)if(++counts[(queue[j]%w)-xmin]>4){rule=false;break;}
     if(rule){for(let j=0;j<t;j++)mark[queue[j]]=4;}
     if(rule)for(let j=0;j<t&&rule;j++){
      const idx=queue[j],y=(idx/w)|0;for(let d of [-3,-2,2,3])if(y+d>=0&&y+d<h&&(mark[idx+d*w]===1||mark[idx+d*w]===2)){rule=false;break;}
     }
    }
    if(!rule)for(let j=0;j<t;j++)mark[queue[j]]=2;
    if(rule){suppressed++;
     // Remove only pixels of that isolated component, never neighboring gray strokes.
     for(let j=0;j<t;j++){ink[queue[j]]=0;mark[queue[j]]=3;}continue;
    }
    if(cw>=3&&cw<=Math.min(55,w*.18)&&ch>=4&&ch<=Math.min(55,h*.65)&&t>=7&&cw/ch>.17&&cw/ch<4){
     compHeights.push(ch);
     // Ink sample centers include letter interior; don't depend on word boxes from OCR.
     for(let j=0;j<t&&dots.length<25000;j+=Math.max(1,Math.floor(t/18))){const idx=queue[j];dots.push([idx%w,(idx/w)|0]);}
    }
   }
   // Coarse horizontal skew detection via concentration of projected ink rows.
   // Require numerous components and a clear improvement or leave untouched.
   let angle=0;
   if(psm!==5&&dots.length>=150&&compHeights.length>=12&&w/h>1.2){
    let best=0,base=0,ba=0;
    for(let a=-8;a<=8;a+=.5){
     const bins=new Uint32Array(h+Math.ceil(w*.18)*2+8),offset=Math.ceil(w*.18),slope=Math.tan(a*Math.PI/180);
     for(const [x,y] of dots){const j=Math.round(y-slope*(x-w/2))+offset;if(j>=0&&j<bins.length)bins[j]++;}
     let score=0;for(let i=0;i<bins.length;i++)score+=bins[i]*bins[i];
     if(a===0)base=score;
     if(score>best){best=score;ba=a;}
    }
    if(Math.abs(ba)>=1&&best>base*1.13&&Math.abs(ba)<=7.5)angle=ba;
   }
   const dst=rgba.data;for(let p=0,i=0;i<n;i++,p+=4){const x=clamp(255-Math.round(Math.max(0,ink[i]-10)*gain),0,255);dst[p]=dst[p+1]=dst[p+2]=x;dst[p+3]=255;}
   ctx.putImageData(rgba,0,0);
   compHeights.sort((a,b)=>a-b);const median=compHeights.length?compHeights[(compHeights.length/2)|0]:18;
   const scale=Math.min(2.8,Math.max(1,32/Math.max(10,median)),Math.sqrt(5000000/n),4096/(Math.max(w,h)+64));
   const rad=angle*Math.PI/180,ww=Math.ceil(scale*(w*Math.cos(rad)+h*Math.abs(Math.sin(rad))+20)),hh=Math.ceil(scale*(h*Math.cos(rad)+w*Math.abs(Math.sin(rad))+20));
   const out=new OffscreenCanvas(ww,hh),c=out.getContext('2d',{alpha:false});c.fillStyle='#fff';c.fillRect(0,0,ww,hh);c.translate(ww/2,hh/2);c.rotate(-rad);c.scale(scale,scale);c.imageSmoothingEnabled=true;c.imageSmoothingQuality='high';c.drawImage(canvas,-w/2,-h/2);
   const blob=await out.convertToBlob({type:'image/png'});
   return {bytes:new Uint8Array(await blob.arrayBuffer()),changed:true,angle,scale,suppressed};
  }finally{bmp.close();}
 }
 return {prepare};
})();
