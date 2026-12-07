/* Scentivity homepage video reliability — do not replace existing video files.
 * Instant poster; real video when playable; clear tap-to-play if autoplay blocked.
 * Does not repeatedly restart a streaming download or block first paint. */
(function () {
  'use strict';
  if (window.__scentivityVideoReliable2026) return;
  window.__scentivityVideoReliable2026=true;
  function boot() {
    const video=document.getElementById('homepageVideo');
    const section=document.getElementById('homepageVideoSection');
    if (!video||!section) return;
    const card=section.querySelector('.homepage-video-card') || section;
    const source=video.querySelector('source');
    const fallbackSrc='assets/scentivity-homepage-video.mp4';
    video.muted=true;video.defaultMuted=true;video.playsInline=true;video.setAttribute('muted','');
    video.setAttribute('playsinline','');video.setAttribute('webkit-playsinline','');
    video.loop=true;
    video.preload='metadata';
    if(!video.poster)video.poster='assets/scentivity-video-poster.svg';
    card.style.backgroundImage=`url("${video.poster}")`;
    card.style.backgroundSize='cover';card.style.backgroundPosition='center';
    let retryUsed=false,starting=false;
    const button=document.createElement('button');
    button.type='button';button.className='sc-video-play-button';button.textContent='▶ Play Scentivity video';
    button.setAttribute('aria-label','Play Scentivity homepage video');
    button.hidden=true;
    card.appendChild(button);
    function playOnce(fromTap) {
      if(starting && !fromTap)return;
      starting=true;
      // The existing homepage-video script can set a configured video from admin.
      // Do not overwrite its already-selected source.
      if(source && !source.getAttribute('src')) source.setAttribute('src',source.getAttribute('data-src') || fallbackSrc);
      else if(!source && !video.getAttribute('src'))video.setAttribute('src',fallbackSrc);
      if(video.networkState===HTMLMediaElement.NETWORK_EMPTY){try{video.load();}catch(_){}}
      let p;
      try { p=video.play(); }
      catch(_) { button.hidden=false;starting=false;return; }
      if(p?.catch) p.catch(()=>{button.hidden=false;starting=false;});
    }
    video.addEventListener('playing',()=>{button.hidden=true;card.classList.add('video-ready','video-playing');starting=false;});
    video.addEventListener('loadeddata',()=>{card.classList.add('video-ready');});
    video.addEventListener('stalled',()=>{
      if(retryUsed)return;retryUsed=true;
      // A single retry is less harmful than repeatedly re-downloading the full MP4.
      window.setTimeout(()=>{if(video.paused)playOnce(false);},2000);
    });
    video.addEventListener('error',()=>{button.hidden=false;starting=false;});
    button.addEventListener('click',()=>{button.hidden=true;playOnce(true);});
    section.addEventListener('pointerdown',e=>{if(e.target===video && video.paused)playOnce(true);},{passive:true});
    if('IntersectionObserver' in window){
      const observer=new IntersectionObserver(entries=>{
        if(entries.some(x=>x.isIntersecting)){observer.disconnect();playOnce(false);}
      },{rootMargin:'350px'});
      observer.observe(section);
    }else window.setTimeout(()=>playOnce(false),300);
    // If the MP4 is too slow or autoplay is blocked, visitors still get a poster + play button.
    window.setTimeout(()=>{if(video.paused && video.readyState<3)button.hidden=false;},4500);
  }
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',boot,{once:true});else boot();
})();
