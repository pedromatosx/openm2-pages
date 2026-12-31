const last=288
const run=24
// Area of the 1440x1152 picture stored in the video frames: color on top, transparency below.
const crop={x:48,y:120,w:1344,h:976}

// The turn has 289 poses. While it moves, poses come from H.264 key frames, decoded by the video
// hardware in about 2 ms. At rest the original WebP of that pose takes over. Browsers without
// WebCodecs use the WebPs all the way. Only a short window of decoded poses stays in memory.
export function orbit(poster,asset,reduce){
  const container=poster.parentElement
  const film=document.createElement('canvas')
  const canvas=document.createElement('canvas')
  const ctx=canvas.getContext('2d')
  const end=new Image()
  for(const layer of [film,canvas,end]){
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
  let video=null,forward=small?7:16,back=small?3:6,decoders=small?3:5
  // Poses per second: a full turn takes at least about half a second, longer where decoding is slow.
  // `cost` is the decode time in seconds.
  const pace=()=>Math.max(150,Math.min(video?620:420,1.6*decoders/cost))
  let pos=0,goal=0,dir=1,visible=poster,painted=0,loading=0,scheduled=0,starting=false,started=false,topReady=false
  let clock=0,budget=0,cost=.015,resting=0,asked=0,sharp=-1,still=0,idle=true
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
    if(scheduled)return
    if(idle){clock=performance.now()-17;idle=false}
    scheduled=requestAnimationFrame(draw)
  }

  // ---- Poses ----
  const source=k=>ready.get(k) ?? (video?null:k===0?poster:k===last&&topReady?end:null)
  // Closest available pair around a pose; wider pairs cover poses still being decoded.
  function pair(at){
    for(let span=step;span<=2;span*=2){
      const lo=span*Math.floor(at/span),hi=span*Math.ceil(at/span)
      if((source(lo) || at===0) && (source(hi) || at===last&&topReady))return [lo,hi]
    }
  }
  function paint(lo,hi,at){
    if(at===0)return show(poster,0)
    if(at===last && topReady)return show(end,last)
    const mix=hi===lo?0:(at-lo)/(hi-lo)
    if(video){video.paint(source(lo),source(hi),mix);show(film,at);return}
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
    const dt=Math.min(.5,Math.max(0,(time-clock)/1000))
    clock=time
    if(pos===goal){
      if(painted!==pos){const at=pair(pos);if(at)paint(...at,pos)}
      idle=true
      return
    }
    dir=goal>pos?1:-1
    const gap=Math.abs(goal-pos)
    budget=Math.min(run*3,budget+pace()*dt)
    const want=gap<=budget?goal:pos+dir*budget
    const at=pair(want)
    let moved=false
    if(at){pos=want;paint(...at,pos);moved=true}
    else{
      // Nothing around that pose yet: take the farthest decoded one there was time to reach.
      let next=-1
      for(const k of [0,...ready.keys(),last]){
        const far=(k-pos)*dir
        if(far>0 && far<=gap && far<=budget && (source(k)||k===0||k===last&&topReady) && (next<0 || far>(next-pos)*dir))next=k
      }
      if(next>=0){pos=next;paint(pos,pos,pos);moved=true}
    }
    if(moved)budget=0
    pump()
    if(pos!==goal)queue()
    else idle=true
  }

  // ---- Downloads ----
  function parse(bytes,put){
    const view=new DataView(bytes)
    for(let i=0;i<bytes.byteLength;){
      const k=view.getUint16(i,true),size=view.getUint32(i+2,true)
      i+=6
      if(k>last || !size || i+size>bytes.byteLength)throw Error('Invalid orbit data')
      put(k,new Uint8Array(bytes,i,size))
      i+=size
    }
  }
  const pack=(name,priority)=>fetch(asset('orbita/'+name+'.bin'),{priority})
    .then(res=>{if(!res.ok)throw Error(res.status);return res.arrayBuffer()})
  const webp=data=>new Blob([data],{type:'image/webp'})
  function load(key){
    const from=video
    packs.set(key,'loading')
    loading++
    pack((from?'h-':'v2-')+key,key===0?'auto':'low')
      .then(bytes=>{
        if(from!==video)return
        parse(bytes,(k,data)=>raw.set(k,from?data:webp(data)))
        packs.set(key,'ready')
      })
      .catch(()=>{if(from===video)packs.set(key,'failed')})
      .finally(()=>{loading--;pump()})
  }
  async function bitmap(blob){
    if(window.createImageBitmap){
      try{return await createImageBitmap(blob)}catch{/* WebKit can decode via HTMLImageElement. */}
    }
    const url=URL.createObjectURL(blob)
    try{const image=new Image();image.src=url;await image.decode();return image}
    finally{URL.revokeObjectURL(url)}
  }
  function decoded(k,image,began){
    pending.delete(k)
    if(image){
      ready.set(k,image)
      cost+=((performance.now()-began)/1000-cost)*.1
    }else raw.delete(k)
    queue()
    pump()
  }
  function decode(k){
    pending.add(k)
    const began=performance.now(),from=video
    if(from){from.decode(k,raw.get(k),began);return}
    bitmap(raw.get(k)).catch(()=>null).then(image=>{if(video===from)decoded(k,image,began)})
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
    // Far from the goal, skip poses so the picture keeps up: every second one, or more on slow devices.
    const gap=Math.abs(goal-pos)
    const every=gap<=forward*step/2?step:Math.max(2,Math.min(12,2*Math.round(pace()*cost/decoders/2)))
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

  // ---- Video path ----
  function release(){
    for(const image of ready.values())image.close?.()
    ready.clear()
    pending.clear()
  }
  function fallback(){
    if(!video)return
    video.stop()
    release()
    video=null
    raw.clear();packs.clear()
    forward=small?7:16;back=small?3:6;decoders=small?3:5
    cost=.015
    pump();queue()
  }
  async function setup(){
    const config={codec:'avc1.640033',codedWidth:crop.w,codedHeight:crop.h*2,optimizeForLatency:true}
    if(!window.VideoDecoder || !(await VideoDecoder.isConfigSupported(config)).supported)return
    film.width=1440
    film.height=1152
    const gl=film.getContext('webgl',{alpha:true,premultipliedAlpha:true,antialias:false,powerPreference:'high-performance'})
    if(!gl || gl.getParameter(gl.MAX_TEXTURE_SIZE)<2048)return
    const program=gl.createProgram()
    for(const [type,code] of [[gl.VERTEX_SHADER,'attribute vec2 p;varying vec2 v;void main(){v=vec2(p.x,1.-p.y);gl_Position=vec4(p*2.-1.,0.,1.);}'],
      [gl.FRAGMENT_SHADER,`precision mediump float;varying vec2 v;uniform sampler2D a,b;uniform float mixing;
      vec4 pose(sampler2D t){float y=clamp(v.y,.0006,.9994)*.5;float o=texture2D(t,vec2(v.x,y+.5)).r;return vec4(min(texture2D(t,vec2(v.x,y)).rgb,vec3(o)),o);}
      void main(){gl_FragColor=mix(pose(a),pose(b),mixing);}`]]){
      const shader=gl.createShader(type)
      gl.shaderSource(shader,code);gl.compileShader(shader);gl.attachShader(program,shader)
    }
    gl.linkProgram(program)
    if(!gl.getProgramParameter(program,gl.LINK_STATUS))return
    gl.useProgram(program)
    gl.bindBuffer(gl.ARRAY_BUFFER,gl.createBuffer())
    gl.bufferData(gl.ARRAY_BUFFER,new Float32Array([0,0,1,0,0,1,1,1]),gl.STATIC_DRAW)
    gl.enableVertexAttribArray(0)
    gl.vertexAttribPointer(gl.getAttribLocation(program,'p'),2,gl.FLOAT,false,0,0)
    gl.uniform1i(gl.getUniformLocation(program,'b'),1)
    const mixing=gl.getUniformLocation(program,'mixing')
    gl.viewport(crop.x,film.height-crop.y-crop.h,crop.w,crop.h)
    const spare=[],began=new Map()
    const texture=()=>{
      const t=gl.createTexture()
      gl.bindTexture(gl.TEXTURE_2D,t)
      for(const [name,value] of [[gl.TEXTURE_MIN_FILTER,gl.LINEAR],[gl.TEXTURE_MAG_FILTER,gl.LINEAR],[gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE],[gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE]])gl.texParameteri(gl.TEXTURE_2D,name,value)
      return t
    }
    const decoder=new VideoDecoder({
      output(frame){
        const k=frame.timestamp
        if(!began.has(k)){frame.close();return}
        const t=spare.pop() || texture()
        gl.activeTexture(gl.TEXTURE0)
        gl.bindTexture(gl.TEXTURE_2D,t)
        gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,frame)
        frame.close()
        const at=began.get(k)
        began.delete(k)
        decoded(k,{texture:t,close(){spare.push(t)}},at)
      },
      error:fallback
    })
    decoder.configure(config)
    film.addEventListener('webglcontextlost',e=>{e.preventDefault();fallback()})
    forward=small?7:9;back=3;decoders=5
    return {
      decode(k,data,time){
        began.set(k,time)
        try{decoder.decode(new EncodedVideoChunk({type:'key',timestamp:k,data}))}catch{setTimeout(fallback)}
      },
      paint(a,b,amount){
        gl.activeTexture(gl.TEXTURE1)
        gl.bindTexture(gl.TEXTURE_2D,b.texture)
        gl.activeTexture(gl.TEXTURE0)
        gl.bindTexture(gl.TEXTURE_2D,a.texture)
        gl.uniform1f(mixing,amount)
        gl.drawArrays(gl.TRIANGLE_STRIP,0,4)
      },
      stop(){if(decoder.state!=='closed')decoder.close()}
    }
  }
  // Once the pedal stops, swap in the original picture of that pose.
  async function original(){
    const k=pos
    if(!video || !Number.isInteger(k) || k===0 || k===last || sharp===k)return
    sharp=k
    try{
      const index=Math.floor(k/2),key=k%run===0?0:1+Math.floor(index/12)+(k%2?12:0)
      let blob
      parse(await pack('v2-'+key,'low'),(n,data)=>{if(n===k)blob=webp(data)})
      const image=await bitmap(blob)
      if(video && pos===k && goal===k && !resting){
        ctx.clearRect(0,0,canvas.width,canvas.height)
        ctx.drawImage(image,0,0,canvas.width,canvas.height)
        show(canvas,k)
      }
      image.close?.()
    }catch{/* The video pose stays. */}
    finally{sharp=-1}
  }

  function start(){
    if(starting || reduce.matches || document.hidden)return
    starting=true
    end.fetchPriority='low'
    end.src=asset('vista.webp?v=6x')
    end.decode().then(()=>{topReady=true;queue()}).catch(()=>{})
    setup().then(result=>{video=result??null}).catch(()=>{}).finally(()=>{started=true;pump()})
  }
  function warm(){
    if(!saver && !reduce.matches)start()
  }
  window.addEventListener('load',()=>setTimeout(warm,250),{once:true})
  document.addEventListener('visibilitychange',()=>{if(!document.hidden){warm();pump()}})
  reduce.addEventListener('change',()=>{
    if(reduce.matches)release()
    else{warm();pump()}
  })
  // At rest, glide to the nearest whole pose instead of jumping, so the still image is sharp.
  function rest(){
    resting=0
    const target=step*Math.round(goal/step)
    if(pos===goal){
      const gap=target-goal
      goal=Math.abs(gap)<.012?target:goal+gap*.14
      if(goal===pos){
        clearTimeout(still)
        still=setTimeout(original,180)
        return
      }
      queue()
    }
    resting=requestAnimationFrame(rest)
  }
  function render(progress,settled){
    if(settled && progress===asked){
      if(!resting)rest()
      return
    }
    clearTimeout(still)
    if(resting){cancelAnimationFrame(resting);resting=0}
    asked=progress
    goal=progress*last
    if(goal>0)start()
    pump()
    if(pos!==goal || painted!==pos)queue()
    if(settled)rest()
  }
  // Turns per second the picture can follow, and whether it has caught up.
  render.pace=()=>pace()/last
  render.behind=()=>Math.abs(goal-pos)>2
  return render
}
