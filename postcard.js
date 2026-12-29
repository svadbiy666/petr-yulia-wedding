// One visit, one montage. Native anchors, direct links and music remain independent.
(() => {
  "use strict";
  if (!window.requestAnimationFrame || !CSS.supports("clip-path","inset(0)")) return;

  const assets = "./";
  const arrival = 4240, split = 4760, end = 5650;
  const times = [0,400,805,1200,1650,2150,2660,3160,3640];
  // Order and framing of the nine portraits, including the fountain held at 100%.
  const reel = [
    {file:"postcard-01.webp", y:51}, // Lemons on linen
    {file:"postcard-02.webp", y:85}, // Vespa
    {file:"postcard-03.webp", y:45}, // Terrace
    {file:"postcard-04.webp", y:63}, // Dolce vita
    {file:"postcard-05.webp", y:54}, // Pool
    {file:"postcard-06.webp", y:78}, // Cypress road
    {file:"postcard-07.webp", y:53}, // Beach
    {file:"postcard-08.webp", y:48}, // Market
    {file:"postcard-09.webp", y:54}  // Fountain
  ];
  const reduced = matchMedia("(prefers-reduced-motion: reduce)");
  const paths = reel.map(shot=>assets+shot.file);
  const stock = new Map();
  let closeActive = null;
  function loadImages() {
    for (const src of new Set([...paths,assets+"maiolica.webp"])) {
      if (stock.has(src)) continue;
      const img = new Image();
      img.alt = "";
      img.decoding = "async";
      if (src === paths[0] || src === paths[1] || src === assets+"maiolica.webp") img.fetchPriority = "high";
      img.src = src;
      img.decode?.().catch(()=>{});
      stock.set(src,img);
    }
  }
  if (!reduced.matches && document.querySelector('.front-page, #root[data-page="cover"]')) loadImages();

  function scene() {
    const layer = document.createElement("div");
    layer.className = "pc-scene";
    layer.innerHTML = `
      <div class="pc-wrap">
        <svg aria-hidden="true" class="pc-paper" viewBox="0 0 380 660" fill="none">
          <path d="M190 5 C278 5 355 32 355 66 Q355 85 374 85 V575 Q355 575 355 594 C355 628 278 655 190 655 S25 628 25 594 Q25 575 6 575 V85 Q25 85 25 66 C25 32 102 5 190 5Z"
            stroke="#fffbef" stroke-width="12" fill="#fffbef"/>
          <path d="M190 6 C275 6 354 32 354 66 Q354 86 373 86 V574 Q354 574 354 594 C354 628 275 654 190 654 S26 628 26 594 Q26 574 7 574 V86 Q26 86 26 66 C26 32 105 6 190 6Z"
            stroke="#31558a" stroke-width="1.05"/>
        </svg>
        <div aria-hidden="true" class="pc-lemons"></div>
        <div class="pc-title">На пути к нашей свадьбе</div>
        <div class="pc-percent" aria-hidden="true">0%</div>
        <div class="pc-photo" aria-hidden="true"><div class="pc-window"><div class="pc-monogram">П &amp; Ю</div></div></div>
        <p class="pc-legend"></p>
        <svg aria-hidden="true" class="pc-swish" viewBox="0 0 81 32" fill="none" stroke="currentColor" stroke-width="1.2" stroke-linecap="round" stroke-linejoin="round">
          <path d="M2 2C16 33 55 34 77 4m-9 1 10-2 1 9"/>
        </svg>
        <button type="button" class="pc-sound" aria-pressed="false" aria-label="Включить музыку">
          <span class="pc-wheel"></span><span class="pc-stamp">
            <svg viewBox="0 0 38 38" stroke="currentColor" stroke-width="1.55" fill="none" stroke-linejoin="round" stroke-linecap="round" aria-hidden="true">
              <path d="M5.5 14.5H11L19.5 7V31L11 23.5H5.5Z"/>
              <path class="pc-onair" d="M24 13Q31 19 24 25M28 9Q39 19 28 29"/>
              <path class="pc-off" d="M25 15L33 23M25 23L33 15"/>
            </svg>
          </span>
        </button>
        <button type="button" class="pc-skip">Пропустить<svg aria-hidden="true" viewBox="0 0 24 12" stroke="currentColor" fill="none"><path d="M1 6h21m-5-5 5 5-5 5"/></svg></button>
      </div>`;
    return layer;
  }

  function show(previous) {
    if (closeActive || reduced.matches) return;
    loadImages();
    const host = document.createElement("div");
    host.id="postcard";
    host.tabIndex=-1;
    host.setAttribute("role","dialog");
    host.setAttribute("aria-modal","true");
    host.setAttribute("aria-label","Пётр и Юлия. Открываем приглашение");
    host.innerHTML=`<svg aria-hidden="true" width="0" height="0" style="position:absolute"><defs>
      <filter id="pc-knockout" color-interpolation-filters="sRGB">
        <feColorMatrix type="matrix" values="1 0 0 0 0  0 1 0 0 0  0 0 1 0 0  -3 -3 -3 8.85 0"/>
      </filter></defs></svg>`;
    const top=scene();
    const reelWindow=top.querySelector(".pc-window");
    const pictures=paths.map(path=>stock.get(path));
    for (const [index,img] of pictures.entries()){
      img.className="pc-print";
      img.style.objectPosition="50% "+reel[index].y+"%";
      reelWindow.append(img);
    }
    // Prepare the second half early. Never create a fresh photo request at the seam.
    const lower=top.cloneNode(true);
    lower.classList.add("pc-lower");
    lower.setAttribute("aria-hidden","true");
    lower.inert=true;
    lower.style.visibility="hidden";
    const lowerImages=Array.from(lower.querySelectorAll(".pc-print"));
    const cover=document.createElement("div");
    cover.className="pc-cover";cover.setAttribute("aria-hidden","true");cover.inert=true;
    if(previous)cover.append(previous);
    host.append(top,lower,cover);
    const label=top.querySelector(".pc-legend"), toggle=top.querySelector(".pc-sound");
    const skip=top.querySelector(".pc-skip"),counter=top.querySelector(".pc-percent");
    const audio=document.querySelector("#root audio"), root=document.getElementById("root");
    let started, last=-1, percent=-1, raf, deadline, cue, done=false, exiting=false;
    const ready = img=>img.complete && img.naturalWidth>0;
    function stopTimers(){
      cancelAnimationFrame(raf);
      clearTimeout(cue);
      clearTimeout(deadline);
    }
    function sound() {
      const on=!!audio && !audio.paused;
      toggle.setAttribute("aria-pressed",String(on));
      toggle.setAttribute("aria-label",on?"Выключить музыку":"Включить музыку");
      label.innerHTML=on?"Сделайте погромче,<br>это наша песня!":"Хотите услышать<br>нашу песню?";
    }
    function cleanup(focus=true) {
      if(done)return;
      done=true;
      stopTimers();
      audio?.removeEventListener("play",sound);
      audio?.removeEventListener("pause",sound);
      window.removeEventListener("popstate",leave);
      window.removeEventListener("pagehide",leave);
      host.remove();
      document.documentElement.classList.remove("with-postcard");
      root.inert=false;
      closeActive=null;
      if(focus)document.getElementById("invitation")?.focus({preventScroll:true});
    }
    function leave(){cleanup(false)}
    function finish(){
      if(done || exiting)return;
      exiting=true;
      stopTimers();
      deadline=setTimeout(cleanup,180);
      host.style.transition="opacity .16s ease-out";host.style.opacity="0";
    }
    function updateCounter(ms) {
      const current=Math.round(100*(1-Math.pow(1-Math.min(1,ms/arrival),1.82)));
      if(current!==percent){percent=current;counter.textContent=current+"%"}
    }
    function count(){
      if(done||exiting)return;
      if(reduced.matches){cleanup();return}
      updateCounter(performance.now()-started);
      if(percent<100)raf=requestAnimationFrame(count);
    }
    function reveal(){
      if(done||exiting)return;
      cancelAnimationFrame(raf);
      updateCounter(arrival);
      if(last>=0)lowerImages[last].classList.add("pc-on");
      lower.querySelector(".pc-legend").innerHTML=label.innerHTML;
      lower.querySelector(".pc-sound").setAttribute("aria-pressed",toggle.getAttribute("aria-pressed"));
      lower.querySelector(".pc-percent").textContent=counter.textContent;
      host.style.setProperty("--pc-exit",(end-split)+"ms");
      top.classList.add("pc-upper");
      lower.style.visibility="visible";
      host.classList.add("pc-reveal");
      cue=setTimeout(cleanup,end-split);
    }
    // Use a separate timer for each photo. A browser can throttle animation
    // frames even while the document is visible. Never advance by several photos.
    function display(index){
      if(done||exiting)return;
      if(reduced.matches){cleanup();return}
      const elapsed=performance.now()-started;
      if(!ready(pictures[index]) && elapsed<times[index]+180){
        cue=setTimeout(()=>display(index),30);
        return;
      }
      if(ready(pictures[index])){
        if(last>=0)pictures[last].classList.remove("pc-on");
        pictures[index].classList.add("pc-on");
        last=index;
      }
      updateCounter(elapsed);
      const final=index===pictures.length-1;
      const next=final?split:times[index+1];
      const delay=Math.max(final?600:180,next-elapsed);
      cue=setTimeout(final?reveal:()=>display(index+1),delay);
    }
    const queued=performance.now();
    function begin(){
      if(done||exiting)return;
      if(performance.now()-queued<650 && (!pictures[0].complete ||
          !pictures[1].complete || !stock.get(assets+"maiolica.webp").complete)){
        cue=setTimeout(begin,32);
        return;
      }
      started=performance.now();
      cover.classList.add("pc-fade");
      cover.addEventListener("animationend",e=>{
        if(e.target===cover)cover.remove();
      },{once:true});
      display(0);
      count();
    }
    closeActive=cleanup;
    deadline=setTimeout(cleanup,end+1800);
    document.body.append(host);
    document.documentElement.classList.add("with-postcard");
    root.inert=true;
    host.focus({preventScroll:true});
    sound();
    audio?.addEventListener("play",sound);
    audio?.addEventListener("pause",sound);
    toggle.addEventListener("click",()=>document.querySelector(".floating-music")?.click());
    skip.addEventListener("click",finish);
    host.addEventListener("keydown",e=>{
      if(e.key==="Escape"){e.preventDefault();finish()}
      if(e.key==="Tab"){
        e.preventDefault();
        (document.activeElement===skip?toggle:document.activeElement===toggle?skip:e.shiftKey?skip:toggle).focus();
      }
    });
    window.addEventListener("popstate",leave);
    window.addEventListener("pagehide",leave);
    begin();
  }
  // Only a successful cover navigation starts the intro, never scrolling or reloading.
  document.addEventListener("click",event=>{
    if (closeActive || reduced.matches || event.defaultPrevented || event.button!==0 ||
        event.altKey || event.metaKey || event.ctrlKey || event.shiftKey) return;
    const button=event.target.closest?.(".open-button");
    if(!button)return;
    const before=button.closest(".cover")?.cloneNode(true);
    // Wait until the anchor's own handler has run even in a single-file preview.
    requestAnimationFrame(()=>{
      if(event.defaultPrevented && document.querySelector(".invite-page:not([hidden]) #invitation")) show(before);
    });
  },true);
})();
