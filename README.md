# Formula Journey

Jogo de carreira no automobilismo de monopostos: comece desconhecido no kart e chegue à Fórmula 1. As sessões podem ser **pilotadas em 3D**, **assistidas** (a IA pilota o seu carro) ou **simuladas**.

## Como rodar

Requisitos: Node.js 20 ou mais recente.

```bash
npm install
```

```bash
npm run dev
```

Abra `http://localhost:5173`. Para gerar a versão final: `npm run build` (saída em `dist/`).

## Controles

| Ação | Teclado | Controle |
| --- | --- | --- |
| Acelerar / frear | ↑ / ↓ (ou W / S, Espaço) | RT / LT |
| Direção | ← → (ou A D) | analógico esquerdo |
| Marchas (câmbio manual) | E / Q | RB / LB |
| Câmera | C | Y / △ |
| Olhar para trás | B (segurar) | B / ○ |
| Chamar o box | P | X / □ |
| Reposicionar na pista | R | Select |
| Pausa | Esc | Start |

## O que tem no jogo

- **Criação do piloto**: nome, nacionalidade, idade, número, capacete e macacão, personalidade, estilo de pilotagem e pontos extras de atributo.
- **Cinco categorias** (Kart, F4, F3, F2, F1) com equipes, pilotos, regras de pontuação, formatos de fim de semana (baterias no kart, sprint com grid invertido, parada obrigatória na F2/F1) e carros próprios.
- **Física própria**: pneus com curva tipo Pacejka e círculo de atrito, transferência de carga, sensibilidade à carga, aerodinâmica, câmbio sequencial, travamento e patinação, temperatura e desgaste dos pneus, combustível, danos.
- **Corridas 3D**: 9 circuitos originais com relevo, zebras, áreas de escape, barreiras, boxes, arquibancadas e cenário; largada com semáforo, safety car, VSC, bandeiras amarela/azul/vermelha/quadriculada, penalidades (limites de pista, colisão, ultrapassagem sob bandeira), pit stops com troca de pneu e reparo, chuva que molha e seca a pista, replay pós-sessão.
- **IA** que segue a linha ideal, ataca, defende, dá passagem a quem está lapeando, erra sob pressão e faz pit stop por desgaste, dano, chuva ou regra.
- **Carreira**: propostas e contratos (salário, duração, status, objetivo), fins de semana completos, acerto do carro, programas de treino, evolução de atributos e reputação, mercado de pilotos entre temporadas (aposentadorias, promoções, transferências, novatos), lesões, rivalidades, notícias, campeonatos de pilotos e equipes, estatísticas, histórico e galeria de campeões.
- **Saves** no navegador (vários slots) e opções de dificuldade, duração das sessões, assistências (ABS, controle de tração, direção assistida, câmbio automático, linha ideal), gráficos e som.

## Testes

```bash
npm test
```

Os testes verificam se a IA completa voltas limpas em todas as pistas e categorias, simulam uma corrida inteira em tempo real e várias temporadas de carreira.

## Estrutura

- `src/game/` — regras da carreira, mundo, simulação rápida (sem React).
- `src/race3d/` — pista, física, IA, sessão de corrida, renderização, áudio, HUD.
- `src/screens/` — telas do jogo. `src/store/` — estado e saves.
