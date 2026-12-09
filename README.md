# ✈️ Planejador de Viagens

Monte roteiros de viagem dia a dia, com mapa, horários que se ajustam sozinhos e tempo de deslocamento entre os lugares. No fim, exporte um **PDF feito para o celular**, com um botão em cada parada que abre a rota no Google Maps a partir de onde você estiver.

![Node.js](https://img.shields.io/badge/Node.js-24%2B-339933?logo=nodedotjs&logoColor=white)
![React](https://img.shields.io/badge/React-19-61DAFB?logo=react&logoColor=black)
![TypeScript](https://img.shields.io/badge/TypeScript-strict-3178C6?logo=typescript&logoColor=white)
![SQLite](https://img.shields.io/badge/SQLite-local-003B57?logo=sqlite&logoColor=white)

> **Uso pessoal.** O app roda no seu computador, não tem login e guarda tudo num arquivo SQLite local. Mapas, buscas e rotas usam serviços gratuitos que não pedem chave de API.

---

## Funcionalidades

### Viagens, dias e atividades
- Várias viagens; cada uma com dias (com ou sem data) e várias atividades por dia
- Ao informar as datas da viagem, os dias são criados automaticamente
- Atividades com categoria e ícone (atração, museu, restaurante, café, vida noturna, compras, natureza, transporte, evento), **descrição**, custo, código de reserva e link
- Reordenar arrastando, duplicar, mover atividade para outro dia, duplicar dia
- Mudar a data da viagem deslocando todos os dias e hospedagens juntos

### Horários
- Cada dia tem **hora de acordar + tempo para se arrumar = hora de saída**
- Ao mudar o despertador, você escolhe: mudar só o despertador ou deslocar o dia inteiro
- Ajustar o horário de uma atividade (±5, 15, 30, 60 min ou um horário novo) **só nela** ou **nela e em todas as seguintes**
- **Encaixar**: recalcula os horários em sequência (duração + deslocamento) a partir do início do dia ou de uma atividade
- Avisos de conflito ("chega 20 min atrasado") e de tempo livre entre atividades
- Usar o mesmo despertador em todos os dias da viagem

### Mapas e deslocamentos
- Mapa de cada dia com os lugares numerados, a hospedagem e o trajeto
- Tempo e distância estimados entre um lugar e o seguinte (a pé, carro, bicicleta ou transporte público), começando pela hospedagem do dia
- Dá para informar o tempo de deslocamento manualmente quando você souber melhor
- Botão **Rota** em cada lugar: abre o Google Maps com a rota **da sua localização atual** até o destino
- Busca de lugares por nome, clique no mapa ou colando um link do Google Maps
- **Mapa geral** com todos os dias da viagem, cada um com uma cor

### Extras
- **Hospedagens**: check-in/check-out, código de reserva, telefone e custo; o dia é associado à hospedagem automaticamente pelas datas
- **Orçamento**: total por categoria e por dia, comparado ao orçamento da viagem
- **Checklist**: mala e pendências "antes de viajar", com sugestões prontas
- **Calendário**: exporta um `.ics` com as atividades e alarmes para acordar e para sair
- **Backup**: exporta e importa a viagem em JSON; também dá para duplicar uma viagem inteira

### PDF para o celular
- Páginas de 420 × 747 px, pensadas para ler no celular, sem precisar dar zoom
- **Capa** com mapa geral, índice clicável dos dias e anotações da viagem (telefones de emergência, voos…)
- **Cada dia começa numa página nova**: hora de acordar e de sair, hospedagem, mapa do dia e um cartão por atividade com o botão grande **"Traçar rota no Google Maps"**
- Todos os links funcionam dentro do PDF: rotas, sites, telefones e o índice
- Você escolhe o que entra: mapas, descrições, custos, hospedagens, orçamento e checklist
- Pré-visualização no navegador antes de baixar

---

## Começando

### Pré-requisitos

- **[Node.js](https://nodejs.org) 24 ou mais novo.** O servidor roda TypeScript direto no Node e usa o SQLite embutido (`node:sqlite`), então versões antigas não funcionam.
- **Google Chrome ou Microsoft Edge** instalado, ou o Chrome que o Puppeteer baixa (veja [Solução de problemas](#solução-de-problemas)). Ele só é usado para gerar o PDF.
- Conexão com a internet para mapas, buscas e rotas.

### Instalação

```bash
git clone https://github.com/marcio-gomes-neto/trip_planner.git
cd trip_planner
npm install
```

### Rodando em desenvolvimento

```bash
npm run dev
```

Abra **http://localhost:5173**. Esse comando sobe a API em `http://127.0.0.1:3001` e o app (Vite) com recarga automática; as chamadas para `/api` são repassadas para a API.

### Rodando em modo produção

Um processo só, que entrega o app compilado e a API na mesma porta:

```bash
npm run build
npm start
```

Abra **http://localhost:3001**.

O banco é criado sozinho na primeira execução, em `data/trip-planner.db`.

---

## Como usar

1. **Crie uma viagem**: nome, destino, datas, horário padrão de acordar e tempo para se arrumar, moeda e orçamento. Os dias são criados a partir das datas.
2. **Cadastre a hospedagem** na aba *Hospedagem*. Os dias entre o check-in e o check-out passam a sair dela, e o primeiro deslocamento de cada dia é calculado a partir do hotel.
3. **Adicione as atividades** de cada dia: busque o lugar, defina o início e a duração e escolha como vai chegar até lá. O mapa e os tempos de deslocamento são atualizados na hora.
4. **Ajuste os horários**: pelo relógio no cartão da atividade (só ela ou ela e as seguintes), pela hora de acordar ou pelo menu do dia (*Encaixar horários do dia*, *Ordenar por horário*). Fique de olho nos avisos de atraso.
5. **Exporte o PDF** pelo botão *Exportar PDF*: escolha as seções, confira em *Pré-visualizar* e clique em *Baixar PDF*.
6. **Mande o PDF para o celular** (WhatsApp, Google Drive, e-mail…). Durante a viagem, é só tocar em *Traçar rota no Google Maps* em cada parada.

---

## Acessar de outros computadores ou do celular (opcional)

Como os dados ficam num único arquivo, todos os aparelhos devem usar **a mesma instância** do app. Não copie nem sincronize o banco entre computadores com OneDrive, Google Drive ou Dropbox: o SQLite pode corromper se o arquivo for copiado enquanto está aberto.

O jeito mais simples e seguro é o **[Tailscale](https://tailscale.com)**, uma rede privada e criptografada entre os seus próprios aparelhos, gratuita para uso pessoal. Nada fica exposto na internet:

1. Instale o Tailscale em todos os aparelhos e entre com a mesma conta.
2. No computador que vai servir o app, rode `npm run build` e `npm start`.
3. No mesmo computador, rode:
   ```bash
   tailscale serve --bg 3001
   ```
   Na primeira vez ele pede para ativar HTTPS no painel do Tailscale.
4. Nos outros aparelhos, abra o endereço que ele mostrar (algo como `https://seu-pc.tailXXXX.ts.net`).

O computador que serve o app precisa estar ligado enquanto você usa dos outros aparelhos.

---

## Configuração

Variáveis de ambiente opcionais:

| Variável | Padrão | Para quê |
| --- | --- | --- |
| `API_PORT` | `3001` | Porta do servidor no modo produção (em desenvolvimento, o Vite espera a API na 3001) |
| `API_HOST` | `127.0.0.1` | Interface de rede. Use `0.0.0.0` para aceitar conexões da rede local; **como não há login, qualquer pessoa na mesma rede consegue acessar** |
| `DB_PATH` | `data/trip-planner.db` | Caminho do arquivo do banco |
| `CHROME_PATH` | — | Navegador usado para gerar o PDF |

Exemplo:

```powershell
# PowerShell
$env:API_PORT = "8080"; npm start
```

```bash
# bash / zsh
API_PORT=8080 npm start
```

---

## Dados e backup

- Tudo fica em **`data/trip-planner.db`**. Esse arquivo está no `.gitignore`, ou seja, **não vai para o GitHub**.
- Para fazer backup, copie o arquivo com o app parado, ou use *Baixar backup (JSON)* no menu de cada viagem.
- Para restaurar uma viagem, use *Importar backup* na tela inicial.

---

## Serviços externos

Todos são gratuitos e não precisam de chave. Por serem serviços comunitários, o app guarda as rotas calculadas em cache e limita a frequência das buscas.

| Uso | Serviço |
| --- | --- |
| Mapa (tiles) | [OpenStreetMap](https://www.openstreetmap.org/copyright) (`tile.openstreetmap.org`) |
| Busca de lugares | [Photon](https://photon.komoot.io), com [Nominatim](https://nominatim.org) como alternativa |
| Endereço a partir de um ponto no mapa | [Nominatim](https://nominatim.org) |
| Tempo e distância de deslocamento | [OSRM](https://project-osrm.org) nos servidores da FOSSGIS (`routing.openstreetmap.de`) |
| Navegação | Links do Google Maps (só abrem o app ou o site, sem usar API) |

O tempo de **transporte público** é uma estimativa feita a partir do tempo de carro e aparece com o sinal **≈**. Se o serviço de rotas não responder, o app usa uma estimativa em linha reta.

Para trocar o provedor do mapa, edite `TILE_URL` e `TILE_ATTRIBUTION` em [`client/src/lib/maps.ts`](client/src/lib/maps.ts). MapTiler, Stadia Maps e Thunderforest têm planos gratuitos com chave.

---

## Scripts

| Comando | O que faz |
| --- | --- |
| `npm run dev` | API + app em modo desenvolvimento, com recarga automática |
| `npm run build` | Compila o app para `client/dist` |
| `npm start` | Servidor de produção (app + API na porta 3001) |
| `npm run typecheck` | Checagem de tipos do servidor e do app |

---

## Tecnologias

| Parte | Stack |
| --- | --- |
| Servidor | Node.js (TypeScript nativo), Express 5, `node:sqlite`, Zod, Puppeteer |
| App | React 19, Vite, Tailwind CSS 4, TanStack Query, React Router, Leaflet, dnd-kit, date-fns |
| PDF | Chrome headless renderiza a rota `/trips/:id/print` do próprio app |

## Estrutura do projeto

```
trip_planner/
├── shared/                 tipos e utilitários usados pelo servidor e pelo app
├── server/
│   └── src/
│       ├── index.ts        servidor Express
│       ├── db.ts           conexão e migrações do SQLite
│       ├── schemas.ts      validação das requisições (Zod)
│       ├── routes/         endpoints da API
│       └── services/       horários, rotas, busca de lugares, PDF, calendário, backup
├── client/
│   └── src/
│       ├── pages/          lista de viagens, viagem e página de impressão (PrintPage.tsx vira o PDF)
│       ├── components/     dia, atividade, mapas, formulários, abas
│       └── lib/            horários, formatação, categorias, mapas
└── data/                   banco SQLite (criado na primeira execução, fora do Git)
```

## API

Todas as rotas ficam sob `/api`. As que alteram dados devolvem a viagem completa já atualizada.

| Recurso | Rotas |
| --- | --- |
| Viagens | `GET /trips` · `POST /trips` · `GET/PATCH/DELETE /trips/:id` · `POST /trips/:id/duplicate` · `POST /trips/:id/apply-wake` |
| Exportação | `GET /trips/:id/pdf` · `GET /trips/:id/ics` · `GET /trips/:id/export` · `POST /trips/import` |
| Dias | `POST /trips/:id/days` · `PATCH/DELETE /days/:id` · `POST /days/:id/` + `duplicate`, `reorder`, `shift`, `pack`, `sort-by-time`, `recompute-travel` |
| Atividades | `POST /days/:id/activities` · `PATCH/DELETE /activities/:id` · `POST /activities/:id/duplicate` · `POST /activities/:id/move` |
| Hospedagens | `POST /trips/:id/accommodations` · `PATCH/DELETE /accommodations/:id` |
| Checklist | `POST /trips/:id/checklist` · `PATCH/DELETE /checklist/:id` |
| Lugares | `GET /geo/search` · `GET /geo/reverse` · `POST /geo/resolve-link` |
| Saúde | `GET /health` |

---

## Solução de problemas

**"Falha ao gerar o PDF" ou navegador não encontrado**
O PDF precisa de um Chrome. Algumas versões do npm bloqueiam o download automático do Chrome do Puppeteer durante o `npm install`. Baixe manualmente:

```bash
npx puppeteer browsers install chrome
```

Sem ele, o servidor procura o Google Chrome ou o Microsoft Edge nos caminhos padrão do Windows, macOS e Linux. Se o seu estiver em outro lugar, informe com `CHROME_PATH`.

**Erro `Unknown file extension ".ts"` ou `node:sqlite` não encontrado ao iniciar o servidor**
Sua versão do Node é antiga. Confira com `node -v` e instale a 24 ou mais nova.

**"Port 5173 is already in use" ou porta 3001 ocupada**
Já existe outra instância rodando. Feche a outra janela do terminal ou finalize o processo que está usando a porta.

**Mapa em branco, busca sem resultados ou deslocamento "em linha reta"**
Os serviços gratuitos de mapa e rota às vezes ficam lentos ou fora do ar. Confira a conexão e tente de novo em alguns minutos; as rotas que já foram calculadas ficam em cache.
