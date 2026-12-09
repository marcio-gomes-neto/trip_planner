# ✈️ Planejador de Viagens

App local (um usuário só, sem login) para montar roteiros de viagem dia a dia e exportar um **PDF em formato de celular** com botões que abrem a rota no Google Maps.

- **Backend:** Node.js 24+ (TypeScript rodando direto no Node), Express 5, SQLite nativo (`node:sqlite`), Puppeteer para o PDF
- **Frontend:** React 19 + Vite, Tailwind 4, TanStack Query, Leaflet

## Como rodar

Requisito: **Node.js 24 ou mais novo** (o servidor usa a remoção de tipos nativa do Node e o `node:sqlite`).

```powershell
npm install
```

```powershell
npm run dev
```

Abra **http://localhost:5173**. A API sobe em `http://127.0.0.1:3001` e o Vite repassa `/api` para ela.

### Modo "produção" (um processo só)

```powershell
npm run build
```

```powershell
npm start
```

Abra **http://localhost:3001**. O servidor entrega o app compilado (`client/dist`) e a API na mesma porta.

### Chrome para o PDF

O PDF é gerado por um Chrome headless (Puppeteer). Se o `npm install` não baixou o Chrome (algumas versões do npm bloqueiam o script de instalação), rode:

```powershell
npx puppeteer browsers install chrome
```

Se não houver Chrome do Puppeteer, o servidor tenta usar o Google Chrome ou o Microsoft Edge instalados no sistema. Você também pode apontar um navegador com a variável `CHROME_PATH`.

## O que o app faz

**Viagens, dias e atividades**
- Várias viagens, cada uma com dias (com ou sem data) e várias atividades por dia
- Categorias com ícone (atração, museu, restaurante, café, natureza, transporte…), descrição, custo, código de reserva e link
- Reordenar arrastando, duplicar/mover atividade para outro dia, duplicar dia, alterar a data da viagem deslocando todos os dias

**Horários**
- Cada dia tem **hora de acordar + tempo para se arrumar = hora de saída**
- Ao mudar o despertador, você escolhe: só o despertador ou deslocar o dia inteiro
- Ajustar uma atividade (±5/15/30/60 min ou um novo horário): **só ela** ou **ela e todas as seguintes**
- "Encaixar": recalcula os horários em sequência (duração + deslocamento), a partir do início do dia ou de uma atividade
- Aviso de conflito ("chega 20 min atrasado") e de tempo livre entre atividades

**Mapas e deslocamentos**
- Mapa por dia com marcadores numerados, hospedagem e o trajeto
- Tempo/distância estimados entre os lugares (a pé, carro, bicicleta; transporte público é uma estimativa marcada com ≈); dá para informar o tempo manualmente
- Botão **Rota** em cada lugar: abre o Google Maps traçando a rota **da sua localização atual** até o destino
- Busca de lugares por nome, clique no mapa ou colando um link do Google Maps
- Mapa geral da viagem com todos os dias

**Extras**
- Hospedagens com check-in/check-out, reserva e telefone (o dia usa a hospedagem como ponto de partida)
- Orçamento por categoria e por dia, comparado ao orçamento da viagem
- Checklist de mala e de "antes de viajar", com sugestões
- Exportar para o calendário (`.ics`, com alarmes para acordar e para sair)
- Backup/importação da viagem em JSON

**PDF**
- Página de 420 × 747 px, pensada para ler no celular
- Capa com mapa geral e índice clicável → cada dia começa numa página nova, com mapa, horários e um botão grande "Traçar rota no Google Maps" por atividade
- Opções: mapas, descrições, custos, hospedagens, orçamento e checklist
- "Pré-visualizar" abre a mesma página no navegador

## Dados

Tudo fica em **`data/trip-planner.db`** (SQLite). Para fazer backup, copie esse arquivo (com o app parado) ou use *Backup (JSON)* no menu da viagem.

Variáveis de ambiente opcionais:

| Variável | Padrão | Para quê |
| --- | --- | --- |
| `API_PORT` | `3001` | Porta do servidor |
| `API_HOST` | `127.0.0.1` | Interface de rede. Com `npm start` e `0.0.0.0`, dá para abrir no celular pela rede local; como não há login, qualquer um na mesma rede também consegue |
| `DB_PATH` | `data/trip-planner.db` | Caminho do banco |
| `CHROME_PATH` | — | Navegador usado para gerar o PDF |

## Serviços gratuitos usados

Nenhum precisa de chave. Por serem serviços comunitários, o app guarda em cache as rotas calculadas e limita a frequência das buscas.

| Uso | Serviço |
| --- | --- |
| Mapa (tiles) | [OpenStreetMap](https://www.openstreetmap.org/copyright), em `tile.openstreetmap.org` |
| Busca de lugares | [Photon](https://photon.komoot.io) (Komoot), com [Nominatim](https://nominatim.org) como alternativa |
| Endereço a partir do ponto no mapa | Nominatim |
| Rotas e tempos | [OSRM](https://project-osrm.org) nos servidores da FOSSGIS (`routing.openstreetmap.de`) |
| Navegação | Links do Google Maps (só abre o app/site, sem API) |

Para trocar o provedor de mapa, edite `TILE_URL` e `TILE_ATTRIBUTION` em [client/src/lib/maps.ts](client/src/lib/maps.ts). Exemplos que exigem chave gratuita: MapTiler, Stadia Maps, Thunderforest.

## Estrutura

```
shared/   tipos e utilitários usados pelo servidor e pelo app
server/   API Express + SQLite + geração de PDF/ICS
  src/routes/    endpoints REST
  src/services/  horários, rotas, geocodificação, PDF, backup
client/   app React (Vite)
  src/pages/PrintPage.tsx   página que vira o PDF
data/     banco SQLite (criado na primeira execução)
```

Checagem de tipos:

```powershell
npm run typecheck
```
