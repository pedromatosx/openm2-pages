const last=288
const run=24

// Only retain a short window of decoded frames. A complete decoded orbit
// would need almost 2 GB. The compressed runs take about 16 MB in total;
// small screens and data savers skip the in-between poses and stay at 8 MB.
export function orbit(poster,asset,reduce){
  const container=poster.parentElement
  const canvas=document.createElement('canvas')
  const ctx=canvas.getContext('2d')
  const end=new Image()
  for(const layer of [canvas,end]){
    layer.setAttribute('aria-hidden','true')
    layer.className='orbit'
    layer.hidden=true
    container.append(layer)
  }
  const small=matchMedia('(max-width: 820px)').matches
  canvas.width=small?1000:1440
  canvas.height=canvas.width*.8
  end.alt=''
  end.decoding='async'
  const saver=Boolean(navigator.connection?.saveData)
  const step=small||saver?2:1
  const packs=new Map(),raw=new Map(),ready=new Map(),pending=new Set()
  const forward=small?7:16,back=small?3:6,decoders=small?3:5
  let pos=0,dir=1,visible=poster,painted=0,loading=0,scheduled=0,started=false,topReady=false
  // Poses per second: a full turn takes at least about 0.7 s, longer where decoding is slow.
  // `cost` is the decode time in seconds.
  const pace=()=>Math.max(90,Math.min(420,1.6*decoders/cost))
  let goal=0,clock=0,budget=0,cost=.015,resting=0
  canvas.dataset.frame='0'
  function show(layer,index){
    if(visible!==layer){
      layer.hidden=false
      visible.hidden=true
      visible=layer
    }
    painted=index
    canvas.dataset.frame=String(index)
  }
  function queue(){
    if(!scheduled)scheduled=requestAnimationFrame(draw)
  }
  const source=k=>k===0?poster:k===last?(topReady?end:null):ready.get(k)
  // Closest available pair around a pose; wider pairs cover poses still being decoded.
  function pair(at){
    for(let span=step;span<=2;span*=2){
      const lo=span*Math.floor(at/span),hi=span*Math.ceil(at/span)
      if(source(lo) && source(hi))return [lo,hi]
    }
  }
  function paint(lo,hi,at){
    if(lo===hi && lo===0)return show(poster,0)
    if(lo===hi && lo===last)return show(end,last)
    const mix=hi===lo?0:(at-lo)/(hi-lo)
    // Add the two premultiplied layers, preserving transparency at the silhouette.
    ctx.clearRect(0,0,canvas.width,canvas.height)
    ctx.globalAlpha=1-mix
    ctx.drawImage(source(lo),0,0,canvas.width,canvas.height)
    if(mix){
      ctx.globalCompositeOperation='lighter'
      ctx.globalAlpha=mix
      ctx.drawImage(source(hi),0,0,canvas.width,canvas.height)
      ctx.globalCompositeOperation='source-over'
    }
    ctx.globalAlpha=1
    show(canvas,at)
  }
  // The pedal always travels through the poses on the way. It may fall behind, but never cuts across.
  function draw(time){
    scheduled=0
    if(reduce.matches){pos=goal=0;show(poster,0);return}
    const dt=Math.min(.05,Math.max(0,(time-clock)/1000))
    clock=time
    if(pos===goal){
      if(painted!==pos){const at=pair(pos);if(at)paint(...at,pos)}
      return
    }
    dir=goal>pos?1:-1
    const gap=Math.abs(goal-pos)
    budget=Math.min(run,budget+pace()*dt)
    const want=gap<=budget?goal:pos+dir*budget
    const at=pair(want)
    let moved=false
    if(at){pos=want;paint(...at,pos);moved=true}
    else{
      // Nothing around that pose yet: take the next decoded one, once there was time to reach it.
      let next=-1
      for(const k of [0,...ready.keys(),last]){
        const far=(k-pos)*dir
        if(far>0 && far<=gap && source(k) && (next<0 || far<(next-pos)*dir))next=k
      }
      if(next>=0 && (next-pos)*dir<=budget){pos=next;paint(pos,pos,pos);moved=true}
    }
    if(moved)budget=0
    pump()
    if(pos!==goal)queue()
  }
  function parse(bytes){
    const view=new DataView(bytes)
    for(let i=0;i<bytes.byteLength;){
      const k=view.getUint16(i,true),size=view.getUint32(i+2,true)
      i+=6
      if(k<=0 || k>=last || !size || i+size>bytes.byteLength)throw Error('Invalid orbit data')
      raw.set(k,new Blob([new Uint8Array(bytes,i,size)],{type:'image/webp'}))
      i+=size
    }
  }
  function load(key){
    packs.set(key,'loading')
    loading++
    fetch(asset('orbita/v2-'+key+'.bin'),{priority:key===0?'auto':'low'})
      .then(res=>{if(!res.ok)throw Error(res.status);return res.arrayBuffer()})
      .then(bytes=>{parse(bytes);packs.set(key,'ready')})
      .catch(()=>packs.set(key,'failed'))
      .finally(()=>{loading--;pump()})
  }
  async function decode(k){
    const blob=raw.get(k)
    pending.add(k)
    const began=performance.now()
    let image
    try{
      if(window.createImageBitmap){
        try{image=await createImageBitmap(blob)}catch{/* WebKit can decode via HTMLImageElement. */}
      }
      if(!image){
        const url=URL.createObjectURL(blob)
        try{image=new Image();image.src=url;await image.decode()}
        finally{URL.revokeObjectURL(url)}
      }
      ready.set(k,image)
      cost+=((performance.now()-began)/1000-cost)*.1
    }catch{raw.delete(k)}
    finally{
      pending.delete(k)
      queue()
      pump()
    }
  }
  function pump(){
    if(!started || reduce.matches || document.hidden)return
    const region=Math.min(12,1+Math.floor(pos/run))
    // Fetch the coarser path first so a quick scroll can always skip ahead.
    const order=[0,region]
    if(!saver){
      for(let i=1;i<12;i++)order.push(region+dir*i,region-dir*i)
      if(step===1)for(let i=0;i<12;i++)order.push(12+region+dir*i,12+region-dir*i)
    }
    order.forEach((id,n)=>{
      const between=!saver && n>=24
      if(loading<3 && id>=(between?13:0) && id<=(between?24:12) && !packs.has(id))load(id)
    })
    // Far from the goal, decode every second or fourth pose so the picture keeps up.
    const gap=Math.abs(goal-pos)
    const every=gap<=forward*step/2?step:Math.max(step,2)
    const first=every*(dir>0?Math.floor(pos/every):Math.ceil(pos/every))
    const near=[]
    for(let i=0;i<=forward;i++)near.push(first+dir*i*every)
    for(let i=1;i<=back;i++)near.push(first-dir*i*step)
    // Include nearby coarse poses when the corresponding run hasn't arrived.
    if(!raw.has(first+dir*every))near.push(run*Math.floor(pos/run),run*Math.ceil(pos/run),run*Math.ceil(pos/run)+dir*run)
    const from=Math.min(...near),to=Math.max(...near)
    for(const [k,image] of ready)if(k<from || k>to){
      image.close?.()
      ready.delete(k)
    }
    for(const k of near){
      if(pending.size>=decoders)break
      if(raw.has(k) && !ready.has(k) && !pending.has(k))decode(k)
    }
  }
  function start(){
    if(started || reduce.matches || document.hidden)return
    started=true
    end.fetchPriority='low'
    end.src=asset('vista.webp?v=6x')
    end.decode().then(()=>{topReady=true;queue()}).catch(()=>{})
    pump()
  }
  function warm(){
    if(!saver && !reduce.matches)start()
  }
  window.addEventListener('load',()=>setTimeout(warm,250),{once:true})
  document.addEventListener('visibilitychange',()=>{if(!document.hidden){warm();pump()}})
  reduce.addEventListener('change',()=>{
    if(reduce.matches){
      for(const image of ready.values())image.close?.()
      ready.clear()
    }else{warm();pump()}
  })
  // At rest, glide to the nearest whole pose instead of jumping, so the still image is sharp.
  function rest(){
    resting=0
    const target=step*Math.round(goal/step)
    if(pos===goal){
      const gap=target-goal
      goal=Math.abs(gap)<.012?target:goal+gap*.14
      if(goal===pos)return
      queue()
    }
    resting=requestAnimationFrame(rest)
  }
  let asked=0
  return (progress,settled)=>{
    if(settled && progress===asked){
      if(!resting)rest()
      return
    }
    if(resting){cancelAnimationFrame(resting);resting=0}
    asked=progress
    goal=progress*last
    if(goal>0)start()
    pump()
    if(pos!==goal || painted!==pos)queue()
    if(settled)rest()
  }
}
