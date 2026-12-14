'use strict';
(() => {
  const media=window.HUWMM_MEDIA||{}, data=window.HUWMM_CONTRACT;
  const reduce=matchMedia('(prefers-reduced-motion: reduce)');
  const svg='http://www.w3.org/2000/svg';
  const $=id=>document.getElementById(id);
  const icons={
    play:'M7 4l9 6-9 6z',pause:'M7 5v10m6-10v10',
    replay:'M4 8a6.5 6.5 0 1 1 .4 6M4 3v5h5',
    full:'M3 8V3h5m4 0h5v5m0 4v5h-5m-4 0H3v-5',
    source:'M6 14l8-8M5 6h9v9'
  };
  function E(tag,cls='',label=''){
    const el=document.createElement(tag);
    if(cls)el.className=cls;if(label)el.textContent=label;return el;
  }
  function S(tag,attributes){
    const el=document.createElementNS(svg,tag);
    for(const [k,v] of Object.entries(attributes))el.setAttribute(k,v);return el;
  }
  function icon(name){
    const n=S('svg',{viewBox:'0 0 20 20',width:'17',height:'17','aria-hidden':'true'});
    n.append(S('path',{d:icons[name]}));return n;
  }
  function image(key,alt,eager=false){
    const spec=media[key];
    if(!spec)return E('span','asset-unavailable','Media unavailable');
    const node=E('img');node.alt=alt;node.src=spec.src;node.width=spec.width;node.height=spec.height;
    node.decoding='async';node.loading=eager?'eager':'lazy';return node;
  }
  function clip(key,label){
    const spec=media[key];
    if(!spec)return null;
    const v=E('video');v.muted=true;v.defaultMuted=true;v.playsInline=true;v.preload=key==='paired'?'auto':'none';
    if(key==='hero-world'||key==='paired'){v.src=spec.src;}
    else {
      v.preload='none';v.src=spec.src;
      const load=new IntersectionObserver(entries=>{
        if(entries.some(e=>e.isIntersecting)){
          load.disconnect();
          if(v.isConnected && v.readyState<1 && v.paused)v.preload='auto';
        }
      },{rootMargin:'420px 0px'});
      v._release=()=>load.disconnect();load.observe(v);
    }
    if(spec.poster)v.poster=spec.poster;
    v.setAttribute('aria-label',label);v.setAttribute('disablepictureinpicture','');
    return {v,spec};
  }
  function button(kind,label,visible=false){
    const b=E('button','control');b.type='button';
    labelButton(b,kind,label,visible);return b;
  }
  function labelButton(b,kind,label,visible){
    b.title=label;b.setAttribute('aria-label',label);b.replaceChildren(icon(kind));
    if(visible)b.append(E('span','btn-label',label));
  }
  function displayTime(p,d){return (Number.isFinite(p)?p:0).toFixed(1)+' / '+(Number.isFinite(d)?d:0).toFixed(1)+' s';}
  // The combined film has a single clock. Visibility can suspend the clock
  // without changing the viewer's play/pause choice.
  function overviewPlayback(v,host,update){
    let intent='auto', selected=false, visible=false, pageActive=true;
    let scrubbing=false, handedOff=false, blocked=false;
    let pending=null, hold=0;
    const allowed=()=>selected && visible && pageActive && !document.hidden &&
      !scrubbing && !handedOff && !blocked &&
      (intent==='play'||(intent==='auto'&&!reduce.matches));
    const running=()=>!!hold || !!pending || (!v.paused && !v.ended);
    function cancelHold(){
      if(hold)clearTimeout(hold);
      hold=0;
    }
    function suspend(){
      pending=null;
      cancelHold();
      v.pause();
      update();
    }
    function reconcile(){
      if(!allowed()){suspend();return;}
      if(hold || pending || !v.paused)return;
      if(v.ended)v.currentTime=0;
      const attempt=v.play();
      pending=attempt;
      attempt.then(()=>{
        if(pending!==attempt)return;
        pending=null;
        if(!allowed())suspend();
        else update();
      },()=>{
        // A later action may already have superseded this request.
        if(pending!==attempt)return;
        pending=null;
        blocked=true;
        update();
      });
    }
    function refresh(){
      const r=host.getBoundingClientRect();
      visible=!!r.width && !!r.height && r.bottom>0 && r.top<innerHeight &&
        (!document.fullscreenElement||document.fullscreenElement===host);
      if(!visible)handedOff=false;
      reconcile();
    }
    function pause(){intent='pause';suspend();}
    function start(replay=false){
      intent='play';
      handedOff=blocked=false;
      cancelHold();
      if(replay || v.ended)v.currentTime=0;
      refresh();
    }
    v.addEventListener('ended',()=>{
      if(!v.ended||!allowed()||hold)return;
      pending=null;
      hold=setTimeout(()=>{
        hold=0;
        if(!allowed())return;
        v.currentTime=0;
        reconcile();
      },600);
      update();
    });
    v.addEventListener('playing',()=>{if(!allowed())suspend();});
    new IntersectionObserver(refresh).observe(host);
    document.addEventListener('visibilitychange',refresh);
    document.addEventListener('fullscreenchange',refresh);
    window.addEventListener('pageshow',()=>{pageActive=true;refresh();});
    window.addEventListener('pagehide',()=>{pageActive=false;suspend();});
    window.addEventListener('hashchange',refresh);
    reduce.addEventListener('change',()=>{
      if(intent==='play'&&reduce.matches)intent='auto';
      reconcile();
    });
    return {
      running, pause,
      toggle:()=>running()?pause():start(),
      replay:()=>start(true),
      select(on){selected=on;handedOff=false;refresh();},
      handoff(){handedOff=visible;suspend();},
      grab(){scrubbing=true;suspend();},
      release(){scrubbing=false;refresh();}
    };
  }
  const visiblePlayers=new WeakMap();
  const managed=new WeakMap();
  const quiet=new IntersectionObserver(entries=>{
    for(const e of entries){
      if(!e.isIntersecting)visiblePlayers.get(e.target)?.pause();
    }
  },{rootMargin:'120px 0px'});
  function controls(primary,followers,container,{shared=false,featured=false}={}){
    const row=E('div','controls'), v=primary.v, length=primary.spec.duration;
    row.setAttribute('role','group');row.setAttribute('aria-label',shared?'Shared time controls':'Playback controls');
    const play=button('play','Play',shared),replay=button('replay','Replay from start'),fullscreen=button('full','Full screen');
    const bar=E('input','seek');bar.type='range';bar.min='0';bar.step='.001';bar.max=String(length);bar.value='0';
    bar.setAttribute('aria-label',shared?'Shared timeline':'Playback timeline');
    const time=E('span','time',displayTime(0,length));
    const playback=featured?overviewPlayback(v,container,applyState):null;
    if(playback)managed.set(v,playback);
    else{visiblePlayers.set(container,v);quiet.observe(container);}
    const paint=()=>{if(!v.paused){
      for(const other of document.querySelectorAll('main video')) {
        if(other!==v && !other.closest('#hero-backdrop') && !followers.some(f=>other===f.v)){
          if(managed.has(other))managed.get(other).handoff();
          else other.pause();
        }
      }
    }};
    v.addEventListener('play',paint);
    let raf=0,pending=null;
    function sync(hard=false,clock=v.currentTime){
      if(!container.isConnected||!v.isConnected)return;
      for(const p of followers){
        const f=p.v;
        if(!v.paused && f.preload==='none')f.preload='auto';
        if(f.error||!Number.isFinite(f.duration))continue;
        const t=Math.max(0,Math.min(clock,f.duration));
        const drift=Math.abs(f.currentTime-t);
        if((hard&&drift>.010)||(!f.seeking&&drift>.075)){
          try{f.currentTime=t;}catch{}
        }
        if(v.paused||v.ended){if(!f.paused)f.pause();}
        else if(f.paused)f.play().catch(()=>{});
      }
    }
    function redraw(t=v.currentTime){
      const d=Number.isFinite(v.duration)?v.duration:length;
      const now=v.currentTime;
      bar.max=String(d);bar.value=String(now);bar.style.setProperty('--played',(d?100*now/d:0)+'%');
      row.style.setProperty('--progress', (d?now/d:0)+'turn');
      const str=displayTime(now,d);
      if(time.textContent!==str){time.textContent=str;bar.setAttribute('aria-valuetext',str);}
      sync(false,t);
    }
    function tick(){
      redraw();
      if(!v.paused&&!v.ended&&container.isConnected)raf=requestAnimationFrame(tick);
    }
    function applyState(){
      const on=!v.paused&&!v.ended;
      const active=playback?playback.running():on;
      labelButton(play,active?'pause':'play',active?'Pause':'Play',shared);
      cancelAnimationFrame(raf); if(on)raf=requestAnimationFrame(tick);
      sync(true);redraw();
    }
    function seek(t){
      if(!Number.isFinite(v.duration)){pending=t;if(v.preload==='none' && v.getBoundingClientRect().top<innerHeight+240)v.preload='auto';return;}
      t=Math.min(v.duration,Math.max(0,t));v.currentTime=t;sync(true,t);redraw();
    }
    function pause(){if(playback)playback.pause();else v.pause();}
    function toggle(){
      if(playback){playback.toggle();return;}
      if(v.paused||v.ended){if(v.ended)seek(0);v.play().catch(()=>{});sync(true);}
      else{v.pause();followers.forEach(x=>x.v.pause());sync(true);}
    }
    for(const peer of followers){
      peer.v.addEventListener('loadedmetadata',()=>sync(true));
      peer.v.addEventListener('seeked',()=>{if(v.isConnected&&v.paused&&!v.seeking)sync(true);});
    }
    v.addEventListener('loadedmetadata',()=>{if(pending!==null){const t=pending;pending=null;seek(t);}redraw();});
    for(const k of ['seeking','seeked'])v.addEventListener(k,()=>{sync(true);redraw();});
    for(const k of ['play','playing','pause','ended'])v.addEventListener(k,applyState);
    v.addEventListener('timeupdate',()=>redraw());
    play.addEventListener('click',toggle);
    replay.addEventListener('click',()=>{if(playback){playback.replay();return;}seek(0);v.play().catch(()=>{});sync(true,0);});
    let resume=false;
    function grab(){
      if(playback){playback.grab();return;}
      resume=!v.paused;
      if(resume)v.pause();
    }
    function release(){
      if(playback){playback.release();return;}
      if(resume){resume=false;v.play().catch(()=>{});}
    }
    bar.addEventListener('pointerdown',e=>{grab();bar.setPointerCapture(e.pointerId);});
    bar.addEventListener('lostpointercapture',release);
    bar.addEventListener('input',()=>seek(+bar.value));
    bar.addEventListener('keydown',e=>{
      if(['ArrowLeft','ArrowRight'].includes(e.key)){
        e.preventDefault();pause();step(e.key==='ArrowLeft'?-1:1);
      }
    });
    function step(dir){
      const fps=primary.spec.fps||10;
      seek((Math.max(0,Math.min(Math.ceil(length*fps)-1,Math.floor(v.currentTime*fps+1e-5))+dir)+.06)/fps);
    }
    
    fullscreen.addEventListener('click',()=>{
      if(document.fullscreenElement===container){document.exitFullscreen().catch(()=>{});return;}
      if(container.requestFullscreen)container.requestFullscreen().catch(()=>{try{v.webkitEnterFullscreen?.();}catch{}});
      else try{v.webkitEnterFullscreen?.();}catch{}
    });
    row.append(play);
    if(shared)row.append(E('span','time-name','Shared time'));
    else row.append(replay);
    if(featured){
      row.id='pair-actions';
      row.setAttribute('aria-label','Generated video controls');
      $('pair-time').append(time);
    }else row.append(bar,time);
    if(shared)row.append(replay);
    row.append(fullscreen);
    return {row,seek,toggle,pause,step,grab,release,playback,position:()=>pending??v.currentTime,stop:()=>{quiet.unobserve(container);v._release?.();v.pause();followers.forEach(f=>{f.v._release?.();f.v.pause();});cancelAnimationFrame(raf);},video:v};
  }
  function player(host,c,others=[]){
    if(!c){host.replaceChildren(E('span','asset-unavailable','Video unavailable'));return null;}
    const root=E('div','player');root.style.setProperty('--film-aspect',c.spec.width+' / '+c.spec.height);
    host.replaceChildren(root);root.append(c.v);
    const con=controls(c,others,root);root.append(con.row);c.v.addEventListener('click',con.toggle);return con;
  }
  for(const x of document.querySelectorAll('[data-image]'))x.append(image(x.dataset.image,x.dataset.alt,x.classList.contains('teaser-media')));
  const mot=[['mot-rgb','mot-v-rgb','Observed first-person RGB'],['mot-body','mot-v-body','Ground-truth physical motion'],['mot-camera','mot-v-camera','Measured camera track and frustum']]
    .map(([id,key,name])=>{const c=clip(key,name);if(c)$(id).append(c.v);return c;});
  const shot=controls(mot[0],mot.slice(1),$('figure1'),{shared:true});
  $('mot-controls').append(shot.row);

  const nav=$('nav'),links=$('nav-links'),hlinks=[...links.querySelectorAll('a')];
  const sections=hlinks.map(x=>$(x.hash.slice(1)));
  const navSlides=new ResizeObserver(()=>place(links,links.querySelector('[aria-current]')));
  navSlides.observe(links);
  for(const a of hlinks)navSlides.observe(a);
  function place(host,a){
    if(!a||!host)return;
    for(const [key,val] of [['x',a.offsetLeft],['y',a.offsetTop],['w',a.offsetWidth],['h',a.offsetHeight]])
      host.style.setProperty('--sel-'+key,val+'px');
  }
  // Calculate the resting footprint, even while the outer wrapper is moving.
  // Extra clearance on the way out prevents oscillation at a control's edge.
  const navFrame=nav.parentElement;
  function clearControls(){
    const box=nav.getBoundingClientRect();
    const top=box.top-navFrame.getBoundingClientRect().top+navFrame.offsetTop;
    const gap=navFrame.classList.contains('yielding')?18:10;
    let conflict=false;
    for(const control of document.querySelectorAll('main [role="tablist"],main .controls,main .strip,main .cap-labels,#keyframes,.q-pager')){
      const r=control.getBoundingClientRect();
      if(r.width && r.height && r.left<box.right && r.right>box.left &&
          r.bottom>top-gap && r.top<top+box.height+gap){
        conflict=true;
        break;
      }
    }
    navFrame.classList.toggle('yielding',conflict);
  }
  let pendingScroll=false,tight=false,active=-1;
  function scroll(){
    pendingScroll=false;
    const top=window.scrollY,len=document.documentElement.scrollHeight-window.innerHeight;
    $('read-progress').style.transform='scaleX('+(len>0?Math.min(1,Math.max(0,top/len)):0)+')';
    tight=tight?top>52:top>82;nav.classList.toggle('compact',tight);
    let i=0;
    for(let j=1;j<sections.length;j++)if(sections[j].getBoundingClientRect().top<=Math.min(175,innerHeight*.3))i=j;
    if(len>0&&top>=len-5)i=sections.length-1;
    if(i!==active){
      active=i;
      hlinks.forEach((l,j)=>{if(j===i)l.setAttribute('aria-current','location');else l.removeAttribute('aria-current');});
    }
    place(links,hlinks[i]);
    clearControls();
  }
  function enqueue(){if(!pendingScroll){pendingScroll=true;requestAnimationFrame(scroll);}}
  addEventListener('scroll',enqueue,{passive:true});addEventListener('resize',enqueue,{passive:true});
  new ResizeObserver(enqueue).observe(document.body);
  document.fonts?.ready.then(enqueue);
  nav.addEventListener('transitionend',enqueue);
  document.addEventListener('animationend',enqueue);
  document.addEventListener('fullscreenchange',enqueue);
  scroll();

  const h=clip('hero-world','Ground-truth motion and synchronized ego clips');
  if(h){
    const v=h.v, toggle=$('ambient');v.loop=true;v.preload=reduce.matches?'none':'auto';
    v.autoplay=!reduce.matches;v.setAttribute('playsinline','');v.setAttribute('muted','');v.setAttribute('aria-hidden','true');$('hero-backdrop').append(v);
    let visible=true,enabled=!reduce.matches,blocked=false;
    const show=()=>{
      const playing=enabled&&!blocked;
      labelButton(toggle,playing?'pause':'play',playing?'Pause background video':'Play background video');
    };
    const run=()=>{
      const want=enabled&&visible&&!document.hidden;
      if(!want){v.pause();return;}
      if(!v.paused)return;
      v.play().then(()=>{blocked=false;show()}).catch(err=>{
        if(err.name!=='AbortError'){blocked=true;show();}
      });
    };
    toggle.addEventListener('click',()=>{enabled=blocked||!enabled;blocked=false;run();show()});
    new IntersectionObserver(([e])=>{visible=e.isIntersecting;run();}).observe($('overview'));
    document.addEventListener('visibilitychange',run);window.addEventListener('pageshow',run);v.addEventListener('canplay',()=>{if(!blocked)run();});
    v.addEventListener('playing',()=>{if(!enabled||!visible||document.hidden)v.pause();});
    reduce.addEventListener('change',()=>{enabled=!reduce.matches;run();show()});
    show();run();
  }

  const enter=new IntersectionObserver(entries=>{
    for(const e of entries){
      if(e.isIntersecting){if(!reduce.matches&&!e.target.classList.contains('arriving')){
          e.target.classList.toggle('from-above',e.boundingClientRect.top<0);e.target.classList.add('arriving');
        }}
      else e.target.classList.remove('arriving');
    }
  },{threshold:.14,rootMargin:'15px 0px'});
  document.querySelectorAll('.reveal').forEach(x=>enter.observe(x));
  const geometry=new ResizeObserver(es=>{for(const e of es)place(e.target,e.target.querySelector('[aria-selected="true"]'));});
  function tabs(host,items,panel,onPick,{ordinal=false,render=null,initial=0}={}){
    let pick=0;geometry.unobserve(host);
    host.replaceChildren(E('span','slider initial'));
    host.onpointerdown=e=>{if(e.target.closest('button'))host.classList.add('pressing');};
    host.onpointercancel=host.onpointerleave=host.onpointerup=()=>host.classList.remove('pressing');
    const indicator=host.firstChild;indicator.setAttribute('aria-hidden','true');
    const controls=items.map((it,i)=>{
      const b=E('button');b.type='button';b.id=host.id+'-'+i;b.setAttribute('role','tab');
      b.setAttribute('aria-controls',panel.id);
      if(render)render(b,it,i);
      else{
        if(ordinal)b.append(E('b','ordinal',String(i+1).padStart(2,'0')));
        b.append(document.createTextNode(it.label||it.name||it));
      }
      b.addEventListener('click',()=>{if(i!==pick)select(i);});
      b.addEventListener('keydown',e=>{
        let a;
        if(e.key==='ArrowLeft'||e.key==='ArrowUp')a=(pick+items.length-1)%items.length;
        if(e.key==='ArrowRight'||e.key==='ArrowDown')a=(pick+1)%items.length;
        if(e.key==='Home')a=0;if(e.key==='End')a=items.length-1;
        if(a!==undefined){e.preventDefault();select(a);controls[a].focus();}
      });
      host.append(b);return b;
    });
    function select(i){
      pick=i;
      controls.forEach((b,j)=>{b.tabIndex=j===i?0:-1;b.setAttribute('aria-selected',String(j===i));});
      panel.setAttribute('aria-labelledby',controls[i].id);place(host,controls[i]);onPick(i,items[i]);
    }
    select(initial);geometry.observe(host);requestAnimationFrame(()=>indicator.classList.remove('initial'));
    return i=>{if(i!==pick)select(i);};
  }

  // Each strip uses only frames from its own video. Pointer position and
  // playback share a single media clock, including scrubs before metadata.
  function strip(controller,files,name,frames,before=controller.row){
    const deck=E('div','strip'), v=controller.video;
    const rows=E('div','stills');
    for(const file of files){
      const im=E('img');im.alt='';im.src='media/'+file+'.jpg';im.draggable=false;rows.append(im);
    }
    const cursor=E('i','cursor');
    deck.tabIndex=0;deck.setAttribute('role','slider');
    deck.setAttribute('aria-label',name);
    deck.setAttribute('aria-valuemin','1');deck.setAttribute('aria-valuemax',String(frames));
    const tip=E('span','at-time');
    tip.setAttribute('aria-hidden','true');
    deck.append(rows,cursor,tip);
    function label(f){
      const n=Math.max(0,Math.min(frames-1,f));
      tip.textContent=(n/10).toFixed(1)+' s';
      deck.style.setProperty('--hover-x',((n+.5)*100/frames)+'%');
    }
    deck.addEventListener('focus',()=>label(Math.floor(v.currentTime*10)));
    let raf=0, dragging=false;
    const draw=()=>{
      const n=Math.min(frames-1,Math.floor(v.currentTime*10+1e-5));
      const dt=Math.max(0,Math.min(1,v.currentTime/(frames/10)));
      deck.style.setProperty('--point',100*dt+'%');
      deck.setAttribute('aria-valuenow',String(n+1));if(deck.matches(':focus-visible'))label(n);
      deck.setAttribute('aria-valuetext',v.currentTime.toFixed(1)+' seconds');
    };
    const tick=()=>{cancelAnimationFrame(raf);draw();if(!v.paused&&!v.ended)raf=requestAnimationFrame(tick);};
    for(const k of ['pause','play','seeking','seeked','ended'])v.addEventListener(k,tick);
    const scrub=e=>{
      const r=deck.getBoundingClientRect(),f=Math.floor(frames*(e.clientX-r.left)/r.width);
      controller.seek((Math.max(0,Math.min(frames-1,f))+.05)/10);
    };
    deck.addEventListener('pointerdown',e=>{
      if(e.button!==0)return;
      deck.setPointerCapture(e.pointerId);controller.grab();dragging=true;scrub(e);
    });
    deck.addEventListener('pointermove',e=>{
      const r=deck.getBoundingClientRect();
      label(Math.floor((e.clientX-r.left)*frames/r.width));
      if(dragging)scrub(e);
    });
    deck.addEventListener('lostpointercapture',()=>{dragging=false;controller.release();});
    deck.addEventListener('keydown',e=>{
      const k=e.key;
      if(k===' '){controller.toggle();e.preventDefault();return;}
      if(!['Home','End','ArrowLeft','ArrowRight'].includes(k))return;
      e.preventDefault();controller.pause();
      if(k==='Home'||k==='End')controller.seek(k==='Home'?0:(frames-.95)/10);
      else controller.step(k==='ArrowLeft'?-1:1);
    });
    before.before(deck);draw();
  }
  const jo=clip('paired','Two generated videos on one clock. Predicted body and camera at left, recorded controls at right.');
  $('paired-film').append(jo.v);
  const pair=controls(jo,[],$('duet-pair'),{featured:true});
  document.querySelector('#duet-pair .outputs>div').after(pair.row);
  strip(pair,['joint-rgb-strip','guided-strip'],'Scrub both videos, bodies and camera paths',Math.round(jo.spec.duration*10),$('pair-time').firstElementChild);
  jo.v.onclick=pair.toggle;
  const leadSelect=tabs($('lead-tabs'),['Video generation','Motion from video'],$('lead-panel'),i=>{
    $('duet').hidden=!!i;$('first-motion').hidden=!i;
    pair.playback.select(i===0);

    repaint(i?$('first-motion'):$('duet'));
  });
  strip(shot,['shot-strip'],'Scrub the synchronized shot',45);
  for(const jump of $('figure1').querySelectorAll('[data-shot]')){
    jump.onclick=()=>{shot.video.pause();shot.seek(Number(jump.dataset.shot));};
  }
  for(const v of mot)v.v.onclick=shot.toggle;
  const focusTimes=[.305,2.405,3.505];
  const shotSelect=tabs($('shot-tabs'),['In time','In space'],$('shot-panel'),i=>{
    if(i){
      shot.video.pause();
      const t=shot.video.currentTime;
      const n=focusTimes.reduce((a,b,k)=>Math.abs(t-b)<Math.abs(t-focusTimes[a])?k:a,0);
      $('clock-figure').dispatchEvent(new CustomEvent('locate',{detail:n}));
    } else {
      shot.seek(focusTimes[Number($('clock-figure').dataset.active||0)]);
    }
    $('figure1').hidden=!!i;
    $('clock-figure').hidden=!i;
    repaint(i?$('clock-figure'):$('figure1'));
  },{initial:1});

  const mods=[['Video','video','rgb'],['Human motion','human','human'],['Camera (Ego)','camera','camera']];
  const colors=['#367c69','#386fa4','#a96a44'], Y=[50,150,250];
  const paths=new Map();
  for(let a=0;a<3;a++)for(let b=0;b<3;b++)if(a!==b){
    const d='M 3 '+Y[a]+' C 77 '+Y[a]+' 64 '+Y[b]+' 139 '+Y[b];
    const p=S('path',{d,stroke:colors[b],class:'flow-link',opacity:'0'});
    paths.set([a,b].join(),p);$('flow-links').append(p);
  }
  const streams=mods.map((_,i)=>{
    const before=S('path',{d:'M 0 '+Y[i]+' H 71',stroke:colors[i],class:'flow-stream'});
    const after=S('path',{d:'M 71 '+Y[i]+' H 141',stroke:colors[i],class:'flow-stream'});
    const end=S('circle',{cx:138,cy:Y[i],r:3.3,fill:colors[i]});
    $('flow-states').append(before,after,end);return [before,after,end];
  });
  let taskPlayer=null,taskPeers=[];
  function buildTask(i,d){
    const prev=$('figure2').dataset.task;
    const samePair=prev && (['jo','co'].includes(prev)===['jo','co'].includes(d.id));
    const offset=samePair && taskPlayer ? taskPlayer.position() : (i>1 ? (jo.v.ended?0:jo.v.currentTime) : .305);
    const resume=samePair && taskPlayer && !taskPlayer.video.paused;
    taskPlayer?.stop();taskPeers.forEach(x=>x.v.pause());
    taskPlayer=null;taskPeers=[];
    $('figure2').dataset.task=d.id;
    const go=$('task-go');
    go.href=i<2?'#results':'#lead-tabs';
    go.textContent=i<2?'View the full movement ↓':'Compare both modes ↑';
    go.onclick=()=>{if(i<2){if(taskPlayer)taskPlayer.video.pause();moveToResult('tea',at(4+frame(taskPlayer?.position()||0,7)));}else{leadSelect(0); if(taskPlayer){taskPlayer.video.pause();pair.seek(taskPlayer.position());}}};
    $('task-title').textContent=d.name;$('task-description').textContent=d.intro;$('task-note').textContent=d.note;
    const board=$('task-input');delete board.dataset.row;
    board.replaceChildren(E('span','empty'),E('b','time-label','Past context'),E('b','model-name','HuWMM'),E('b','time-label',d.interval));
    for(const [j,mod] of mods.entries()){
      const name=E('span','modality');name.append(E('i','mod-dot '+mod[1]),document.createTextNode(mod[0]));board.append(name);
      const past=E('div','time-cell');
      const disp=E('div','cell-visual');disp.append(image('cell-'+d.id+'-past-'+mod[2],d.past[j]+' '+mod[0]));
      past.append(disp,E('small','',d.past[j]));board.append(past,E("span","blank"));
      const useRecon=d.id==='re'&&j===0, showGiven=d.id==='co'&&j>0;
      const right=E('div','time-cell'+(useRecon||showGiven?'':(d.right[j]==='Not read'?' none':' target')));
      if(useRecon){
        const frame=E('div','cell-visual');
        frame.append(image('cell-re-present-rgb','Observed RGB'));
        right.append(frame);
      }
      if(showGiven){
        const f=clip('cell-co-future-'+mod[2],d.right[j]+' '+mod[0]);
        if(f){right.append(f.v);taskPeers.push(f);}
      }
      right.append(E('small','',d.right[j]==='Generated target'?'Generate':d.right[j]==='Not read'?'Not observed':d.right[j]));
      const highlight=()=>{
        board.dataset.row=String(j);
        $('flow').classList.add('isolating');
        for(const [k,p] of paths)p.classList.toggle('linked',k.endsWith(','+j));
        for(const [r,group] of streams.entries())for(const line of group)line.classList.toggle('linked',r===j);
      };
      const reset=()=>{delete board.dataset.row;$('flow').classList.remove('isolating');};
      for(const area of [right,name,past]){
        area.addEventListener('pointerenter',highlight);
        area.addEventListener('pointerleave',reset);
      }
      board.append(right);
    }
    const arrow=E('span','time-arrow','Time');arrow.append(E('i'));board.append(arrow);
    for(let j=0;j<streams.length;j++){
      const [a,b,c]=streams[j];
      a.setAttribute('class','flow-stream '+d.pastFlow[j]);
      b.setAttribute('class','flow-stream '+d.targetFlow[j]);
      c.setAttribute('opacity',d.targetFlow[j]==='absent'?'0':'1');
    }
    const active=new Set(d.paths.map(x=>x.join()));
    for(const [k,p] of paths)p.style.opacity=active.has(k)?'.64':'0';
    $('flow').classList.remove('isolating');const out=$('task-output');out.replaceChildren();
    const list=d.output.map(it=>[it,media[it.key]?.kind==='video'?clip(it.key,it.name):null]);
    for(const [it,c] of list)if(it.follow&&c)taskPeers.push(c);
    for(const [it,c] of list){
      const h=E('div','output-group'), box=E('div');
      h.append(E('p','output-head',it.name),box);out.append(h);
      if(c){
        if(it.follow){box.className='output-linked';box.append(c.v);}
        else{
          box.className='player';
          box.style.setProperty('--film-aspect',c.spec.width+' / '+c.spec.height);
          box.append(c.v);
          taskPlayer=controls(c,taskPeers,$('figure2'));
          c.v.addEventListener('click',taskPlayer.toggle);
        }
      }else{box.className='output-img';box.append(image(it.key,it.name));}
      if(it.labels){
        const caps=E('div','output-labels');it.labels.forEach(x=>caps.append(E('span','',x)));h.append(caps);
      }
    }
    if(taskPlayer){
      const buttons=taskPlayer.row;
      out.append(buttons);
      if(d.id==='jo'){
        const link=out.querySelector('.output-linked'),film=link.querySelector('video');
        const bodyOnly=E('div','physical-half');
        const camOnly=E('div','physical-half');
        const camera=E('canvas');
        camera.width=film.videoWidth/2||284;camera.height=240;
        camera.setAttribute('role','img');camera.setAttribute('aria-label','Generated camera dynamics');
        const ctx=camera.getContext('2d');
        function drawCamera(){
          if(film.readyState<2||!camera.isConnected)return;
          ctx.drawImage(film,284,0,284,240,0,0,284,240);
        }
        for(const event of ['loadeddata','seeked','timeupdate','pause'])film.addEventListener(event,drawCamera);
        if(film.requestVideoFrameCallback){
          const next=()=>{
            drawCamera();
            if(camera.isConnected)film.requestVideoFrameCallback(next);
          };
          film.requestVideoFrameCallback(next);
        }else{
          film.addEventListener('play',function paint(){
            drawCamera();if(!film.paused&&camera.isConnected)requestAnimationFrame(paint);
          });
        }
        film.setAttribute('aria-label','Generated human motion');
        bodyOnly.append(film); camOnly.append(camera);link.append(bodyOnly,camOnly);
        drawCamera();
        link.onclick=taskPlayer.toggle;
      }
      for(const video of out.querySelectorAll('video'))video.playsInline=true;
      taskPlayer.seek(offset);
      if(resume)taskPlayer.video.play().catch(()=>{});
    }
    repaint(out);
  }
  function repaint(el){
    el.classList.remove('fade-switch');
    if(!reduce.matches)requestAnimationFrame(()=>el.classList.add('fade-switch'));
  }
  const taskSelect=tabs($('task-tabs'),data.tasks,$('figure2'),buildTask,{initial:2,render:(b,d,i)=>{
    b.append(E('span','', ['Reconstruction','Forecasting','Joint generation','Motion-conditioned video'][i]));
  }});

  $('go-joint').addEventListener('click',()=>{
    pair.playback.handoff();
    taskSelect(2);
    if(taskPlayer){taskPlayer.video.pause();taskPlayer.seek(pair.video.currentTime);}
  });
  function drawSource(x,d,small=false){
    if(d.image)x.append(image(d.image,d.credit,true));
    else{
      const tile=E('div','film-count');
      tile.setAttribute('aria-label','27,480 synthetic video sequences');
      const chart=S('svg',{viewBox:'0 0 600 280',preserveAspectRatio:'none','aria-hidden':'true'});
      // A film index. Each length of ten frames is one thousand sequences.
      for(let n=0;n<275;n++){
        const x=30+21.72*(n%25),y=18+11.8*Math.floor(n/25);
        chart.append(S('rect',{x,y,width:n===274?14.8:18.5,height:9.2,rx:1,fill:Math.floor(n/50)%2?'#7392aa':'#4b7497'}));
      }
      tile.append(chart);
      if(!small){
        const line=E('div');
        line.append(E('b','','27,480'),E('span','','synthetic video sequences'));
        tile.append(line,E('small','','One mark per 100 sequences'));
      }
      x.append(tile);
    }
  }
  tabs($('atlas-tabs'),data.atlas,$('atlas-panel'),(i,d)=>{
    const visual=E('div','atlas-visual');drawSource(visual,d);
    const desc=E('div','atlas-text');
    desc.append(E('span','kind',d.kind),E('h4','',d.label),E('strong','',d.headline));
    const nums=E('div','source-chips');if(d.image)d.extra.forEach(x=>nums.append(E('span','',x)));
    const a=E('a','',d.image?'Publisher documentation ↗':'Publisher documentation & examples ↗');a.href=d.official;a.rel='noreferrer';
    desc.append(nums,E('p','',d.desc));
    desc.append(a);
    if(d.image&&(d.id==='nymeria'||d.id==='embody'))desc.append(E('small','metric-foot',d.credit));
    $('atlas-panel').replaceChildren(visual,desc);repaint(visual);
  },{render:(b,d)=>{const t=E('div','tab-media');drawSource(t,d,true);b.append(t,E('span','',d.label));}});
  const linkRow=$('atlas-links');linkRow.append(E('b','','Official sources'));
  for(const d of data.atlas){
    const a=E('a','',d.label);a.href=d.official;a.rel='noreferrer';linkRow.append(a);
  }
  // Use the same variable-width indicator and key bindings as the task figure.
  {
    const root=$('quant-panel'), studies=[...root.querySelectorAll('.q-study')];
    const pager=root.querySelector('.q-pager'),count=pager.querySelector('span');
    const tip=E('div','q-tip'); tip.hidden=true;
    tip.setAttribute('aria-hidden','true');document.body.append(tip);
    let active, currentTip, pinned=false;
    const dismiss=()=>{
      if(currentTip)currentTip.removeAttribute('data-tip');
      currentTip=null;pinned=false;tip.hidden=true;
    };
    function show(b,lock=false){
      if(currentTip!==b)dismiss();
      pinned=lock||pinned;
      currentTip=b;b.dataset.tip='';
      tip.textContent=$(b.getAttribute('aria-describedby')).textContent;
      tip.hidden=false;
      const r=b.getBoundingClientRect(), tw=tip.offsetWidth, th=tip.offsetHeight;
      tip.style.left=Math.max(10,Math.min(innerWidth-10-tw,(r.left+r.right-tw)/2))+'px';
      tip.style.top=(r.top-th>82?r.top-th-9:r.bottom+9)+'px';
    }
    for(const b of root.querySelectorAll('button.metric')){
      b.addEventListener('pointerenter',e=>{if(e.pointerType==='mouse'&&!pinned)show(b);});
      b.addEventListener('pointerleave',()=>{if(currentTip===b&&!pinned&&!b.matches(':focus-visible'))dismiss();});
      b.addEventListener('focus',()=>{if(b.matches(':focus-visible'))show(b);});
      b.addEventListener('blur',()=>{if(currentTip===b)dismiss();});
      b.onclick=()=>currentTip===b&&pinned?dismiss():show(b,true);
    }
    document.addEventListener('pointerdown',e=>{if(currentTip&&!currentTip.contains(e.target))dismiss();});
    document.addEventListener('keydown',e=>{if(e.key==='Escape'&&currentTip)dismiss();});
    function reposition(){
      if(!currentTip)return;
      const r=currentTip.getBoundingClientRect();
      if(currentTip.matches(':focus-visible')&&r.top>=50&&r.bottom<innerHeight)show(currentTip);
      else dismiss();
    }
    window.addEventListener('scroll',reposition,{passive:true});
    function page(){
      const cells=active.querySelector('tbody tr').cells;
      const step=cells[1].getBoundingClientRect().width;
      const remaining=active.clientWidth-cells[0].getBoundingClientRect().width;
      return {total:cells.length-1,n:Math.round(remaining/step),start:Math.round(active.scrollLeft/step),step};
    }
    function update(){
      if(!active)return;
      const {total,n,start}=page();
      pager.hidden=n>=total;
      if(!pager.hidden){
        const txt=(start+1)+'–'+Math.min(total,start+n)+' / '+total;
        if(count.textContent!==txt)count.textContent=txt;
        pager.firstElementChild.disabled=start<=0;
        pager.lastElementChild.disabled=start+n>=total;
      }
    }
    function advance(dir){
      const {start,n,step}=page();
      active.scrollTo({left:step*(start+dir*n),behavior:reduce.matches?'instant':'smooth'});
    }
    pager.firstElementChild.onclick=()=>advance(-1);
    pager.lastElementChild.onclick=()=>advance(1);
    for(const x of root.querySelectorAll('.q-scroll')){
      x.addEventListener('scroll',()=>{if(x===active){reposition();update();}},{passive:true});
      x.addEventListener('keydown',e=>{
        if(!['ArrowLeft','ArrowRight','Home','End'].includes(e.key))return;
        if(e.target===x&&(pager.hidden||!e.key.startsWith('Arrow')))return;
        e.preventDefault();
        if(e.target===x)advance(e.key==='ArrowRight'?1:-1);
        else{
          const btns=[...x.querySelectorAll('.metric')],idx=btns.indexOf(e.target);
          const b=e.key==='Home'?btns[0]:e.key==='End'?btns.at(-1):btns[idx+(e.key==='ArrowRight'?1:-1)];
          if(b)b.focus({preventScroll:true});
        }
      });
      x.addEventListener('focusin',e=>{
        if(!e.target.matches('.metric')||!e.target.matches(':focus-visible')||pager.hidden)return;
        const k=[...x.querySelectorAll('.metric')].indexOf(e.target),{n,step,start}=page();
        if(k<start||k>=start+n){
          x.scrollLeft=step*Math.floor(k/n)*n;
          requestAnimationFrame(()=>{if(e.target.matches(':focus-visible'))show(e.target);});
        }
      });
    }
    let located;
    function clearFocusPair(){
      if(!located)return;
      located.setAttribute('aria-pressed','false');located=null;
      root.querySelectorAll('.q-compared').forEach(item=>item.classList.remove('q-compared'));
    }
    for(const btn of root.querySelectorAll('.q-locate')){
      btn.addEventListener('click',()=>{
        const turnOff=located===btn;
        clearFocusPair();dismiss();
        if(turnOff)return;
        located=btn;btn.setAttribute('aria-pressed','true');
        const metricIndex=Number(btn.dataset.col);
        const head=$(btn.getAttribute('aria-controls'));
        const rows=active.querySelector('tbody').rows;
        for(const cell of [head,rows[Number(btn.dataset.row)].cells[metricIndex+1],rows[rows.length-1].cells[metricIndex+1]]){
          cell.classList.add('q-compared');
        }
        const {n,step,start}=page();
        if(metricIndex<start||metricIndex>=start+n){
          active.scrollTo({left:step*Math.floor(metricIndex/n)*n,behavior:reduce.matches?'instant':'smooth'});
        }
      });
    }
    root.addEventListener('keydown',e=>{if(e.key==='Escape')clearFocusPair();});
    const labels=['World-space Reconstruction','Articulated Motion','Context-conditioned Reconstruction'];
    const short=['World space','Articulated','Context'];
    tabs($('quant-tabs'),labels,root,i=>{
      dismiss();
      clearFocusPair();
      studies.forEach((study,j)=>{
        study.toggleAttribute('inert',i!==j);
        if(i===j)study.removeAttribute('aria-hidden');else study.setAttribute('aria-hidden','true');
      });
      $('q-calibration').textContent=i===2?'GT Camera uses the calibrated subset.':'';
      active=studies[i].querySelector('.q-scroll');active.scrollLeft=0;
      update();repaint(studies[i]);
    },{render:(b,label,i)=>{
      b.setAttribute('aria-label',label);
      b.append(E('b','ordinal',String(i+1).padStart(2,'0')),E('span','wide',label),E('span','short',short[i]));
    }});
    new ResizeObserver(()=>{dismiss();update();}).observe(root);
  }

  let result=null,caseSelect,current;
  const viewSelect=tabs($('view-tabs'),data.views,$('view-panel'),(_,v)=>{
    caseSelect=tabs($('case-tabs'),v.cases,$('result-figure'),(_,c)=>{
      current=c.id;$('result-figure').dataset.sample=c.id;
      result?.stop();
      const k='result-'+c.id; const by=c.name+' · '+c.source;
      $('result-title').textContent=by;
      const output=$('results-player');
      output.dataset.third=c.id==='basketball'?'Reconstructed camera':'Rolling forecast';
      result=player(output,clip(k,by+' · RGB, reconstructed motion, '+output.dataset.third.toLowerCase()));
      if(c.id==='basketball')result.seek(.705);
      const row=$('keyframes');row.replaceChildren();
      for(const [i,t] of (data.resultTimesByCase?.[c.id]||data.resultTimes).entries()){
        const b=E('button');b.type='button';b.setAttribute('aria-label','Seek to '+t.toFixed(1)+' seconds');
        b.append(image(k+'-key'+(i+1),'',true),E('span','',t.toFixed(1)+' s'));
        b.addEventListener('click',()=>result?.seek(t));row.append(b);
      }
      const times=data.resultTimesByCase[c.id], buttons=Array.from(row.children),media=result.video;
      const syncKey=()=>{
        const t=media.currentTime;
        const picked=times.reduce((k,x,i)=>Math.abs(x-t)<Math.abs(times[k]-t)?i:k,0);
        buttons.forEach((b,i)=>b.setAttribute('aria-current',String(i===picked)));
      };
      ['timeupdate','seeked','play'].forEach(k=>media.addEventListener(k,syncKey));
      syncKey();
      $('to-robot').hidden=c.id!=='basketball';
      repaint($('results-player'));
    },{render:(b,c)=>{b.append(image('case-'+c.id,c.name,true),E('span','',c.name+' · '+c.source));}});
  });
  const robot=player($('g1-player'),clip('g1','Observed RGB, reconstructed human motion, and kinematically retargeted Unitree G1'));
  function moveToResult(id,time){
    if(current!==id){
      const v=data.views.findIndex(g=>g.cases.some(c=>c.id===id));
      viewSelect(v);caseSelect(data.views[v].cases.findIndex(c=>c.id===id));
    }
    result.video.pause();result.seek(time);
    if(id==='basketball')$('results-player').dispatchEvent(new CustomEvent('enlarge',{detail:1}));
  }
  const frame=(t,last)=>Math.min(last,Math.max(0,Math.floor(t*10+1e-4)));
  // Shared shot clock in source ticks. A small seek inset avoids rounding onto the preceding frame.
  const starts={result:94,observation:98,robot:57}, at=n=>(n+.05)/10;
  const releaseIndex=101, shotLength=14;
  for(const link of document.querySelectorAll('[data-example]'))link.onclick=()=>{
    const c=link.dataset.example;moveToResult(c,at(c==='boxes'?9:releaseIndex-starts.result));
  };
  function linkShot(id,player,start,last,direction){
    const link=$(id), tick=()=>start+frame(player.position(),last);
    const fits=i=>i>=starts.result && i<starts.result+shotLength;
    let previous;
    function render(){
      const inside=fits(tick());
      if(previous===inside)return;
      previous=inside;
      link.textContent=(inside?'See this instant in the reconstruction':'See the reconstructed release')+' '+direction;
    }
    for(const event of ['timeupdate','seeking','seeked','pause'])player.video.addEventListener(event,render);
    render();
    link.onclick=()=>{
      player.video.pause();
      const current=tick(), target=fits(current)?current:releaseIndex;
      if(current!==target)player.seek(at(target-start));
      moveToResult('basketball',at(target-starts.result));
    };
  }
  linkShot('same-time',shot,starts.observation,44,'↓');
  linkShot('return-shot',robot,starts.robot,55,'↑');
  $('to-robot').onclick=()=>{
    result.video.pause();
    robot.video.pause();
    robot.seek(at(starts.result+frame(result.position(),shotLength-1)-starts.robot));
  };
  $('release').onclick=()=>{robot.video.pause();robot.seek(4.405);};
  // Allow keyboard control of a focused film even after a pointer seek.
  document.addEventListener('keydown',e=>{
    if(e.target.closest('input,button,a,textarea,select,[role=slider]'))return;
    const host=document.fullscreenElement||e.target;
    if(!(host instanceof HTMLElement))return;
    const con=[shot,pair,result,robot,taskPlayer].find(x=>x&&host!==document.body&&host.contains(x.row));
    if(!con)return;
    if(e.key===' '){e.preventDefault();con.toggle();}
    if(e.key==='ArrowLeft'||e.key==='ArrowRight'){e.preventDefault();con.pause();con.step(e.key==='ArrowLeft'?-1:1);}
  });
})();
