import { useCallback, useEffect, useRef, useState } from 'react';
import gsap from 'gsap';

type Variant = 'desktop'|'mobile';
type Beats = { pourEnd:number; dunkEnd:number; rollersEnd:number; jarEnd:number };
type Manifest = { fps:number; frameCount:number; width:number; height:number; sourceDurationSeconds:number; beats:Beats };
type Scene = 'pour'|'dunk'|'rollers'|'jar';
const sceneAt=(time:number,beats:Beats):Scene=>time<beats.pourEnd?'pour':time<beats.dunkEnd?'dunk':time<beats.rollersEnd?'rollers':'jar';
const clamp=(n:number,a=0,b=1)=>Math.min(b,Math.max(a,n));
const phase=(t:number,a:number,b:number)=>clamp((t-a)/(b-a));
const smooth=(t:number)=>t*t*(3-2*t);
const lerp=(a:number,b:number,t:number)=>a+(b-a)*t;
const videoProgress=(scrollProgress:number,manifest:Manifest)=>{
  const scroll=[0,.28,.54,.78,1];
  const {pourEnd,dunkEnd,rollersEnd}=manifest.beats;
  const duration=manifest.sourceDurationSeconds;
  const video=[0,pourEnd/duration,dunkEnd/duration,rollersEnd/duration,1];
  for(let i=1;i<scroll.length;i++){
    if(scrollProgress<=scroll[i])return lerp(video[i-1],video[i],phase(scrollProgress,scroll[i-1],scroll[i]));
  }
  return 1;
};

function Splash({done,ready,variant}:{done:()=>void;ready:boolean;variant:Variant}){
  const ref=useRef<HTMLDivElement>(null);
  useEffect(()=>{
    const el=ref.current;if(!el||!ready)return;
    if(window.matchMedia('(prefers-reduced-motion: reduce)').matches){const id=window.setTimeout(done,240);return()=>clearTimeout(id)}
    const first=el.querySelector('.splash-panel-first');
    const second=el.querySelector('.splash-panel-second');
    const content=el.querySelector('.splash-content');
    const stream=el.querySelector('.splash-stream');
    const ripple=el.querySelector('.splash-ripple');
    gsap.set([first,second],{xPercent:0,yPercent:0});
    gsap.set(content,{opacity:0,y:18});
    gsap.set(stream,{strokeDashoffset:100});
    gsap.set(ripple,{opacity:0,scale:.7,transformOrigin:'50% 50%'});
    const tl=gsap.timeline({onComplete:done});
    tl.to(content,{opacity:1,y:0,duration:.58,ease:'power2.out'},0)
      .to(stream,{strokeDashoffset:0,duration:.8,ease:'power2.inOut'},.22)
      .to(ripple,{opacity:.8,scale:1.14,duration:.52,ease:'power2.out'},.7)
      .to(content,{opacity:0,y:-14,duration:.3,ease:'power2.in'},1.16)
      .to(first,{xPercent:variant==='desktop'?-102:0,yPercent:variant==='mobile'?-102:0,duration:.86,ease:'power3.inOut'},1.32)
      .to(second,{xPercent:variant==='desktop'?102:0,yPercent:variant==='mobile'?102:0,duration:.86,ease:'power3.inOut'},1.32)
      .to(el,{opacity:0,duration:.12},2.08);
    return()=>tl.kill();
  },[done,ready,variant]);
  return <div ref={ref} className={`film-splash film-splash-${variant}`} aria-hidden="true">
    <div className="splash-panel splash-panel-first"/><div className="splash-panel splash-panel-second"/>
    <div className="splash-content">
      <svg className="splash-emblem" viewBox="0 0 160 150" fill="none" aria-hidden="true">
        <path className="splash-stream" d="M80 1 C70 27 89 50 78 79 C73 92 80 102 80 109" stroke="url(#splash-tea)" strokeWidth="3" strokeLinecap="round" pathLength="100" strokeDasharray="100"/>
        <ellipse className="splash-ripple" cx="80" cy="111" rx="29" ry="7" stroke="#dcb780" strokeWidth="1.4"/>
        <path d="M48 111 C48 132 60 142 80 142 C100 142 112 132 112 111" stroke="#e8d7bb" strokeOpacity=".76" strokeWidth="1.3"/>
        <path d="M48 111 C48 103 112 103 112 111 C112 119 48 119 48 111Z" stroke="#e8d7bb" strokeWidth="1.3"/>
        <path d="M112 113 C130 107 132 132 113 131" stroke="#e8d7bb" strokeOpacity=".7" strokeWidth="1.3"/>
        <defs><linearGradient id="splash-tea" x1="78" y1="0" x2="80" y2="110" gradientUnits="userSpaceOnUse"><stop stopColor="#e8c98f"/><stop offset="1" stopColor="#b46b32"/></linearGradient></defs>
      </svg>
      <span className="splash-kicker">CTC BLACK TEA</span>
      <span className="splash-mark">Orū Tea</span>
      <span className="splash-tagline">FROM THE HILLS · TO THE TEA KADAI</span>
    </div>
    <span className="splash-corner splash-corner-left">EST. IN THE HILLS</span><span className="splash-corner splash-corner-right">THE KADAK RITUAL</span>
  </div>;
}

export default function FrameFlow(){
  const trackRef=useRef<HTMLDivElement>(null);
  const footerRef=useRef<HTMLElement>(null);
  const stageRef=useRef<HTMLElement>(null);
  const panelRef=useRef<HTMLDivElement>(null);
  const canvasRef=useRef<HTMLCanvasElement>(null);
  const glassRef=useRef<HTMLImageElement>(null);
  const manifestRef=useRef<Manifest|null>(null);
  const drawRef=useRef<(frame:number)=>void>(()=>{});
  const [variant,setVariant]=useState<Variant>(()=>window.matchMedia('(min-width:601px)').matches?'desktop':'mobile');
  const [readyVariant,setReadyVariant]=useState<Variant|null>(null);
  const [splashDone,setSplashDone]=useState(false);
  const [scene,setScene]=useState<Scene>('pour');
  const [footerActive,setFooterActive]=useState(false);
  const finishSplash=useCallback(()=>setSplashDone(true),[]);

  useEffect(()=>{
    const query=window.matchMedia('(min-width:601px)');
    const update=()=>setVariant(query.matches?'desktop':'mobile');
    query.addEventListener('change',update);
    return()=>query.removeEventListener('change',update);
  },[]);

  useEffect(()=>{
    const stage=stageRef.current,panel=panelRef.current,canvas=canvasRef.current,glass=glassRef.current;
    if(!stage||!panel||!canvas||!glass)return;
    const ctx=canvas.getContext('2d',{alpha:false});if(!ctx)return;
    setReadyVariant(null);
    const drawing=ctx,framePanel=panel,glassCarry=glass,stageElement=stage;
    let alive=true,manifest:Manifest|undefined,desired=0,width=0,height=0,dpr=1,painted=-1,currentScene:Scene='pour';
    const cache=new Map<number,HTMLImageElement>();
    const sourceRoot=variant==='desktop'?'/flow/desktop':'/flow';
    const cacheLimit=variant==='desktop'?28:40;
    const lookAhead=variant==='desktop'?10:14;
    const phone=window.matchMedia('(max-width:600px)');
    const tablet=window.matchMedia('(max-width:1100px)');
    document.body.classList.add('loading');
    const resize=()=>{
      // Keep the last visible image on screen while the frame for the new
      // viewport is decoded. Resetting canvas dimensions otherwise flashes black.
      const still=document.createElement('canvas');
      if(painted>=0&&canvas.width&&canvas.height){
        still.width=canvas.width;still.height=canvas.height;
        still.getContext('2d')?.drawImage(canvas,0,0);
      }
      width=framePanel.clientWidth;height=framePanel.clientHeight;
      dpr=Math.min(devicePixelRatio||1,1.15,manifest?Math.min(manifest.width/Math.max(1,width),manifest.height/Math.max(1,height)):1.15);
      canvas.width=Math.round(width*dpr);canvas.height=Math.round(height*dpr);
      drawing.setTransform(dpr,0,0,dpr,0,0);
      if(still.width)drawing.drawImage(still,0,0,width,height);
      painted=-1;draw(desired);
    };
    const request=(index:number)=>{
      if(!manifest||index<0||index>=manifest.frameCount||cache.has(index))return;
      const image=new Image();image.decoding='async';cache.set(index,image);
      image.onload=()=>{if(!alive)return;if(index===0)setReadyVariant(variant);if(index===desired)draw(desired)};
      image.onerror=()=>cache.delete(index);
      image.src=`${sourceRoot}/frames/frame_${String(index).padStart(4,'0')}.webp`;
      while(cache.size>cacheLimit){
        const oldest=cache.keys().next().value;
        if(oldest===undefined)break;
        const stale=cache.get(oldest);
        cache.delete(oldest);
        if(stale&&!stale.complete){stale.onload=null;stale.onerror=null;stale.removeAttribute('src')}
      }
    };
    function draw(raw:number){
      if(!manifest)return;
      const index=Math.round(clamp(raw,0,manifest.frameCount-1));
      if(index===desired&&painted===index)return;
      const direction=index>=desired?1:-1;desired=index;
      const cached=cache.get(index);
      if(cached){cache.delete(index);cache.set(index,cached)}
      request(index);
      for(let step=1;step<=lookAhead;step++)request(index+step*direction);
      for(let step=1;step<=4;step++)request(index-step*direction);
      let image=cache.get(index);
      let imageIndex=index;
      if(!image?.complete||!image.naturalWidth){
        image=undefined;
        for(let step=1;step<=2&&!image;step++){
          const candidateIndex=index-step*direction;
          const candidate=cache.get(candidateIndex);
          if(candidate?.complete&&candidate.naturalWidth&&(painted<0||(direction>0?candidateIndex>=painted:candidateIndex<=painted))){
            image=candidate;imageIndex=candidateIndex;
          }
        }
      }
      if(image?.complete&&image.naturalWidth&&width&&height&&imageIndex!==painted){
        drawing.clearRect(0,0,width,height);
        if(variant==='desktop'){
          const scale=Math.max(width/image.naturalWidth,height/image.naturalHeight);
          const sourceWidth=width/scale,sourceHeight=height/scale;
          drawing.drawImage(image,(image.naturalWidth-sourceWidth)/2,(image.naturalHeight-sourceHeight)/2,sourceWidth,sourceHeight,0,0,width,height);
        }else drawing.drawImage(image,0,0,width,height);
        painted=imageIndex;
      }
      const visualIndex=painted>=0?painted:index;
      const time=visualIndex/manifest.fps;
      let x=.65;
      x=lerp(x,.62,smooth(phase(time,3.8,5.3)));
      x=lerp(x,.65,smooth(phase(time,8.0,9.6)));
      x=lerp(x,.63,smooth(phase(time,12.1,13.8)));
      if(phone.matches)x=.5;
      else if(tablet.matches)x=.5+(x-.5)*.28;
      framePanel.style.left=variant==='desktop'?'0':`${x*100}%`;
      const carry=phase(time,8.78,9.15)*(1-phase(time,12.15,13.1));
      glassCarry.style.opacity=String(carry*.9);
      glassCarry.style.left=`${lerp(40,12,smooth(phase(time,8.78,10.2)))}%`;
      glassCarry.style.transform=`translateX(-50%) translateY(${lerp(0,20,smooth(phase(time,9,11)))}px) scale(${lerp(.9,.62,smooth(phase(time,9,11)))})`;
      stageElement.style.setProperty('--film-progress',String(visualIndex/(manifest.frameCount-1)));
      stageElement.dataset.frame=String(visualIndex);
      const next=sceneAt(time,manifest.beats);
      if(next!==currentScene){currentScene=next;setScene(next)}
    }
    drawRef.current=draw;
    const observer=new ResizeObserver(resize);observer.observe(framePanel);observer.observe(stageElement);
    fetch(`${sourceRoot}/manifest.json`).then(r=>{if(!r.ok)throw new Error('Video frames unavailable');return r.json() as Promise<Manifest>}).then(data=>{
      if(!alive)return;
      manifest=data;manifestRef.current=data;resize();
      for(let index=0;index<(variant==='desktop'?12:16);index++)request(index);
    }).catch(error=>console.error(error));
    return()=>{alive=false;observer.disconnect();manifestRef.current=null;drawRef.current=()=>{};document.body.classList.remove('loading')};
  },[variant]);

  useEffect(()=>{
    if(readyVariant!==variant||!splashDone)return;
    const track=trackRef.current;if(!track)return;
    const data=manifestRef.current;if(!data)return;
    document.body.classList.remove('loading');
    const minTraverseSeconds=5;
    const reducedMotion=window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    let active=true,frameCount=data.frameCount,position=0,goal=0,raf=0,lastTick=0,lastDirection=0,footerShown=false,controlling=false;
    let touchY:number|undefined;
    let storyStart=0,storyDistance=1,footerStart=Infinity;
    const measure=()=>{
      storyStart=track.getBoundingClientRect().top+window.scrollY;
      storyDistance=Math.max(1,track.offsetHeight-window.innerHeight);
      footerStart=(footerRef.current?.getBoundingClientRect().top??Infinity)+window.scrollY;
    };
    const updateFooter=()=>{
      const next=window.scrollY>=footerStart-72;
      if(next!==footerShown){footerShown=next;setFooterActive(next)}
    };
    const render=()=>{
      drawRef.current(videoProgress(clamp(position/storyDistance),data)*(frameCount-1));
    };
    const tick=(now:number)=>{
      raf=0;
      const elapsed=lastTick?Math.min((now-lastTick)/1000,.05):0;
      lastTick=now;
      const step=storyDistance/minTraverseSeconds*elapsed;
      const remaining=goal-position;
      position+=Math.sign(remaining)*Math.min(Math.abs(remaining),step);
      window.scrollTo(0,storyStart+position);
      updateFooter();
      render();
      if(Math.abs(goal-position)>.25)raf=requestAnimationFrame(tick);
      else{position=goal;lastTick=0;lastDirection=0;controlling=false;window.scrollTo(0,storyStart+position);updateFooter();render()}
    };
    const queue=(delta:number,event:Event)=>{
      if(!frameCount||reducedMotion||!delta)return false;
      const current=window.scrollY-storyStart;
      if(current<-.5||current>storyDistance+.5)return false;
      if((current<=0&&delta<0)||(current>=storyDistance&&delta>0))return false;
      if(event.cancelable)event.preventDefault();
      const direction=Math.sign(delta);
      if(!raf){position=clamp(current,0,storyDistance);goal=position}
      if(lastDirection&&direction!==lastDirection)goal=position;
      lastDirection=direction;
      goal=clamp(goal+delta,0,storyDistance);
      controlling=true;
      if(!raf)raf=requestAnimationFrame(tick);
      return true;
    };
    const onWheel=(event:WheelEvent)=>{
      const unit=event.deltaMode===1?16:event.deltaMode===2?window.innerHeight:1;
      queue(event.deltaY*unit,event);
    };
    const onTouchStart=(event:TouchEvent)=>{touchY=event.touches[0]?.clientY};
    const onTouchEnd=()=>{touchY=undefined};
    const onTouchMove=(event:TouchEvent)=>{
      const nextY=event.touches[0]?.clientY;
      if(nextY===undefined||touchY===undefined)return;
      const delta=(touchY-nextY)*1.35;
      touchY=nextY;
      queue(delta,event);
    };
    const onKeyDown=(event:KeyboardEvent)=>{
      if(event.altKey||event.ctrlKey||event.metaKey||event.target instanceof HTMLInputElement||event.target instanceof HTMLTextAreaElement||event.target instanceof HTMLSelectElement)return;
      const delta=event.key==='ArrowDown'?72:event.key==='ArrowUp'?-72:event.key==='PageDown'?window.innerHeight*.85:event.key==='PageUp'?-window.innerHeight*.85:event.key===' '?(event.shiftKey?-1:1)*window.innerHeight*.85:0;
      queue(delta,event);
    };
    const onScroll=()=>{
      if(!frameCount)return;
      const physical=window.scrollY-storyStart;
      const escapingForward=position>=storyDistance-.5&&physical>storyDistance;
      const escapingBackward=position<=.5&&physical<0;
      const deviation=physical-position;
      if(!reducedMotion&&!escapingForward&&!escapingBackward&&Math.abs(deviation)>20){
        const direction=Math.sign(deviation);
        if(lastDirection&&direction!==lastDirection)goal=position;
        lastDirection=direction;
        goal=clamp(goal+deviation,0,storyDistance);
        controlling=true;
        window.scrollTo(0,storyStart+position);
        if(!raf)raf=requestAnimationFrame(tick);
      }else if(!controlling){
        position=clamp(physical,0,storyDistance);goal=position;
      }
      updateFooter();
      render();
    };
    const sync=()=>{
      if(!frameCount)return;
      if(raf)cancelAnimationFrame(raf);
      raf=0;lastTick=0;lastDirection=0;controlling=false;
      measure();
      position=clamp(window.scrollY-storyStart,0,storyDistance);goal=position;
      updateFooter();
      render();
    };
    window.addEventListener('scroll',onScroll,{passive:true});
    window.addEventListener('wheel',onWheel,{passive:false});
    window.addEventListener('touchstart',onTouchStart,{passive:true});
    window.addEventListener('touchmove',onTouchMove,{passive:false});
    window.addEventListener('touchend',onTouchEnd);
    window.addEventListener('keydown',onKeyDown);
    window.addEventListener('resize',sync);
    window.visualViewport?.addEventListener('resize',sync);
    window.addEventListener('orientationchange',sync);
    document.addEventListener('visibilitychange',sync);
    sync();
    requestAnimationFrame(()=>{if(active)sync()});
    return()=>{
      active=false;if(raf)cancelAnimationFrame(raf);
      window.removeEventListener('scroll',onScroll);
      window.removeEventListener('wheel',onWheel);
      window.removeEventListener('touchstart',onTouchStart);
      window.removeEventListener('touchmove',onTouchMove);
      window.removeEventListener('touchend',onTouchEnd);
      window.removeEventListener('keydown',onKeyDown);
      window.removeEventListener('resize',sync);
      window.visualViewport?.removeEventListener('resize',sync);
      window.removeEventListener('orientationchange',sync);
      document.removeEventListener('visibilitychange',sync);
    };
  },[readyVariant,variant,splashDone]);

  const goToDunk=(event:React.MouseEvent<HTMLAnchorElement>)=>{
    event.preventDefault();
    window.scrollTo({top:window.innerHeight*2.4,behavior:'auto'});
  };
  const goToStart=(event:React.MouseEvent<HTMLAnchorElement>)=>{
    event.preventDefault();
    window.scrollTo({top:0,behavior:'auto'});
  };

  return <div className={`film-site variant-${variant} scene-${scene}${footerActive?' footer-active':''}`}>
    <header className="film-nav"><a href="#top" onClick={goToStart}>Orū Tea</a><span>CTC BLACK TEA</span><a className="film-nav-order" href="mailto:hello@orutea.com?subject=Or%C5%AB%20Tea%20order">ORDER NOW ↗</a></header>
    <main><div ref={trackRef} className="film-track"><section id="top" ref={stageRef} className="film-stage" aria-label="From chai to finished tea">
      <div className="film-backdrop film-backdrop-pour" aria-hidden="true"/>
      <div className="film-backdrop film-backdrop-dunk" aria-hidden="true"/>
      <div className="film-backdrop film-backdrop-rollers" aria-hidden="true"/>
      <div className="film-backdrop film-backdrop-jar" aria-hidden="true"/>
      <div className="film-glow" aria-hidden="true"/>
      <div className="film-copy film-copy-pour"><p className="film-eyebrow">01 / THE RITUAL</p><h1>From the hills<br/><em>to the tea kadai.</em></h1><p>Watch a strong glass of chai come to life, one pour at a time.</p><a className="film-pill" href="#story" onClick={goToDunk}>EXPLORE THE STORY <span>↘</span></a></div>
      <div className="film-copy film-copy-dunk" id="story"><p className="film-eyebrow">02 / CHAI TIME</p><h2>Made for<br/><em>dunking.</em></h2><p>A glass of strong chai, a butter biscuit, one slow dip.</p></div>
      <div className="film-copy film-copy-rollers"><p className="film-eyebrow">03 / CRUSH · TEAR · CURL</p><h2>Pressed into<br/><em>strength.</em></h2><p>Fresh leaves meet steel rollers and become the bold tea behind every cup.</p></div>
      <div className="film-copy film-copy-jar"><p className="film-eyebrow">04 / THE FINISH</p><h2>Kadak<br/><em>strong.</em></h2><p>From the first pour to the finished tea.</p><a className="film-pill" href="mailto:hello@orutea.com?subject=Or%C5%AB%20Tea%20order">ORDER NOW <span>↗</span></a></div>
      <div ref={panelRef} className="film-panel"><canvas ref={canvasRef} aria-label="Tea pours into a glass, a biscuit dips, leaves pass through rollers, and a jar fills"/><span className="film-panel-edge"/></div>
      <img ref={glassRef} className="carry-glass" src="/flow/glass-cutout.webp" alt="The same glass of chai carried into the tea-making scene"/>
      <div className="film-timeline" aria-hidden="true"><span/></div><span className="film-scroll-hint">SCROLL TO FOLLOW THE FLOW ↓</span>
    </section></div></main>
    <footer ref={footerRef} className="film-footer"><div><span className="film-footer-mark">Orū Tea</span><h2>From the hills<br/><em>to the tea kadai.</em></h2><a className="film-pill dark" href="mailto:hello@orutea.com?subject=Or%C5%AB%20Tea%20order">ORDER NOW ↗</a></div><div className="film-footer-links"><div><b>SHOP</b><a href="mailto:hello@orutea.com?subject=CTC%20Black%20Tea">CTC Black Tea</a><a href="mailto:hello@orutea.com?subject=Gift%20a%20jar">Gift a jar</a><a href="mailto:hello@orutea.com?subject=Wholesale">Wholesale</a></div><div><b>HOUSE</b><a href="#story" onClick={goToDunk}>Our story</a><a href="#story" onClick={goToDunk}>Brewing guide</a><a href="#story" onClick={goToDunk}>Journal</a></div><div><b>SAY HELLO</b><a href="https://instagram.com/">Instagram</a><a href="https://wa.me/">WhatsApp</a><a href="mailto:hello@orutea.com">Contact</a></div></div><small>© 2026 ORŪ TEA</small></footer>
    {!splashDone&&<Splash done={finishSplash} ready={readyVariant===variant} variant={variant}/>}
  </div>;
}
