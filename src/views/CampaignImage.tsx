import React,{useMemo,useState} from 'react';
import {Download} from 'lucide-react';
import './campaign-image.css';

const colors={
 indigo:['#100f31','#543fde','#a39aff','#96f4ff'],
 lagoon:['#05292e','#00868e','#67f2cb','#dafc81'],
 ember:['#341127','#ea4132','#ff976a','#ffed93']
};
export type Art={motif:'orbit'|'layers'|'wave';palette:keyof typeof colors;cta:string};
export const initialArt:Art={motif:'orbit',palette:'indigo',cta:'Learn more'};
const formats:Record<string,[string,number]>={google:['Google Ads',628],linkedin:['LinkedIn',627],meta:['Meta',1200]};

function render(art:Art,title:string,platform:string){
 const canvas=document.createElement('canvas'), h=formats[platform][1],square=h>800;
 canvas.width=1200;canvas.height=h;
 const c=canvas.getContext('2d')!,[dark,mid,light,shine]=colors[art.palette];
 const bg=c.createRadialGradient(958,h*.69,5,958,h*.69,842);
 bg.addColorStop(0,mid);bg.addColorStop(1,dark);c.fillStyle=bg;c.fillRect(0,0,1200,h);
 c.save();c.translate(square?805:948,square?840:310);if(square)c.scale(1.56,1.56);
 const glass=c.createLinearGradient(-230,-190,220,210);
 [shine,mid,light,dark,mid,shine].forEach((v,i)=>glass.addColorStop(i/5,v));
 if(art.motif==='orbit'){
   for(let i=0;i<74;i++){
    c.beginPath();c.ellipse(0,0,308,125,i*.028-1.55,0,2*Math.PI);
    c.strokeStyle=glass;c.lineWidth=3;c.stroke();
   }
   const orb=c.createRadialGradient(-39,-42,4,0,0,106);
   [shine,light,mid,dark].forEach((v,i)=>orb.addColorStop(i/3,v));
   c.fillStyle=orb;c.beginPath();c.arc(0,0,99,0,Math.PI*2);c.fill();
 }else if(art.motif==='layers'){
   for(let i=5;i>=0;i--){
    c.save();c.translate(0,(i-2.5)*63);c.scale(1,.54);c.rotate(Math.PI/4+.055*i);
    c.beginPath();c.roundRect(-179,-179,358,358,34);c.fillStyle=glass;c.globalAlpha=.84;c.fill();c.globalAlpha=1;
    c.strokeStyle=shine;c.lineWidth=3;c.stroke();c.restore();
   }
 }else{
   c.rotate(-.56);c.lineWidth=3;c.strokeStyle=glass;
   for(let i=0;i<95;i++){
     c.beginPath();c.moveTo(-535,275+i*3);c.bezierCurveTo(-80,-860+i*10,-150,655-i*5,595,-220-i*3);c.stroke();
   }
 }
 c.restore();
 c.fillStyle='white';c.textBaseline='top';
 let size=square?112:88,lines:string[]=[];
 const words=title.trim().split(/\s+/);
 do{
   c.font='bold '+size+'px Arial, sans-serif';lines=[''];
   for(const w of words){
     const j=lines.length-1,t=(lines[j]+' '+w).trim();
     if(lines[j]&&c.measureText(t).width>(square?995:575))lines.push(w);else lines[j]=t;
   }
   if(lines.length<=3&&lines.every(l=>c.measureText(l).width<=(square?995:575)))break;
   size-=4;
 }while(size>26);
 const top=square?86:(h-size*lines.length*1.08-100)/2;
 lines.forEach((l,i)=>c.fillText(l,72,top+i*size*1.08,square?995:575));
 // Responsive display ads keep the CTA separate from the image asset.
 if(platform!=='google'){
   const y=top+lines.length*size*1.08+38;
   c.font='bold 30px Arial';c.fillStyle=shine;c.beginPath();c.roundRect(72,y,c.measureText(art.cta).width+72,72,36);c.fill();
   c.fillStyle=dark;c.textBaseline='middle';c.fillText(art.cta,108,y+37);
 }
 return canvas.toDataURL('image/png');
}

export function Artwork({art,update}:{art:Art;update:(art:Art)=>void}){
 return <div className="cp-art-options">
 <label>Illustration<select value={art.motif} onChange={e=>update({...art,motif:e.target.value as Art['motif']})}><option value="orbit">Orbit</option><option value="layers">Layers</option><option value="wave">Wave</option></select></label>
 <label>Palette<select value={art.palette} onChange={e=>update({...art,palette:e.target.value as Art['palette']})}>{Object.keys(colors).map(k=><option key={k} value={k}>{k[0].toUpperCase()+k.slice(1)}</option>)}</select></label>
 <label>Call to action<select value={art.cta} onChange={e=>update({...art,cta:e.target.value})}>{['Learn more','Book a demo','Get started','Explore'].map(t=><option key={t}>{t}</option>)}</select></label></div>
}

export function CampaignImage({platforms,draft}:{platforms:string[];draft:{headline:string;message:string;landing:string;art?:Art}}){
 const [selected,choose]=useState('');
 const p=platforms.includes(selected)?selected:platforms[0];
 const {headline,message,landing,art=initialArt}=draft;
 const src=useMemo(()=>p&&headline.trim()?render(art,headline,p):'',[art,p,headline]);
 if(!p)return <p>Choose an audience destination to preview an image.</p>;
 let brand='Your business';
 try{brand=new URL(landing).hostname||brand}catch{}
 return <section className="cp-image" aria-label="Platform previews">
 <div className="cp-switch">{platforms.map(k=><button type="button" key={k} aria-pressed={p===k} onClick={()=>choose(k)}>{formats[k][0]}</button>)}</div>
 <div className="cp-post">
 {p!=='google'&&<><strong>{brand}</strong><small>Sponsored{p==='meta'?' · Read-only':''}</small><p>{message}</p></>}
 {src?<img alt={formats[p][0]+' image ad · '+headline} src={src}/>:<p>Enter a headline to render the image.</p>}
 <div><span><small>{brand}</small><strong>{headline}</strong></span><b>{art.cta}</b></div>
 {p==='google'&&<p>{message}</p>}
 </div>
 <div className="cp-export"><small>1200 × {formats[p][1]} · Preview only</small>{src&&<a href={src} download={p+'-creative.png'}><Download size={14}/> Save PNG</a>}</div>
 </section>
}
