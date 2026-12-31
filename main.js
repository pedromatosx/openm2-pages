import { orbit } from './orbit.js'

const $ = (s, root = document) => root.querySelector(s)
const all = (s, root = document) => [...root.querySelectorAll(s)]
const reduce = matchMedia('(prefers-reduced-motion: reduce)')
const asset = file => import.meta.env.BASE_URL + file
const clamp = n => Math.max(0, Math.min(1, n))
const ease = t => t*t*(3 - 2*t)
const ramp = (t, a, b) => ease(clamp((t-a)/(b-a)))
const bar = $('#topbar')
const menu = $('.menu')
function toggleMenu(open) {
  bar.classList.toggle('expanded',open)
  menu.setAttribute('aria-expanded',String(open))
}
menu.onclick = () => toggleMenu(!bar.classList.contains('expanded'))
document.addEventListener('click',e => {if (!e.target.closest('.menu')) toggleMenu(false)})
document.addEventListener('keydown',e => {
  if(e.key==='Escape' && bar.classList.contains('expanded')) {toggleMenu(false);menu.focus()}
})
for (const link of all('a[href^="#"]')) {
  link.onclick = ev => {
    if (ev.ctrlKey || ev.altKey || ev.metaKey || ev.shiftKey) return
    ev.preventDefault()
    const target = $(link.hash)
    if (!target) return
    if(location.hash!==link.hash) history.pushState(null,'',link.hash)
    target.scrollIntoView({behavior:reduce.matches?'instant':'smooth'})
    if (link.classList.contains('skip')) {
      target.tabIndex = -1
      target.focus({preventScroll:true})
    }
  }
}
const film=$('.film'), stage=$('.stage'), pedal=$('.pedal'), frame=$('#frame')
const intro=$('.hero-copy'), set=$('.scenery'), dual=$('.dual-copy'), hotspot=$('#lcd')
const links=all('#links a')
const scenes=links.map(a=>$(a.hash))
const gallery=$('.gallery')
const renderFrame=orbit(frame,asset,reduce)
let geom, queued=false, last='', scrollProgress=0, speed=0, previous=0
function measure(){
  const mobile=innerWidth<=820 && !(innerHeight<=555 && innerWidth>innerHeight)
  const h=stage.offsetHeight,w=stage.offsetWidth,size=pedal.offsetWidth
  const scale=mobile ? Math.min(w*1.04,h*.91)/size : Math.min(w*.615,h*1.20,1020)/size
  geom={h,w,size,scale,mobile,range:Math.max(1,film.offsetHeight-h),
    dx:mobile?0:Math.min(w*.208,358),dy:h*(mobile?.734:.523)-pedal.offsetTop,
    gallery:gallery.getBoundingClientRect().top+scrollY,
    stops:scenes.map(s=>s.getBoundingClientRect().top+scrollY)}
  scrollProgress=clamp(scrollY/geom.range)
  speed=previous=0
  draw()
}
// On the product stage the wheel drives the turn, and the page moves with it, one to one.
// Extra wheel travel stops at the end of the turn; the page is released once it is complete.
let glide=null, released=0
function wheel(e){
  if(reduce.matches || e.ctrlKey || e.defaultPrevented || !e.deltaY || Math.abs(e.deltaX)>Math.abs(e.deltaY) || document.querySelector('dialog[open]'))return
  const {range,h}=geom
  const delta=e.deltaY*(e.deltaMode===1?33:e.deltaMode===2?h:1)
  const at=glide?glide.at:scrollY
  if(!glide){
    if(delta>0 ? at>=range-1 : at<=0 || at+delta>=range){
      // Absorb what is left of the gesture that finished the turn.
      if(delta>0 && at<range+2 && e.timeStamp<released && e.cancelable)e.preventDefault()
      return
    }
    if(!e.cancelable)return
    glide={at,to:at,v:0,time:0}
  }
  e.preventDefault()
  // Reversing answers at once instead of first undoing the queued travel.
  if((glide.to-glide.at)*delta<0)glide.to=glide.at
  glide.to=Math.min(range,Math.max(0,glide.to+delta*1.35))
  draw()
}
function follow(time){
  const {range}=geom
  const dt=glide.time?Math.min(.05,(time-glide.time)/1000):1/60
  glide.time=time
  const rate=15, decay=Math.exp(-rate*dt), gap=glide.at-glide.to
  const step=(glide.v+rate*gap)*dt
  // Never faster than the picture can turn (the middle of the ramp runs 1.8x), so both arrive together.
  const top=.56*range*renderFrame.pace()*dt
  const next=glide.to+(gap+step)*decay
  const moved=Math.max(-top,Math.min(top,next-glide.at))
  glide.v=moved===next-glide.at?(glide.v-rate*step)*decay:moved/dt
  glide.at+=moved
  if(Math.abs(glide.to-glide.at)<.4 && Math.abs(glide.v)<12)glide.at=glide.to
  glide.set=glide.at
  scrollTo({top:glide.at,behavior:'instant'})
  glide.set=scrollY
  const done=glide.at===glide.to && !renderFrame.behind()
  scrollProgress=clamp(glide.at/range)
  speed=previous=0
  if(done){
    if(glide.at>=range)released=time+160
    glide=null
  }else draw()
  return done
}
function update(time){
  queued=false
  const {range,scale,dx,dy,stops,h,mobile}=geom
  const destination=clamp(scrollY/range)
  const dt=previous?Math.min(.08,(time-previous)/1000):1/60
  const gap=scrollProgress-destination
  // Dampen wheel notches on the product stage without taking over native scrolling.
  const led=Boolean(glide), arrived=led && follow(time)
  const settle=led ? arrived : reduce.matches || scrollY>range+h || (Math.abs(gap)<.00006 && Math.abs(speed)<.0008)
  if(led);
  else if(settle){
    previous=speed=0
    scrollProgress=destination
  }else{
    // Slow enough to blend one wheel notch into the next, quick enough to feel attached.
    const rate=18, decay=Math.exp(-rate*dt)
    const step=(speed+rate*gap)*dt
    scrollProgress=clamp(destination+(gap+step)*decay)
    speed=(speed-rate*step)*decay
    previous=time
    draw()
  }
  const p=scrollProgress
  const pitch = 1-ramp((innerHeight+scrollY-geom.gallery)/innerHeight,.015,.62)
  gallery.style.setProperty('--pitch',(pitch*13)+'deg')
  gallery.style.setProperty('--ratio',1-.076*pitch)
  const compact=scrollY>55
  bar.classList.toggle('float',compact)
  const active=stops.findLastIndex((v,i)=>v<=scrollY+Math.max(innerHeight*.35,100) || (i===1 && !reduce.matches && p>.53))
  if(last!==active){
    last=active
    links.forEach((el,i)=>{if(i===active)el.setAttribute('aria-current','location');else el.removeAttribute('aria-current')})
  }
  const reduced=reduce.matches
  const t=reduced?0:ramp(p,.01,.84)
  const title=reduced?0:ramp(p,0,.235)
  const fade=reduced?1:ramp(p,.59,.84)
  const move=reduced?0:ramp(p,.20,.84)
  const lift=Math.sin(t*Math.PI)
  renderFrame(t,settle)
  pedal.style.transform='translate3d('+dx*move+'px,'+(dy*move-lift*h*.017)+'px,0) scale('+(1+(scale-1)*move+.038*lift)+')'
  intro.style.opacity=1-title
  intro.style.transform='translateY('+title*54+'px)'
  intro.inert=title>.8
  set.style.opacity=1-title
  set.style.transform='translateY('+(-title*58)+'px) scale('+(1-.04*title)+')'
  dual.style.opacity=fade
  dual.style.transform='translateY('+((1-fade)*38)+'px)'
  dual.inert=fade<.8
  const visible=!reduced && p>.832
  hotspot.style.opacity=visible?1:0
  hotspot.style.pointerEvents=visible?'auto':'none'
  hotspot.inert=!visible
  $('.hero-model').setAttribute('aria-hidden', String(!visible))
}
function draw(){if(!queued){queued=true;requestAnimationFrame(update)}}
window.addEventListener('resize',measure)
window.addEventListener('scroll',()=>{
  // The scrollbar, keyboard and links take over from the wheel.
  if(glide && Math.abs(scrollY-glide.set)>2)glide=null
  draw()
},{passive:true})
window.addEventListener('wheel',wheel,{passive:false})
reduce.addEventListener('change',measure)
new ResizeObserver(measure).observe(stage)
measure()
document.fonts.ready.then(measure)

// title, picture, summary, details
const features={
 cenas:['Seis cenas por preset','visor-cenas','Cada preset guarda até seis versões do seu som. Você troca de uma para outra com o pé, sem sair do preset.',
  ['Use uma cena para a base, outra para o refrão e outra para o solo','Cada cena pode ligar e desligar efeitos e mudar ganho, volume e outros ajustes','Dê um nome e uma cor a cada uma; o LED do footswitch acende nessa cor','Escolha quais ajustes mudam com a cena e quais ficam iguais em todas']],
 cadeia:['Dois caminhos de som','visor','No modo Dual, a guitarra se divide em dois caminhos e se junta no final. Você pode usar um amplificador limpo de um lado e um com drive do outro.',
  ['Dois amplificadores e dois gabinetes no mesmo preset','Volume e posição estéreo separados para cada caminho','15 blocos, com segunda modulação, segundo delay e segundo reverb','O medidor DSP mostra quanto processamento ainda está livre']],
 sons:['25 efeitos novos','visor-sons','Além dos efeitos da Matribox, você ganha mais 25, com 257 timbres prontos para começar.',
  ['Chorus, vibe, rotary e tremolo','Delays e reverbs em estéreo','Pitch para baixar a afinação, subir oitavas e criar harmonias, também em acordes','Sintetizador e órgão tocados pela guitarra','Freeze, que segura um acorde enquanto você toca por cima']],
 looper:['Looper que corrige o tempo','visor-looper','Se você pisar um pouco antes ou depois, a pedaleira ajusta o fim da gravação para o loop não sair do ritmo.',
  ['Com o tempo marcado no Tap, o loop fecha na batida mais próxima','Sem tempo marcado, ela compara as palhetadas do começo e do fim','No modo Livre, o loop fecha exatamente onde você pisar','Até 30 segundos em estéreo, com gravação por cima']],
 controle:['Pedal, botões e footswitches','visor-controle','O pedal de expressão pode mudar vários ajustes ao mesmo tempo. Por exemplo: aumentar o ganho e diminuir o reverb.',
  ['Até três ajustes para cada posição do pedal (A e B) e mais três no EXP 2','O wah pode ligar quando você move o pedal e desligar quando para','Cada footswitch tem uma função no toque e outra ao segurar','Os três botões da tela principal controlam os ajustes que você escolher']],
 atalhos:['Atalhos para mudar tudo mais rápido','visor-atalhos','Segure GLOBAL e mexa no que você quer configurar. A pedaleira abre a tela certa, sem passar por menus.',
  ['GLOBAL + girar um botão: escolhe o que ele controla','GLOBAL + girar um ajuste do efeito: liga esse ajuste ao pedal','GLOBAL + pisar em A, B ou C: configura aquele footswitch','Segurar PARA na cadeia: move o bloco de lugar','Segurar MOD, DLY ou RVB: liga ou desliga o efeito']],
 nam:['Capturas NAM A2 Lite','visor-nam','Uma captura NAM copia o som de um amplificador ou pedal real. Você escolhe o arquivo no Studio e envia pelo cabo.',
  ['20 espaços na pedaleira, com o nome que você der','Funcionam em 44,1 kHz, a taxa de áudio da pedaleira','Arquivos em 48 kHz são convertidos pelo Studio antes do envio','Até duas capturas no mesmo preset, conforme o processamento livre','Ajustes de Gain, Tone e Volume para cada uma']],
 biblioteca:['Capturas NAM e IRs','','Escolha o arquivo no computador, dê um nome e envie pelo cabo USB. A captura copia o som de um amplificador; a IR copia o som da caixa e do microfone.',
  ['20 espaços para capturas NAM A2 Lite','10 espaços para IRs longas, de até 4.096 amostras','Conversão automática para 44,1 kHz']],
 equalizacao:['Analisador e equalizador','','Abra um arquivo de áudio e veja quanto ele tem de graves, médios e agudos.',
  ['Congele o gráfico para comparar os picos','Ouça o ajuste no computador antes de enviar','Use o EQ do preset para um som ou o EQ global para todos']],
 presets:['Presets no computador','','Busque pelo nome ou pelo banco, edite e salve quantas versões quiser.',
  ['Desfaça e refaça alterações','Edite as cenas sem a pedaleira por perto','Guarde cópias e envie de volta quando precisar']]
}
const info=$('#detail'), box=$('#lightbox'), viewer=$('#viewer')
all('dialog').forEach(d=>{
  $('.close',d).onclick=()=>d.close()
  d.addEventListener('click',e=>{if(e.target===d) {
    const r=d.getBoundingClientRect()
    if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)d.close()
  }})
})
all('[data-feature]').forEach(btn=>{
  btn.insertAdjacentHTML('beforeend','<span class="plus"><svg><use href="#add"/></svg></span>')
  btn.onclick=()=>{
    const key=btn.dataset.feature
    const [heading,picture,summary,points]=features[key]
    const image=picture?'<img alt="Tela da pedaleira: '+heading+'" width="1620" height="1040" src="'+asset(picture+'.webp')+'">':''
    const app=btn.classList.contains('card')
    $('.detail-body').innerHTML='<p class="eyebrow">OpenM2 '+(app?'Studio':'Firmware')+'</p><h2 id="detail-title">'+heading+'</h2>'+image+'<p>'+summary+'</p><ul>'+points.map(t=>'<li>'+t+'</li>').join('')+'</ul>'+
      '<button class="text-link">'+(app?'Ver no Studio':'Ver as telas')+'<svg><use href="#next"/></svg></button>'
    $('.detail-body button').onclick=()=>{
      info.close()
      if(app){showStudio(key==='equalizacao'?2:0);$('.gallery').scrollIntoView({block:'center',behavior:reduce.matches?'instant':'smooth'})}
      else showModel(key==='cenas'?2:1)
    }
    info.showModal()
    info.scrollTop=0
  }
})
const studioViews=[
 ['editor','Cadeia dupla','Os dois caminhos do som e os ajustes do efeito selecionado.'],
 ['serie','Em série','O som passa pelos efeitos da esquerda para a direita. Arraste um bloco para mudar a ordem.'],
 ['equalizador','Equalizador','Gráfico em tela cheia para ajustar graves, médios e agudos.']
]
let current=0
const photo=$('#studio-shot'), tabs=all('.gallery .tabs button')
function showStudio(index){
  const [name,title,text]=studioViews[index]
  current=index
  photo.src=asset(name+'-1920x1080.png')
  photo.alt='OpenM2 Studio · '+title+' '+text
  $('.caption').innerHTML='<strong>'+title+':</strong> '+text
  tabs.forEach((e,i)=>e.setAttribute('aria-pressed',String(index===i)))
  $('.prev').disabled=index===0
  $('.next').disabled=index===tabs.length-1
}
tabs.forEach((e,i)=>e.onclick=()=>showStudio(i))
$('.prev').onclick=()=>showStudio(current-1)
$('.next').onclick=()=>showStudio(current+1)
showStudio(0)
const zoom=$('.zoom-image'), scrollArea=$('.zoom-scroll')
$('.screen').onclick=()=>{
  $('img',zoom).src=photo.src
  $('img',zoom).alt=photo.alt
  zoom.classList.remove('zoomed')
  box.showModal()
}
zoom.onclick=e=>{
  const rect=zoom.getBoundingClientRect()
  const x=e.detail?(e.clientX-rect.x)/rect.width:.5,y=e.detail?(e.clientY-rect.y)/rect.height:.5
  if(zoom.classList.toggle('zoomed'))scrollArea.scrollTo(zoom.offsetWidth*x-scrollArea.clientWidth/2,zoom.offsetHeight*y-scrollArea.clientHeight/2)
}
const curves=Array.from({length:29},(_,i)=>{
 const amp=29+Math.sin(i*.13)*89
 return '<path d="M-30 '+(102+i*.8)+' C 88 '+(120-amp*2.1)+', 114 '+(138+amp*1.55)+', 213 '+(105-i*1.1)+' S 374 '+(128+amp*1.82)+', 450 '+(110-i*3)+'" stroke="hsl('+(22+i*.6)+' 83% '+(40+i*1.05)+'%)" stroke-width="1.35"/>'
}).join('')
$('.waves').innerHTML='<svg viewBox="0 0 400 230" preserveAspectRatio="none">'+curves+'</svg>'
$('.spectrum').innerHTML='<svg viewBox="0 0 400 230" preserveAspectRatio="none">'+Array.from({length:54},(_,i)=>{
 const level=(Math.sin(i*.62)*25+88+Math.sin(i*.321)*38+Math.cos(i*1.13)*17)*Math.sin(i*.058)
 return '<rect x="'+(i*7.5)+'" y="'+(113-level/2)+'" width="5.2" height="'+level+'" rx="2.6" stroke="none" fill="hsl('+(26+i*.2)+' 82% '+(52+10*Math.cos(i*.21))+'%)"/>'
}).join('')+'</svg>'
let model, loadingModel, request=0
async function showModel(screen){
  const id=++request
  viewer.showModal()
  if(!model){
    viewer.querySelector('.backup').src=asset(screen===undefined?'matribox.webp':'visor-'+[5,4,3,1,2][screen]+'.webp')
    viewer.querySelector('.viewer-bar').inert=true
  }
  try{
    if(!model){
      loadingModel??=import('./model.js').then(m=>m.createViewer(viewer,asset,reduce))
      model=await loadingModel
    }
    if(request!==id)return
    if(viewer.open) model.show(screen)
    viewer.querySelector('.viewer-bar').inert=false
  }catch(err){
    if(request!==id)return
    console.warn('Modelo indisponível',err.message)
    viewer.querySelector('.viewer-bar').inert=false
    viewer.dataset.static=''
    $('#status').textContent='Escolha um ângulo ou uma tela da pedaleira.'
    $('.zoom-buttons').hidden=true
    let selected=0
    const still=i=>{
      $('.backup').classList.toggle('detail',i===1)
      $('.backup').src=asset(['matribox','visor-'+[5,4,3,1,2][selected],'vista','traseira'][i]+'.webp')
      $('.backup').alt='Matribox II · '+all('.views button')[i].textContent
      all('.views button').forEach((b,j)=>b.setAttribute('aria-pressed',String(i===j)))
      all('.displays button').forEach((b,j)=>b.setAttribute('aria-pressed',String(i===1&&selected===j)))
    }
    all('.views button').forEach((b,i)=>b.onclick=()=>still(i))
    all('.displays button').forEach((b,i)=>b.onclick=()=>{selected=i;still(1)})
    model={show(i){selected=i??0;still(i===undefined?0:1)}}
    model.show(screen)
  }
}
all('[data-model]').forEach(el=>el.onclick=()=>showModel())
all('[data-lcd]').forEach(el=>el.onclick=()=>showModel(0))
