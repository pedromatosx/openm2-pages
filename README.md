# OpenM2

[Explorar a Matribox II no navegador](https://pedromatosx.github.io/openm2-pages/)

Página de apresentação do OpenM2 1.0 para a Matribox II padrão (QME-100). Projeto independente, sem vínculo com a Sonicake.

## Experiência

- A rolagem percorre 145 posições de câmera renderizadas com Blender e Cycles. A opção de reduzir movimento do sistema deixa o conteúdo estático.
- **Explorar em 3D** abre o modelo glTF. Arraste para girar, use a roda ou dois dedos para ampliar. As setas, as teclas de mais e menos e Home também controlam a vista.
- Selecione **Visor** e toque na tela para avançar entre cinco telas de demonstração. As texturas foram redesenhadas em 2880 × 1632 a partir da interface emulada de 480 × 272.
- A galeria do Studio mostra capturas reais em 1920 × 1080, feitas offline. Selecione uma imagem para ampliar.

Este repositório contém o site e seus recursos visuais. A página não se conecta à pedaleira e ainda não vende nem distribui firmware ou instaladores.

## Desenvolvimento

Use Node.js 22.12 ou mais recente. Execute `npm ci` e `npm run dev`. Para gerar a versão estática em `dist/`, execute `npm run build`. Confira com `npm run preview -- --port 4173`.

## Testes

Com a prévia local ativa, instale os navegadores de teste e execute os cenários.

```sh
npx playwright install chromium webkit
node test.mjs desktop
node test.mjs mobile
node test.mjs layout
node test.mjs fallback
```

A variável `URL` aponta os testes para outra publicação. As capturas ficam em `test-results/`. O GitHub Pages serve a raiz do ramo `gh-pages`.

## Créditos

Modelagem e imagens do projeto OpenM2. A fonte [Inter](public/inter-LICENSE.txt) usa a SIL Open Font License. O visualizador usa [Three.js](public/three-LICENSE.txt) e [meshoptimizer](public/meshopt-LICENSE.txt).
