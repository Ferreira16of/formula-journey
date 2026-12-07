# Formula Journey

Jogo de carreira em monopostos (Kart → F4 → F3 → F2 → F1) no navegador. Sessões pilotáveis em 3D, assistidas (IA pilota) ou simuladas. Conteúdo 100% fictício (equipes, pilotos, circuitos originais).

## Stack
Vite + React 18 + TypeScript · three + @react-three/fiber/drei/postprocessing · zustand (saves com versão) · react-router · framer-motion · Vitest.

## Comandos
`npm run dev` (5173) · `npm run build` (`tsc -b && vite build`) · `npm test` (física/IA/carreira: a IA precisa fazer voltas limpas em todas as pistas e categorias).

## Qualidade (importante)
O usuário rejeitou uma versão "simples": quer bonito e ÓTIMO de jogar. Nada de protótipo. Verifique visualmente e jogando antes de dizer que está pronto. Física própria (Pacejka simplificado, círculo de atrito, transferência de carga, pneus, combustível, dano): mexeu na física, rode `npm test`.

## O que existe
5 categorias, 9 pistas, IA de corrida, safety car/VSC/bandeiras/penalidades, pit stops, chuva, replay, carreira (contratos, mercado, lesões, rivais, notícias), HUD de transmissão, controle (gamepad) e teclado, saves em slots no navegador.

## Roadmap restante
Negociação no meio da temporada e patrocínios, desenvolvimento do carro na temporada, estratégia de box/DRS mais rica, mais circuitos. Plano original: `~/.claude/plans/pasted-content-id-8788-formula-journey-quiet-brooks.md`.

Sem repositório remoto: faça commits locais e sugira criar um repo no GitHub.

## Memórias do projeto
- **Escopo entregue (Fase 1):** 5 categorias jogáveis (Kart → F1), física própria, 9 pistas originais, IA, carreira/mercado/notícias/rivais, replay.
- **Barra de qualidade:** o usuário rejeitou versão simplória (
ada de simplicidade... faz um jogo bonito e ÓTIMO de se jogar). Entregar sempre a versão completa, em português do Brasil, e verificar visualmente/jogando + 
pm test antes de concluir.
