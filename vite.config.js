import { defineConfig } from 'vite'
import { readFileSync } from 'node:fs'

// Poses are numbered 0-288. Even ones come from frames/, the ones in between from meios/.
// Group 0 is a preview set at regular intervals, 1-12 are short runs, 13-24 fill the gaps.
// Keep the original Blender WebPs byte-for-byte, grouped to reduce round trips.
function orbitPacks(){
  const files=new Map()
  for(let group=0;group<=24;group++){
    const chunks=[],film=[],between=group>12
    // The same groups as H.264 key frames, plus the first and last poses in the preview set.
    const add=k=>{
      const bytes=readFileSync(new URL('./giro/'+k+'.264',import.meta.url)),header=Buffer.alloc(6)
      header.writeUInt16LE(k)
      header.writeUInt32LE(bytes.length,2)
      film.push(header,bytes)
    }
    if(!group){add(0);add(288)}
    for(let j=between?0:1;j<12;j++){
      const i=group===0?j*12:(group-(between?13:1))*12+j
      const bytes=readFileSync(new URL((between?'./meios/':'./frames/')+String(i).padStart(2,'0')+'.webp',import.meta.url))
      const header=Buffer.alloc(6)
      header.writeUInt16LE(i*2+(between?1:0))
      header.writeUInt32LE(bytes.length,2)
      chunks.push(header,bytes)
      add(i*2+(between?1:0))
    }
    files.set('orbita/v2-'+group+'.bin',Buffer.concat(chunks))
    files.set('orbita/h-'+group+'.bin',Buffer.concat(film))
  }
  return {
    name:'openm2-orbit',
    configureServer(server){
      server.middlewares.use((req,res,next)=>{
        const data=files.get(req.url.split('?')[0].slice(1))
        if(!data)return next()
        res.writeHead(200,{'Content-Type':'application/octet-stream','Content-Length':data.length})
        res.end(data)
      })
    },
    generateBundle(){
      for(const [fileName,source] of files)this.emitFile({type:'asset',fileName,source})
    }
  }
}

export default defineConfig({
  plugins:[orbitPacks()],
  base: './',
  build: { target: 'es2022', assetsInlineLimit: 0 },
})
