"use strict";
// PIXEL TRAIL — original one-level retro platformer. All artwork is drawn with canvas rectangles.
(() => {
  const canvas = document.getElementById("game");
  const ctx = canvas.getContext("2d", { alpha: false });
  ctx.imageSmoothingEnabled = false;
  const W = 384, H = 216, GROUND = 178, WORLD = 3232;
  const GRAVITY = .38, SPEED = 2.6, JUMP = -8.45, FALL = 9.2;
  const $ = id => document.getElementById(id);
  const clamp = (v, min, max) => Math.min(max, Math.max(min, v));
  const rect = (x,y,w,h,c) => {ctx.fillStyle=c; ctx.fillRect(Math.round(x),Math.round(y),Math.ceil(w),Math.ceil(h));};
  const collide = (a,b) => a.x < b.x+b.w && a.x+a.w > b.x && a.y < b.y+b.h && a.y+a.h > b.y;
  const ground = [[0,758],[815,1394],[1467,2050],[2124,2758],[2828,3232]];
  const sections = [
    {x:200,y:123,pattern:"bbsbb"},
    {x:388,y:111,pattern:"bsbb"},
    {x:572,y:128,pattern:"bbsbbb"},
    {x:985,y:123,pattern:"bbsbb"},
    {x:1130,y:106,pattern:"bbsbb"},
    {x:1498,y:130,pattern:"bsbbb"},
    {x:1660,y:106,pattern:"bbsbbb"},
    {x:1880,y:126,pattern:"bbsbb"},
    {x:2205,y:118,pattern:"bbsbb"},
    {x:2552,y:104,pattern:"bbsbbb"},
    {x:2925,y:126,pattern:"bbsb"}
  ];
  const pipes = [
    {x:500,h:32},{x:671,h:48},{x:916,h:42},{x:1300,h:54},
    {x:1760,h:46},{x:2295,h:44},{x:2650,h:58},{x:2945,h:36}
  ].map(p=>({...p,y:GROUND-p.h,w:33}));
  const blocks = [];
  sections.forEach(s => [...s.pattern].forEach((code,i)=>blocks.push({x:s.x+i*16,y:s.y,w:16,h:16,type:code==="s"?"spark":"brick",hit:false,bounce:0})));
  const solids = [...blocks,...pipes.map(p=>({...p,type:"pipe"}))];
  const coinPlaces = [
    [92,148],[124,148],[223,88],[255,88],[287,88],[398,76],[430,76],
    [610,91],[643,91],[734,130],[776,113],[831,130],[1022,90],[1054,90],
    [1180,73],[1212,73],[1350,104],[1422,129],[1485,105],[1580,94],
    [1710,74],[1742,74],[1835,110],[1915,94],[2059,133],[2100,115],
    [2180,90],[2260,84],[2360,132],[2475,101],[2604,68],[2636,68],
    [2747,116],[2793,97],[2840,126],[2950,93],[3005,97],[3055,143]
  ];
  const enemySpawn = [356,623,1028,1191,1550,1829,2220,2384,2715,3005];
  const input = {left:false,right:false,jump:false};
  let status="menu", player, enemies, coins, particles, camera=0, frame=0, timeLeft=300;
  let score=0, count=0, lives=3, checkpoint=48, reachedCheckpoint=false;
  let sound=true, audio=null, messageTimeout=0, best=0, lastFrame=0, wasJump=false;
  try { best=Number(localStorage.getItem("pixel-trail-best"))||0; } catch {}

  function playTone(freq,seconds=.07,kind="square",volume=.022){
    if (!sound) return;
    try {
      const A=window.AudioContext||window.webkitAudioContext;
      if(!A)return;
      audio ||= new A();
      if(audio.state==="suspended")audio.resume();
      const osc=audio.createOscillator(), gain=audio.createGain();
      osc.type=kind;osc.frequency.setValueAtTime(freq,audio.currentTime);
      gain.gain.setValueAtTime(volume,audio.currentTime);
      gain.gain.exponentialRampToValueAtTime(.0001,audio.currentTime+seconds);
      osc.connect(gain).connect(audio.destination);osc.start();osc.stop(audio.currentTime+seconds);
    }catch{}
  }
  function popMessage(s,duration=100){
    $("message").textContent=s;$("message").classList.remove("hidden"); messageTimeout=duration;
  }
  function puff(x,y,color="#fff2ad",n=8){
    for(let i=0;i<n;i++)particles.push({x,y,vx:(Math.random()-.5)*3,vy:-Math.random()*3,life:20+Math.random()*20,color});
  }
  function init(){
    player={x:48,y:GROUND-24,w:16,h:24,vx:0,vy:0,grounded:false,dir:1,invuln:0,stars:0};
    enemies=enemySpawn.map((x,i)=>({x,y:GROUND-14,w:16,h:14,ox:x,vx:i%2?-.7:.7,alive:true}));
    coins=coinPlaces.map(([x,y])=>({x,y,w:10,h:13,got:false}));
    blocks.forEach(b=>{b.hit=false;b.bounce=0});
    particles=[];camera=0;frame=0;timeLeft=300;score=0;count=0;lives=3;
    checkpoint=48;reachedCheckpoint=false;messageTimeout=0;input.left=input.right=input.jump=false;wasJump=false;
    updateHud();
  }
  function overlays(){
    $("startOverlay").classList.toggle("hidden",status!=="menu");
    $("pauseOverlay").classList.toggle("hidden",status!=="paused");
    $("finishOverlay").classList.toggle("hidden",status!=="won"&&status!=="lost");
  }
  function start(){init();status="playing";overlays();popMessage("LEVEL 01 · SUNSHINE RUN",105);playTone(520,.13)}
  function pause(){if(status==="playing")status="paused";else if(status==="paused")status="playing";else return;overlays()}
  function end(won){
    status=won?"won":"lost";
    if(won){score+=Math.max(0,Math.ceil(timeLeft))*5;playTone(784,.20);}
    if(score>best){best=score;try{localStorage.setItem("pixel-trail-best",String(best))}catch{}}
    $("finishKicker").textContent=won?"FLAG REACHED!":"GAME OVER";
    $("finishTitle").textContent=won?"STAGE CLEAR!":"TRY AGAIN";
    $("finishStats").textContent=`SCORE ${String(score).padStart(6,"0")} · COINS ${count} · BEST ${String(best).padStart(6,"0")}`;
    overlays();updateHud();
  }
  function hurt(force=false){
    if((!force&&(player.invuln>0 || player.stars>0)) || status!=="playing")return;
    lives--;playTone(170,.24,"sawtooth",.029);puff(player.x+8,player.y+12,"#fa5e60",16);
    if(lives<=0){end(false);return;}
    popMessage("OUCH! TRY AGAIN",75);
    player.x=checkpoint;player.y=GROUND-24;player.vx=0;player.vy=0;player.invuln=95;player.grounded=false;
    camera=clamp(player.x-72,0,WORLD-W);updateHud();
  }
  function takeCoin(c){
    if(c.got)return;c.got=true;count++;score+=100;playTone(900,.045);puff(c.x+5,c.y+6,"#ffef67",5);
    if(count>0&&count%20===0){lives++;popMessage("BONUS LIFE!",75);playTone(1140,.18)}
    updateHud();
  }
  function hitBlock(b){
    if(b.bounce>0)return;
    b.bounce=9;
    if(b.type==="spark"&&!b.hit){
      b.hit=true;count++;score+=200;player.stars=8*60;
      popMessage("STAR POWER!",75);puff(b.x+8,b.y,"#fff197",16);playTone(1175,.12);updateHud();
    }else{playTone(280,.055,"triangle");}
  }
  function groundAt(x){return ground.some(([a,b])=>x>=a&&x<b)}
  function updateHud(){
    $("score").textContent=String(score).padStart(6,"0");
    $("coins").textContent="× "+String(count).padStart(2,"0");
    $("lives").textContent="♥ ".repeat(Math.max(0,lives)).trim()||"—";
    $("time").textContent=String(Math.max(0,Math.ceil(timeLeft)));
    $("progress").style.width=`${clamp(player.x/(WORLD-90)*100,0,100)}%`;
  }
  // All motion uses axis-separated rectangle collision to allow landing on blocks and pipes.
  function advance(dt){
    if(status!=="playing")return;
    frame+=dt;
    timeLeft-=dt/60;
    if(timeLeft<=0){timeLeft=0;end(false);return;}
    player.invuln=Math.max(0,player.invuln-dt);
    player.stars=Math.max(0,player.stars-dt);
    if(messageTimeout>0){messageTimeout-=dt;if(messageTimeout<=0)$("message").classList.add("hidden")}
    for(const b of blocks)b.bounce=Math.max(0,b.bounce-dt);
    const moving=Number(input.right)-Number(input.left);
    player.vx=moving*SPEED;
    if(moving)player.dir=moving;
    if(input.jump&&!wasJump&&player.grounded){
      player.vy=JUMP;player.grounded=false;playTone(510,.11,"square",.017)
    }
    wasJump=input.jump;
    const beforeX=player.x;
    player.x=clamp(player.x+player.vx*dt,0,WORLD-player.w);
    for(const b of solids){
      if(collide(player,b)){
        if(player.vx>0&&beforeX+player.w<=b.x+3)player.x=b.x-player.w;
        else if(player.vx<0&&beforeX>=b.x+b.w-3)player.x=b.x+b.w;
      }
    }
    const beforeY=player.y;
    player.vy=clamp(player.vy+GRAVITY*dt,-12,FALL);
    player.y+=player.vy*dt;
    player.grounded=false;
    for(const b of solids){
      if(!collide(player,b))continue;
      if(player.vy>=0&&beforeY+player.h<=b.y+5){player.y=b.y-player.h;player.vy=0;player.grounded=true;}
      else if(player.vy<0&&beforeY>=b.y+b.h-5){player.y=b.y+b.h;player.vy=0;if(b.type!=="pipe")hitBlock(b);}
    }
    if(player.vy>=0&&player.y+player.h>=GROUND){
      const left=player.x+2,right=player.x+player.w-2;
      if(groundAt(left)||groundAt(right)){
        if(beforeY+player.h<=GROUND+8){player.y=GROUND-player.h;player.vy=0;player.grounded=true;}
      }
    }
    if(player.y>H+80){hurt(true);return;}
    if(!reachedCheckpoint&&player.x>1590){
      checkpoint=1510;reachedCheckpoint=true;popMessage("CHECKPOINT!",78);playTone(690,.11);
    }
    for(const c of coins){
      if(!c.got&&collide(player,{x:c.x,y:c.y,w:c.w,h:c.h}))takeCoin(c);
    }
    for(const e of enemies){
      if(!e.alive)continue;
      e.x+=e.vx*dt;
      if(Math.abs(e.x-e.ox)>39)e.vx*=-1;
      if(!collide(player,e))continue;
      if(player.stars>0||(player.vy>1&&beforeY+player.h<=e.y+6)){
        e.alive=false;score+=250;player.vy=-6.2;player.grounded=false;
        puff(e.x+8,e.y+7,"#8debc7",10);playTone(630,.09);
      }else{hurt();break;}
    }
    if(player.x>=WORLD-97){end(true);}
    for(const p of particles){p.x+=p.vx*dt;p.y+=p.vy*dt;p.vy+=.13*dt;p.life-=dt}
    particles=particles.filter(p=>p.life>0);
    camera+= (clamp(player.x-110,0,WORLD-W)-camera)*Math.min(.14*dt,1);
    if(Math.floor(frame)%7===0)updateHud();
  }
  function background(){
    rect(0,0,W,H,"#5c94fc");
    // distant mountains, bushes and block clouds scroll at separate speeds.
    for(let i=-1;i<16;i++){
      const x=Math.round(i*125-camera*.17);
      drawHill(x,117,62,"#89c950","#58aa4c");
    }
    for(let i=-1;i<16;i++){
      const x=Math.round(i*179+44-camera*.28);
      drawCloud(x,37+(i%3)*16);
    }
    for(let i=-1;i<28;i++){
      const x=Math.round(i*89+25-camera*.45);
      if(x>-90&&x<W+90){drawBush(x,GROUND-13,i%2===0);}
    }
  }
  function drawCloud(x,y){
    rect(x+11,y,32,8,"#fffdf4");rect(x+4,y+6,54,10,"#fffdf4");
    rect(x,y+13,66,8,"#fffdf4");rect(x+14,y+20,40,4,"#d2f8ff");
    rect(x+10,y+11,7,4,"#c8e9ff");
  }
  function drawHill(x,base,r,light,dark){
    rect(x+7,base-8,r+25,GROUND-base+10,dark);
    rect(x+17,base-23,r+3,GROUND-base+18,light);
    rect(x+25,base-36,r-12,GROUND-base+25,light);
    rect(x+36,base-47,r-33,GROUND-base+45,light);
    rect(x+29,base-27,8,8,"#d6eda2");rect(x+54,base-14,5,5,"#d6eda2");
    rect(x+45,base-37,4,7,dark);rect(x+60,base-37,4,7,dark);
  }
  function drawBush(x,y,large){
    const w=large?66:42;
    rect(x,y-9,w,9,"#147c53");rect(x+7,y-16,w-14,11,"#199b5c");
    rect(x+17,y-23,w-34,11,"#34b85d");rect(x+15,y-10,6,4,"#a5df78");
    rect(x+w-23,y-12,8,4,"#b2e886");
  }
  function drawGround(){
    for(const [a,b] of ground){
      const start=Math.floor(Math.max(a,camera)/16)*16;
      for(let x=start;x<b&&x<camera+W+16;x+=16){
        if(x<a)continue;
        const sx=x-camera;
        rect(sx,GROUND,16,H-GROUND,"#a65b38");
        rect(sx,GROUND,16,4,"#57c64c");rect(sx,GROUND+4,16,3,"#b8e175");
        rect(sx,GROUND+7,16,2,"#583e36");
        rect(sx+3,GROUND+13,5,3,"#de9255");rect(sx+12,GROUND+21,3,4,"#753e30");
        rect(sx+5,GROUND+29,7,3,"#d78a50");rect(sx,GROUND+35,16,3,"#70422f");
      }
    }
  }
  function drawBrick(b){
    const x=b.x-camera,y=b.y-(b.bounce>0?Math.sin((9-b.bounce)/9*Math.PI)*3:0);
    if(x<-20||x>W+20)return;
    if(b.hit){rect(x,y,16,16,"#80694e");rect(x+2,y+2,12,12,"#998567");rect(x+5,y+6,4,4,"#b1a182");return}
    const isStar=b.type==="spark";
    rect(x,y,16,16,"#463c3b");
    rect(x+1,y+1,14,14,isStar?"#f7ad3e":"#b96036");
    rect(x+2,y+2,12,2,isStar?"#ffe28d":"#e99860");
    rect(x+2,y+7,12,1,isStar?"#b56e35":"#754730");
    if(isStar){
      rect(x+7,y+3,2,2,"#fff4ae");rect(x+5,y+5,6,2,"#fff4ae");
      rect(x+7,y+7,2,4,"#fff4ae");rect(x+6,y+12,4,1,"#a66232");
      rect(x+13,y+3,1,10,"#b97834");
    }else{
      rect(x+8,y+2,1,5,"#70452d");rect(x+4,y+9,1,5,"#70452d");
      rect(x+11,y+9,1,5,"#70452d");rect(x+1,y+14,14,1,"#e18c52");
    }
  }
  function drawPipe(p){
    const x=p.x-camera,y=p.y;if(x<-50||x>W+30)return;
    rect(x+4,y+7,p.w-8,p.h-7,"#155b43");
    rect(x+7,y+10,p.w-14,p.h-10,"#1f9e50");
    rect(x+11,y+10,5,p.h-12,"#7fea7c");
    rect(x,y,p.w,10,"#115440");rect(x+2,y+2,p.w-4,6,"#2ab75c");
    rect(x+7,y+2,6,6,"#a4ec82");rect(x+p.w-7,y+2,4,6,"#167a45");
    rect(x+2,y+9,p.w-4,2,"#0d4b35");
  }
  function drawCoin(c){
    if(c.got)return;const x=c.x-camera,y=c.y+Math.round(Math.sin(frame*.1+c.x)*2);
    if(x<-20||x>W+20)return;
    rect(x+2,y,6,2,"#fff4aa");rect(x,y+2,10,9,"#b96b22");
    rect(x+2,y+1,6,11,"#ffc64c");rect(x+4,y+3,3,7,"#fff3a0");
    rect(x+2,y+12,6,1,"#b96b22");
  }
  function drawEnemy(e){
    if(!e.alive)return;const x=Math.round(e.x-camera),y=Math.round(e.y);
    if(x<-24||x>W+24)return;
    rect(x+4,y,8,2,"#202c3b");rect(x+2,y+2,12,3,"#353b59");
    rect(x+1,y+5,14,6,"#555577");rect(x+3,y+8,10,3,"#444665");
    rect(x,y+11,5,3,"#28283d");rect(x+11,y+11,5,3,"#28283d");
    rect(x+3,y+5,3,3,"#fff3d6");rect(x+10,y+5,3,3,"#fff3d6");
    rect(x+4,y+6,1,2,"#18182d");rect(x+11,y+6,1,2,"#18182d");
  }
  function drawPlayer(){
    if(player.invuln>0&&Math.floor(frame/5)%2===0)return;
    const x=Math.round(player.x-camera),y=Math.round(player.y), flip=player.dir<0;
    // Original red-capped courier, teal tunic and gold scarf, with a distinct sprite silhouette.
    const pixels=[
      "...RRRRRR...",
      "..RRRRRRRR..",
      "..RRRRRRRRR.",
      ".RRRRRRRRRRR",
      "..SSSSSSSS..",
      ".SSSSSKSSSS.",
      ".SSSSSSSSSS.",
      "..SSSSSSSS..",
      "...YYTTYY...",
      "..YYTTTTYY..",
      "..TTTTTTTT..",
      "..TTTTTTTT..",
      "..TBBTTBBT..",
      "..TBBTTBBT..",
      "...BBBBBB...",
      "...BBBBBB...",
      "...B....B...",
      "..BB....BB..",
      ".DDD....DDD.",
      ".DDDD..DDDD.",
      ".DDD....DDD.",
      "............",
      "............",
      "............"
    ];
    const colors={R:"#ef453f",S:"#ffe0a2",K:"#202b3a",T:player.stars>0&&Math.floor(frame/6)%2?"#ffe35b":"#178b88",Y:"#ffe779",B:"#3266af",D:"#5e3547"};
    // 12-pixel base art is drawn with 1px columns; centered inside 16px collision box.
    for(let row=0;row<21;row++)for(let col=0;col<12;col++){
      const c=pixels[row][flip?11-col:col];if(c!==".")rect(x+2+col,y+row,c==="K"?1:1,1,colors[c]);
    }
    // Pixel scarf tails sway as the runner moves.
    if(Math.abs(player.vx)>.1){rect(x+(flip?13:1),y+11+Math.floor(frame/6)%2,3,2,"#ffdc64")}
  }
  function drawCheckpoint(){
    const x=1548-camera;if(x<-25||x>W+25)return;
    rect(x,115,3,GROUND-115,"#ddd7b0");rect(x+3,119,23,14,reachedCheckpoint?"#f9d257":"#ff8a55");
    rect(x+6,122,13,7,reachedCheckpoint?"#fff5be":"#ffe9b0");
    rect(x-2,GROUND-3,8,3,"#5b4f41");
  }
  function drawFinish(){
    const x=WORLD-92-camera;
    rect(x,76,4,GROUND-76,"#fff6d6");rect(x-1,72,6,5,"#ffe17c");
    rect(x+4,79,34,23,"#e7524d");rect(x+4,99,26,4,"#b73443");
    rect(x+9,84,5,5,"#fff6c9");rect(x+19,84,5,5,"#fff6c9");
    rect(x+14,89,5,5,"#fff6c9");rect(x+25,89,5,5,"#fff6c9");
    rect(x-11,GROUND-6,22,6,"#516f4b");
    // little castle in the distance, an original end-stage detail.
    const c=WORLD-55-camera;
    rect(c,GROUND-55,46,55,"#b6a18b");rect(c-4,GROUND-69,16,18,"#988477");
    rect(c+17,GROUND-76,17,25,"#988477");rect(c+36,GROUND-69,14,18,"#988477");
    rect(c+10,GROUND-26,12,26,"#6b574d");rect(c+6,GROUND-47,6,8,"#655247");rect(c+32,GROUND-47,6,8,"#655247");
  }
  function render(){
    background();
    drawGround();
    // Some little flowers along the trail, distinct from the classic game artwork.
    for(let x=130;x<WORLD-130;x+=233){const sx=x-camera;if(sx>-12&&sx<W+12&&groundAt(x)){
      rect(sx,GROUND-7,2,7,"#367d4e");rect(sx-3,GROUND-9,7,5,"#fff8c9");rect(sx,GROUND-11,2,9,"#f7b3cc");
    }}
    for(const b of blocks)drawBrick(b);
    for(const p of pipes)drawPipe(p);
    for(const c of coins)drawCoin(c);
    for(const e of enemies)drawEnemy(e);
    drawCheckpoint();drawFinish();drawPlayer();
    for(const p of particles)rect(p.x-camera,p.y,2,2,p.color);
    // The bottom screen border is intentionally clear so platform gaps remain visible.
  }
  function loop(now){
    const dt=lastFrame?clamp((now-lastFrame)/16.667,.01,1.45):1;lastFrame=now;
    advance(dt);render();requestAnimationFrame(loop);
  }
  window.addEventListener("keydown",e=>{
    const k=e.key.toLowerCase();
    if(["arrowleft","arrowright","arrowup"," ","a","d","w","z"].includes(k))e.preventDefault();
    if(k==="arrowleft"||k==="a")input.left=true;
    if(k==="arrowright"||k==="d")input.right=true;
    if(k==="arrowup"||k==="w"||k==="z"||k===" ")input.jump=true;
    if(k==="p"&&!e.repeat)pause();
    if(k==="r"&&!e.repeat)start();
    if(k==="enter"&&!e.repeat&&["menu","won","lost"].includes(status))start();
  });
  window.addEventListener("keyup",e=>{
    const k=e.key.toLowerCase();
    if(k==="arrowleft"||k==="a")input.left=false;
    if(k==="arrowright"||k==="d")input.right=false;
    if(k==="arrowup"||k==="w"||k==="z"||k===" ")input.jump=false;
  });
  window.addEventListener("blur",()=>{input.left=input.right=input.jump=false;if(status==="playing")pause()});
  for(const btn of document.querySelectorAll("[data-press]")){
    const action=btn.dataset.press;
    const down=e=>{e.preventDefault();input[action]=true;if(btn.setPointerCapture)btn.setPointerCapture(e.pointerId)};
    const up=e=>{e.preventDefault();input[action]=false};
    btn.addEventListener("pointerdown",down);btn.addEventListener("pointerup",up);
    btn.addEventListener("pointercancel",up);btn.addEventListener("lostpointercapture",()=>input[action]=false);
  }
  $("startBtn").addEventListener("click",start);
  $("playAgainBtn").addEventListener("click",start);
  $("resumeBtn").addEventListener("click",pause);
  $("pauseBtn").addEventListener("click",pause);
  $("resetBtn").addEventListener("click",start);
  $("soundBtn").addEventListener("click",()=>{sound=!sound;$("soundBtn").textContent=sound?"♪ SOUND ON":"♪ SOUND OFF"});
  fetch("/api/config").then(r=>r.ok?r.json():null).then(d=>{if(d&&typeof d.environment==="string")$("environment").textContent=d.environment.toUpperCase()}).catch(()=>{});
  init();status="menu";overlays();requestAnimationFrame(loop);
})();
