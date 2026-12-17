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
const saver=navigator.connection?.saveData
const gallery=$('.gallery')
// The stills share an optical center. Extra vertical overscan protects the diagonal views.
const ready=new Map([[0, frame.src]])
const pending=new Set()
let targetFrame=0, displaying=0, loading=0, prefetch=false
function displayBest(){
  let best=displaying
  for (const k of ready.keys()) if(Math.abs(k-targetFrame)<Math.abs(best-targetFrame)) best=k
  if(best!==displaying){
    displaying=best
    frame.src=ready.get(best)
    frame.removeAttribute('height')
  }
}
function fill(){
  if(reduce.matches || !prefetch || loading>=4) return
  const order = [72,...Array.from({length:71},(_,i)=>i+1)]
  const levels=k=> k%12===0 ? 0 : k%4===0 ? 1 : 2
  const priority=k=>k===targetFrame ? -1 : (levels(k)*74+Math.abs(k-targetFrame))
  const next=order.filter(k=>!pending.has(k)&&!ready.has(k)&&(!saver||k===targetFrame||k===72))
  next.sort((a,b)=>priority(a)-priority(b))
  while(loading<4 && next.length){
    const k=next.shift()
    pending.add(k)
    loading++
    const img=new Image()
    img.decoding='async'
    img.fetchPriority=k===targetFrame?'high':'low'
    img.src=asset(k===72?'vista.webp':'orbita/'+String(k).padStart(2,'0')+'.webp')
    img.decode().then(()=>{
      ready.set(k,img.src)
      pending.delete(k)
      displayBest()
    }).catch(()=>{}).finally(()=>{loading--; fill()})
  }
}
function renderFrame(k){
  if(k!==targetFrame){
    targetFrame=k
    prefetch=true
    displayBest()
    fill()
  }
}
window.addEventListener('load',()=>{
  if(!saver && !reduce.matches) setTimeout(()=>{prefetch=true;fill()},450)
})
let geom, queued=false, last=''
function measure(){
  const mobile=innerWidth<=820 && !(innerHeight<=555 && innerWidth>innerHeight)
  const h=stage.offsetHeight,w=stage.offsetWidth,size=pedal.offsetWidth
  const scale=mobile ? Math.min(w*1.04,h*.91)/size : Math.min(w*.615,h*1.20,1020)/size
  geom={h,w,size,scale,mobile,range:Math.max(1,film.offsetHeight-h),
    dx:mobile?0:Math.min(w*.208,358),dy:h*(mobile?.734:.523)-pedal.offsetTop,
    gallery:gallery.getBoundingClientRect().top+scrollY,
    stops:scenes.map(s=>s.getBoundingClientRect().top+scrollY)}
  update()
}
function update(){
  queued=false
  const {range,scale,dx,dy,stops,h,mobile}=geom
  const p=clamp(scrollY/range)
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
  renderFrame(Math.round(t*72))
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
window.addEventListener('scroll',draw,{passive:true})
reduce.addEventListener('change',measure)
new ResizeObserver(measure).observe(stage)
measure()
document.fonts.ready.then(measure)

const features={
 cenas:['Seis cenas por preset.','Salve um som de base e crie até seis variações. Para o refrão, abra o som com chorus. Para o solo, aumente o volume e traga o delay.','Escolha quais ajustes mudam por cena e quais ficam iguais. Você também pode decidir se o preset recupera as últimas mudanças ao voltar a ele.'],
 cadeia:['Uma cadeia do seu jeito.','Em série, o som passa por um efeito de cada vez. Em Dual, ele se divide em dois caminhos que voltam a se encontrar. Você pode misturar dois gabinetes e ajustar a posição de cada caminho no estéreo.','A beta tem 15 blocos, com uma segunda modulação, um segundo delay e um segundo reverb. O medidor na tela indica quanto processamento ainda está livre.'],
 sons:['Mais cores para a guitarra.','Experimente drives, fuzz, amplificadores, chorus, vibrato, rotary e novos reverbs. Os efeitos de sintetizador e órgão dão outra voz às notas da guitarra.','Experimente as capturas NAM de amplificadores e os impulsos de caixas. Use o Freeze para sustentar um acorde enquanto improvisa. Com a opção de cauda, as últimas repetições do delay e a ambiência do reverb continuam soando depois que você desliga o efeito.'],
 looper:['Grave a base e toque por cima.','O looper estéreo da beta registra até 30 segundos. Toque uma sequência de acordes, feche o loop e ensaie uma segunda parte sobre a primeira.','O ajuste de tempo continua disponível para sincronizar as repetições com a música. O estéreo preserva a separação entre esquerda e direita, inclusive quando você usa efeitos diferentes em cada lado.'],
 controle:['Um movimento, vários ajustes.','Associe o pedal de expressão a vários parâmetros. Em uma única pisada, você pode aumentar o ganho e reduzir o reverb.','Personalize os botões giratórios e a chave CTRL. Combine A + B ou B + C e escolha ações diferentes para um toque rápido e para um toque longo. No menu em português, o botão DRUM dá acesso aos ajustes da pedaleira.'],
 biblioteca:['Traga seus amps e caixas.','As capturas NAM reproduzem características de amplificadores e pedais. Os arquivos de impulso, ou IRs, trazem o som de caixas e microfones.','No Studio, importe arquivos em lote, compare a conversão com o original e organize até 20 capturas NAM e 10 IRs no perfil local da beta.'],
 equalizacao:['Encontre a frequência certa.','Acompanhe os graves, médios e agudos de um arquivo de áudio no analisador. Congele o gráfico, confira os picos e escute uma prévia do ajuste no computador.','Use o equalizador do preset para mudar um timbre específico. No equalizador global, compare dois ajustes para adaptar o conjunto ao ambiente.'],
 presets:['Cada ideia no seu lugar.','Busque um preset pelo nome ou pelo banco. Ajuste a base, crie variações para as cenas e salve uma cópia para testar outras combinações.','O Studio organiza arquivos e rascunhos no computador. Você pode desfazer e refazer edições. Em Dispositivo, confira a identificação e a compatibilidade da pedaleira e encontre o backup.']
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
    const [heading,...paragraphs]=features[key]
    const image=key==='cadeia'?'<img alt="Dois caminhos de sinal no visor do editor" src="'+asset('visor.webp')+'">':''
    const app=btn.classList.contains('card')
    $('.detail-body').innerHTML='<p class="eyebrow">OpenM2 '+(app?'Studio':'Firmware')+'</p><h2 id="detail-title">'+heading+'</h2>'+image+paragraphs.map(t=>'<p>'+t+'</p>').join('')+
      '<button class="text-link">'+(app?'Ver no Studio':'Explorar o visor')+'<svg><use href="#next"/></svg></button>'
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
 ['editor','Cadeia dupla.','Ajuste o drive de um lado e o amplificador do outro. Veja os dois caminhos e os controles do efeito selecionado.'],
 ['serie','Em série.','Leia os efeitos da esquerda para a direita. Arraste um bloco para mudar a ordem em que o som passa por eles.'],
 ['equalizador','Modo EQ.','Abra o gráfico em tela cheia para ajustar graves, médios e agudos com mais precisão.']
]
let current=0
const photo=$('#studio-shot'), tabs=all('.gallery .tabs button')
function showStudio(index){
  const [name,title,text]=studioViews[index]
  current=index
  photo.src=asset(name+'-1920x1080.png')
  photo.alt='OpenM2 Studio · '+title+' '+text
  $('.caption').innerHTML='<strong>'+title+'</strong> '+text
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
let model
async function showModel(screen){
  viewer.showModal()
  if(!model){
    viewer.querySelector('.backup').src=asset(screen===undefined?'matribox.webp':'visor-'+[5,4,3,1,2][screen]+'.webp')
    viewer.querySelector('.viewer-bar').inert=true
  }
  try{
    if(!model) model=await import('./model.js').then(m=>m.createViewer(viewer,asset,reduce))
    if(viewer.open) model.show(screen)
    viewer.querySelector('.viewer-bar').inert=false
  }catch(err){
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
