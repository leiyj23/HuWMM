'use strict';
/* Detail views reuse decoded pixels from the playing film. One media element
   supplies the clock and all three views, including at a paused seek. */
(()=>{
 const $=s=>document.querySelector(s);
 const small=matchMedia('(max-width: 600px)');
 function views(host,initial){
   const figure=host.closest('figure'), labels=figure.querySelector('.cap-labels');
   const titles=Array.from(labels.children,s=>s.textContent);
   let focus=small.matches?initial:-1;
   const symbol='<svg viewBox="0 0 16 16" width="13" height="13" aria-hidden="true"><path d="M9 2h5v5m-1-4L9 7M7 14H2V9m1 4 4-4" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round"/></svg>';
   const panels=titles.map((title,i)=>{
     const button=document.createElement('button');
     button.innerHTML=symbol;
     button.prepend(document.createTextNode(title));
     button.title='Enlarge '+title.toLowerCase();
     button.addEventListener('click',()=>{
       focus=focus===i?-1:i;
       refresh();
     });
     return button;
   });
   labels.replaceChildren(...panels);
   const grid=document.createElement('div');
   grid.className='focus-grid';
   const windows=titles.map((title,i)=>{
     const card=document.createElement('div');
     const canvas=document.createElement('canvas');
     canvas.width=704;canvas.height=576;canvas.setAttribute('aria-hidden','true');
     canvas.addEventListener('click',()=>{
       if(i===focus)host.querySelector('.control')?.click();
       else{focus=i;refresh();}
     });
     const label=document.createElement('button');
     label.type='button';label.textContent=title;label.insertAdjacentHTML('beforeend',symbol);
     label.addEventListener('click',()=>{focus=i===focus?-1:i;refresh();});
     card.append(label,canvas);grid.append(card);return {card,canvas,ctx:canvas.getContext('2d')};
   });
   host.before(grid);
   function draw(){
     const video=host.querySelector('video');
     if(!video||video.readyState<2||focus<0||document.fullscreenElement)return;
     const ratio=video.videoWidth/1064;
     windows.forEach(({ctx},i)=>ctx.drawImage(video,356*i*ratio,0,352*ratio,video.videoHeight,0,0,704,576));
   }
   function refresh(){
     const isFocus=focus>=0;
     figure.classList.toggle('focus-panel',isFocus);
     figure.dataset.zoom=focus;
     panels.forEach((el,i)=>{
       el.setAttribute('aria-pressed',String(focus===i));
       el.title=i===focus?'Restore equal views':'Enlarge '+titles[i].toLowerCase();
       windows[i].card.classList.toggle('main-panel',focus===i);
       windows[i].card.querySelector('button').setAttribute('aria-label',i===focus?'Show all views':'Enlarge '+titles[i].toLowerCase());
     });
     draw();
   }
   function attach(){
     const v=host.querySelector('video');
     if(!v)return;
     if(host.dataset.third){
       focus=host.dataset.requested==='1'?1:(small.matches?initial:-1);delete host.dataset.requested;
       titles[2]=host.dataset.third;
       panels[2].firstChild.textContent=titles[2];
       windows[2].card.querySelector('button').firstChild.textContent=titles[2];
       windows.forEach(({ctx,canvas})=>ctx.clearRect(0,0,canvas.width,canvas.height));
     }
     for(const evt of ['loadeddata','seeked','pause','timeupdate'])v.addEventListener(evt,draw);
     if(v.requestVideoFrameCallback){
       const frame=()=>{
         if(!v.isConnected)return;
         draw();v.requestVideoFrameCallback(frame);
       };
       v.requestVideoFrameCallback(frame);
     } else {
       v.addEventListener('play',function tick(){
         draw();if(v.isConnected&&!v.paused)requestAnimationFrame(tick);
       });
     }
     refresh();
   }
   host.addEventListener('enlarge',e=>{
     host.dataset.requested=String(e.detail);focus=e.detail;refresh();queueMicrotask(()=>delete host.dataset.requested);
   });
   new MutationObserver(attach).observe(host,{childList:true});
   document.addEventListener('fullscreenchange',refresh);
   small.addEventListener('change',()=>{focus=small.matches?initial:-1;refresh();});
   attach();
 }
 views($('#results-player'),1);
 views($('#g1-player'),2);

 // These three instants use a fixed viewpoint and one shared projection.
 const world=$('.clock-world'),film=$('.clock-frames'),space=$('#clock-figure');
 const tags=[[74,9],[25,9],[46,22]];
 const points=[],photos=[];
 function pin(i){
   points.forEach((e,k)=>{e.setAttribute('aria-pressed',String(i===k));photos[k].setAttribute('aria-pressed',String(i===k));});
   space.dataset.active=i;
   layers.forEach((m,k)=>{m.classList.toggle('current',k===i);});
 }
 function slide(e,i){
   if(e.key==='ArrowRight'||e.key==='ArrowLeft'){
     const step=e.key==='ArrowRight'?1:-1;
     e.preventDefault();const k=(i+step+3)%3;pin(k);
     (e.currentTarget.classList.contains('anchor')?points:photos)[k].focus({preventScroll:true});
   }
 }
 const plate=document.createElement('div');
 plate.className='world-plate';
 const layers=[world.querySelector('img'),new Image(),new Image()];
 for(let i=0;i<3;i++){
   const m=layers[i];m.loading='eager';m.decoding='async';
   if(i){m.alt='';m.src=window.HUWMM_MEDIA['clock-world-'+(i+1)].src;}
   plate.append(m);
 }
 world.append(plate);
 Array.from(film.children).forEach((item,i)=>{
   const button=document.createElement('button');
   button.type='button';button.className='stamp';
   button.append(item.querySelector('img'));
   const n=document.createElement('span');n.innerHTML='t<sub>'+(i+1)+'</sub>';button.append(n);
   item.replaceWith(button);photos.push(button);
   const a=document.createElement('button');
   a.className='anchor';a.type='button';a.style.left=tags[i][0]+'%';a.style.top=tags[i][1]+'%';
   a.innerHTML=n.innerHTML;
   plate.append(a);points.push(a);
   for(const b of [a,button]){
     b.setAttribute('aria-label','Highlight view and camera at time '+(i+1));
     b.onclick=()=>pin(i);b.onpointerenter=e=>{if(e.pointerType==='mouse')pin(i);};
     b.onkeydown=e=>slide(e,i);
   }
 });
 pin(0);
 // A release in the camera view, body reconstruction and humanoid retargeting
 // can all be visited without forcing any additional playback.
 space.addEventListener('locate',e=>pin(e.detail));
})();
