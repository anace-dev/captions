# Guia de Desenvolvimento — Captions by anace.dev

> **Nome do produto:** *Captions by anace.dev* (curto: *Captions*), antes *TransCoder.ai* e *Transcode*. Os **identificadores internos continuam com o nome antigo de propósito** — trocá-los apagaria o histórico e as configurações de quem já usa: banco `TransCoderDB`, chave `transcoder_settings`, flags `legacy_imported:*`, elemento `<transcoder-widget>` e `schema: 'transcoder.meeting/v2'` no JSON exportado. Não renomeie sem escrever uma migração.

Guia técnico para quem vai manter ou evoluir a extensão. Para visão de produto e uso, veja o [README](../README.md).

> **Atenção:** o [`docs/WIKI.md`](WIKI.md) descreve a **v1** (React/Tailwind, Zoom, caminhos como `src/content/utils/…` e `src/options/…`, permissões `activeTab`/`scripting`). Ele **não** reflete o código atual. Use este guia como referência técnica.

---

## Sumário

1. [Setup e comandos](#1-setup-e-comandos)
2. [Estrutura de pastas](#2-estrutura-de-pastas)
3. [Arquitetura](#3-arquitetura)
4. [Ciclo de vida de uma reunião](#4-ciclo-de-vida-de-uma-reunião)
5. [Mensageria tipada](#5-mensageria-tipada)
6. [Persistência](#6-persistência)
7. [Buffer de legendas](#7-buffer-de-legendas)
8. [Adaptadores de plataforma (Meet/Teams)](#8-adaptadores-de-plataforma-meetteams)
9. [IA (BYOK)](#9-ia-byok)
10. [Google Drive](#10-google-drive)
11. [Exportação](#11-exportação)
12. [Configurações](#12-configurações)
13. [Interfaces: widget, popup e Studio](#13-interfaces-widget-popup-e-studio)
14. [Testes](#14-testes)
15. [Build, empacotamento e release](#15-build-empacotamento-e-release)
16. [Depuração](#16-depuração)
17. [Receitas: tarefas comuns](#17-receitas-tarefas-comuns)
18. [Convenções](#18-convenções)
19. [Armadilhas e dívidas conhecidas](#19-armadilhas-e-dívidas-conhecidas)

---

## 1. Setup e comandos

**Requisitos:** Node 20+ (o `vite.config.ts` usa `import … with { type: 'json' }`), Chrome/Edge/Brave ≥ 123 (`minimum_chrome_version`).

| Comando | O que faz |
|---|---|
| `npm install` | Instala dependências |
| `npm run dev` | Vite + `@crxjs/vite-plugin` com HMR na porta **5173** (fixa, `strictPort`). Carregue `dist/` como extensão sem compactação |
| `npm run build` | `tsc --noEmit` (typecheck) + `vite build` → `dist/` |
| `npm run typecheck` | Só o typecheck |
| `npm test` | `node --test` com `tsx` sobre `test/*.test.ts` |
| `npm run package:zip` | Build + `scripts/zip.mjs` → `release/captions-anace-v<versão>.zip` |

**Carregar no navegador:** `chrome://extensions` → Modo do desenvolvedor → **Carregar sem compactação** → selecione `dist/`. Depois de cada `build`, clique em **Recarregar** no card da extensão e **recarregue a aba** da reunião (o content script antigo fica órfão — ver [§16](#16-depuração)).

### Variáveis de build (`.env`)

Copie `.env.example` para `.env` (o `.env` não é versionado). O Vite injeta as variáveis `VITE_*` no bundle durante o build; elas são lidas em `src/shared/env.ts` (objeto `ENV`).

| Variável | Uso |
|---|---|
| `VITE_GOOGLE_CLIENT_ID` | OAuth Client ID do Google para o Drive. Usado quando o usuário não informou um Client ID no Studio |
| `VITE_DRIVE_ROOT_FOLDER` | Pasta raiz padrão no Drive (`Captions`) |
| `VITE_DRIVE_PROJECT_FOLDERS` | Pastas de projeto iniciais, separadas por vírgula |
| `VITE_DRIVE_DEFAULT_PROJECT` | Pasta de projeto padrão |

> Tudo que está no `.env` fica **legível dentro da extensão compilada**. Não coloque segredos (chaves de IA, client secrets). O Client ID do Google é público por natureza. Depois de alterar o `.env`, rode `npm run build` de novo.

Os valores de pastas são só **defaults**: quem já tem configurações salvas mantém as suas (edite no Studio).

**Dependências de runtime:** apenas `preact` e `idb`. Mantenha assim — o bundle total é ~125 KB e isso é uma meta explícita da v2.

---

## 2. Estrutura de pastas

```
manifest.json            MV3; lido pelo crxjs (vite.config.ts) — é a fonte da verdade
.env.example             modelo das variáveis de build (copie para .env, que não é versionado)
vite.config.ts           preact + crx; entrada extra: src/studio/index.html
scripts/zip.mjs          empacota dist/ em release/
src/
  background/            SERVICE WORKER — único dono do IndexedDB
    index.ts             roteador de mensagens, registro de capturas, ciclo de vida, badge
    db.ts                IndexedDB (idb): meetings + utterances
    llm.ts               cliente multi-provedor (OpenAI, Anthropic, Gemini, Ollama, compatível)
    drive.ts             OAuth (chrome.identity) + upload multipart no Drive
  content/               CONTENT SCRIPT — roda em meet.google.com e domínios do Teams
    index.ts             orquestrador: detecta chamada, observa legendas, monta o widget
    platforms.ts         adaptadores Meet/Teams (TODOS os seletores de DOM ficam aqui)
    caption-buffer.ts    transforma o DOM de legendas em falas finais (puro, testado)
    titles.ts            extrai nome da reunião do document.title (puro, testado)
    legacy.ts            migração única dos dados da v1 gravados na origem do site
    widget/              painel flutuante (Preact, Shadow DOM fechado)
  popup/                 popup da ação: status da aba + reuniões recentes
  studio/                app em aba (também é a options_ui): visão geral, reunião, configurações
  shared/                código usado em todos os contextos
    types.ts             modelos de domínio (Meeting, Utterance, AppSettings…)
    messages.ts          contrato de mensagens tipado + send()/post()
    settings.ts          defaults, deepMerge, normalização v1→v2, readSettings(), pastas do Drive
    env.ts               valores do .env (ENV) + limpeza de nomes de pasta
    export.ts            Markdown/TXT/JSON + nomes e caminhos de arquivo
    format.ts            datas, durações, participação por orador, paleta de cores
  ui/                    design tokens (base.css), ícones SVG, componentes comuns
  assets/icons/          ícones 16/32/48/128
test/                    node:test (buffer, títulos, shared)
_v1_backup/              código da v1 (ignorado no git) — só para consulta
```

---

## 3. Arquitetura

Extensão **Manifest V3** com três tipos de contexto. A regra central: **só o service worker grava dados**. Content script, popup e Studio pedem tudo por mensagem.

```mermaid
flowchart LR
  subgraph Page["Aba da reunião (meet.google.com / teams…)"]
    DOM["DOM de legendas"] -->|MutationObserver 150 ms| AD["PlatformAdapter<br/>platforms.ts"]
    AD -->|CaptionRow[]| BUF["CaptionBuffer"]
    BUF -->|onLive / onFinal| CS["content/index.ts"]
    CS --> W["Widget (Shadow DOM)"]
  end

  subgraph SW["Service worker (background/)"]
    R["Roteador<br/>index.ts"] --> DB[("IndexedDB<br/>TransCoderDB")]
    R --> LLM["llm.ts"]
    R --> DR["drive.ts"]
    R --> DL["chrome.downloads"]
    R --> SS[("storage.session<br/>capturas por aba")]
    R --> SL[("storage.local<br/>configurações")]
  end

  CS <-->|send / post| R
  P["Popup"] <-->|send| R
  ST["Studio"] <-->|send| R
  R -.->|broadcast<br/>captures-changed / meetings-changed| P
  R -.-> ST
  LLM -.->|HTTPS| AI["OpenAI / Anthropic / Gemini / Ollama"]
  DR -.->|HTTPS| GD["Google Drive API"]
```

**Por que assim (decisões da v2):**

- **IndexedDB só no worker:** na v1 o content script gravava no IndexedDB da *origem do site*, então o histórico ficava espalhado entre `meet.google.com`, `teams…` e o Studio não via tudo. `legacy.ts` recupera esses dados uma vez por host.
- **Estado de captura em `chrome.storage.session`:** o worker MV3 é suspenso a qualquer momento; estado em memória se perde. Tudo que precisa sobreviver entre eventos vai para `storage.session` (capturas) ou IndexedDB (reuniões).
- **Observar só o contêiner de legendas:** a v1 observava o `<body>` inteiro. Agora o `MutationObserver` fica no root de legendas e a leitura é agrupada em 150 ms; a detecção de chamada roda a cada 2 s.

---

## 4. Ciclo de vida de uma reunião

```mermaid
sequenceDiagram
  participant CS as content/index.ts
  participant SW as background/index.ts
  participant DB as IndexedDB

  loop a cada 2 s (check)
    CS->>CS: adapter.inCall()?
  end
  CS->>SW: session/start {platform, title, url, userEmail}
  SW->>SW: captura anterior na aba? mesma sala e < 10 min → retoma
  SW->>DB: putMeta (nova reunião)
  SW-->>CS: {meeting, resumed}
  CS->>CS: observa captionsRoot(), monta widget
  loop legendas
    CS->>CS: CaptionBuffer.ingest() / tick() a cada 500 ms
    CS->>SW: session/utterance (post, fire-and-forget)
    SW->>DB: addUtterance (put por id → correções substituem)
  end
  CS->>SW: session/status (waiting-captions / recording / paused, título)
  Note over CS: 3 checagens seguidas fora da chamada (~6 s)<br/>ou aba fechada (tabs.onRemoved)
  CS->>SW: session/end
  SW->>SW: vazia ou < minMeetingSeconds → descarta
  SW->>SW: autoSummarize → llm.analyze('all')
  SW->>SW: autoExport → chrome.downloads
  SW->>SW: Drive autoUpload
  SW->>DB: purge (retenção)
```

Pontos importantes:

- **Status da captura** (`CaptureStatus`): `idle` → `waiting-captions` → `recording` ⇄ `paused` → `saving`. O badge do ícone reflete o status (`CC`, `REC`, `II`, `…`).
- **Retomada:** recarregar a página ou a navegação "soft" do Teams não divide a reunião — se a reunião anterior da aba ainda não terminou, teve atividade há < 10 min e é a mesma sala (no Teams, qualquer URL), ela é retomada.
- **Clique em "Sair":** não encerra imediatamente (o usuário pode cancelar um "deseja sair?"); força `notInCall = 2` e verifica de novo em 1,2 s.
- **Fechar a aba:** `chrome.tabs.onRemoved` encerra a sessão no worker, então o resumo é gerado mesmo assim.
- **`endedAt`:** usa `lastActivityAt` (limitado a no máximo 15 s antes de agora) para não contar o tempo ocioso depois da última fala.
- **Housekeeping** (`onStartup` / `onInstalled`): fecha reuniões abertas há > 30 min sem atividade (crash/fechamento do navegador) e aplica a retenção. Na instalação, abre o Studio.

---

## 5. Mensageria tipada

Arquivo: `src/shared/messages.ts`.

- `MessageMap` é o **contrato único**: cada chave tem `req` e `res`. O compilador garante que remetente e handler concordam.
- `send(type, payload)` — `Promise<Res>`; lança `Error` com a mensagem do worker se `ok: false`.
- `post(type, payload)` — fire-and-forget, nunca lança (uso em caminhos quentes do content script; sobrevive a contexto invalidado).
- Resposta sempre no envelope `Reply<T> = { ok: true, data } | { ok: false, error }`.
- **Broadcasts** (worker → UIs): `{ event: 'captures-changed' }`, `{ event: 'meetings-changed', id? }` e `{ event: 'settings-changed' }`. As UIs escutam com `useBroadcast` (`src/ui/common.tsx`). O roteador ignora mensagens sem `type`.

| Grupo | Mensagens |
|---|---|
| Sessão (content → worker) | `session/start`, `session/status`, `session/utterance`, `session/end` |
| Capturas | `capture/current`, `capture/all` |
| Reuniões | `meeting/list`, `meeting/get`, `meeting/rename`, `meeting/delete`, `meeting/tag`, `meeting/merge`, `meeting/export`, `meeting/drive-upload` |
| IA | `ai/analyze`, `ai/chat`, `ai/test` |
| Configurações | `settings/get`, `settings/save` (aceita `DeepPartial`) |
| Drive | `drive/connect`, `drive/disconnect`, `drive/sync-all` |
| Dados | `data/purge`, `data/import-legacy` |
| UI | `ui/open-studio` (reutiliza a aba do Studio se já existir) |

Existe também uma mensagem **worker/popup → content** fora do contrato: `{ cmd: 'show-widget' }`, que reexibe o widget depois de fechado.

---

## 6. Persistência

### IndexedDB — `TransCoderDB` v1 (`src/background/db.ts`)

Mesmo nome e stores da v1, para manter o histórico.

| Store | keyPath | Índices | Valor |
|---|---|---|---|
| `meetings` | `id` | `by-startedAt`, `by-platform` | `MeetingMeta` (sem a transcrição) |
| `utterances` | `id` | `by-meeting`, `by-timestamp` | `Utterance & { meetingId }` |

- IDs: reunião `mtg_<ts>_<rand>`, fala `utt_<ts>_<seq><rand>`.
- `addUtterance` faz `put` pelo id: **reemitir a mesma fala com texto corrigido substitui a anterior** e só incrementa `utteranceCount` se o id for novo.
- `getMeeting` junta meta + falas ordenadas por `timestamp` e recalcula `utteranceCount`.
- `mergeMeetings(target, source)`: move as falas da origem para o destino, deslocando timestamps se houver sobreposição, e apaga a origem.
- `purge(days, onlyIfExported)`: apaga reuniões iniciadas antes do corte; com `onlyIfExported`, preserva as que nunca foram baixadas nem enviadas ao Drive.
- **Mudou o schema?** Incremente a versão em `openDB('TransCoderDB', N, { upgrade })` e trate a migração no `upgrade` — o banco tem dados reais de usuários desde a v1.

### `chrome.storage.local`

- `transcoder_settings` — `AppSettings` (inclui chaves de API e token do Drive, **em texto puro**).
- `legacy_imported:<host>` — marca a migração da v1 por site.

### `chrome.storage.session`

- `captures` — `Record<tabId, TabCapture>`. Limpo no `onStartup`.

---

## 7. Buffer de legendas

Arquivo: `src/content/caption-buffer.ts` — **puro, sem DOM**, com relógio injetável. É a parte mais delicada do projeto; qualquer mudança aqui precisa de teste em `test/caption-buffer.test.ts`.

**Entrada:** a cada leitura o adaptador entrega todas as linhas visíveis como `CaptionRow { key, speaker, text }`. `key` é estável por elemento DOM (WeakMap em `platforms.ts`), o que permite vários oradores simultâneos.

**Saída:** `onFinal(utterance)` (pode ser chamado de novo com o mesmo `id` para corrigir) e `onLive(open[])` (falas ainda em andamento, para o widget).

| Parâmetro | Valor | Efeito |
|---|---|---|
| `silenceMs` | 1800 ms | Linha sem mudança por esse tempo é finalizada |
| `reopenMs` | 8000 ms | Se uma linha finalizada volta a crescer dentro dessa janela, **estende a mesma fala** (mesmo id); depois disso, vira fala nova só com as palavras novas |
| `tick()` | a cada 500 ms | Chamado pelo content script |
| `recent` | 60 últimas falas | Usado para detectar linhas re-montadas (lista virtual do Teams) |
| Limpeza de chaves | 5 min sem ver | Remove estado de linhas que sumiram |

**Funções de texto (exportadas e testadas):**

- `mergeText(existente, novo)` — crescimento progressivo, refinamento de pontuação/caixa, leitura parcial transitória, corte do início do bloco pelo Meet (sufixo = prefixo), revisão no meio (similaridade ≥ 0,5).
- `delta(base, raw)` — só as palavras novas de `raw` depois do que `base` já cobriu.
- `similarity(a, b)` — fração das palavras de `b` presentes em `a` (sem ordem).

Comparações usam palavras normalizadas (minúsculas, só letras/dígitos Unicode).

---

## 8. Adaptadores de plataforma (Meet/Teams)

Arquivo: `src/content/platforms.ts`. **Todos os seletores de DOM ficam aqui.** Meet e Teams mudam o DOM com frequência — é o lugar que mais vai quebrar.

```ts
interface PlatformAdapter {
  id: Platform;
  inCall(): boolean;                         // há chamada ativa?
  captionsRoot(): HTMLElement | null;        // contêiner das legendas (cacheado enquanto conectado e visível)
  readRows(root): CaptionRow[];              // linhas visíveis → {key, speaker, text}
  title(): string;
  isGenericTitle(t): boolean;                // título placeholder que deve ser substituído
  userEmail(): string | null;                // conta logada (lida de aria-label/title)
  isLeaveControl(el): boolean;               // clique em "sair"/"desligar"
  enableCaptions(): boolean;                 // tenta ligar as legendas
  captionsHelp: string;                      // dica exibida no widget
}
```

**Estratégia dos seletores:** cada consulta tem uma lista de fallbacks, do mais específico (`jsname`, `data-tid`) ao mais semântico (`role="region"` + `aria-label` contendo "caption/legenda/subtítulo…" em vários idiomas). Prefira sempre atributos semânticos/ARIA a classes ofuscadas.

**Quando a captura quebrar:**

1. Abra a reunião, ative as legendas e inspecione o contêiner.
2. Verifique na ordem: `inCall()` → `captionsRoot()` → `readRows()` (no console da página o content script não é acessível diretamente; adicione `console.debug` temporário ou teste os seletores com `document.querySelector`).
3. Adicione o novo seletor **no início** da lista de fallbacks, sem remover os antigos (usuários podem estar em versões diferentes da UI).
4. Teams agrupa falas consecutivas sob um único autor: `readRows` herda o último orador visto.

**Títulos** (`titles.ts`, puro e testado): o Teams usa `"<seção> | <reunião> | Microsoft Teams"`; o código descarta seções conhecidas em vários idiomas (`TEAMS_SECTIONS`). O Meet usa `"Meet – <nome>"` ou só o código `abc-defg-hij`. Um título renomeado pelo usuário (`titleEdited`) nunca é sobrescrito.

---

## 9. IA (BYOK)

Arquivo: `src/background/llm.ts`. Todas as chamadas saem do **service worker** com `fetch`, timeout de 120 s.

| Provedor | Endpoint | Observações |
|---|---|---|
| `openai` | `{baseUrl}/chat/completions` | `response_format: json_object` quando pede JSON |
| `openai-compatible` | `{baseUrl}/chat/completions` | Chave opcional; sem `response_format` |
| `anthropic` | `api.anthropic.com/v1/messages` | Header `anthropic-dangerous-direct-browser-access: true`, `max_tokens: 4096` |
| `gemini` | `generativelanguage.googleapis.com/v1beta/models/{model}:generateContent` | `responseMimeType: application/json` quando pede JSON |
| `ollama` | `{baseUrl}/api/chat` | `stream: false`, `format: json` |

- **`analyze(type)`**: `'all'` faz **uma** chamada que devolve JSON `{ summary, decisions, actionItems }` (a v1 fazia três). `parseAnalysisJson` tolera cercas ``` e texto ao redor; se falhar, o texto inteiro vira `summary`. Tipos individuais (`executive`, `actionItems`, `decisions`) fazem uma chamada cada.
- **Transcrição enviada:** `[HH:MM] Orador: texto [marcado: action-item, …]`. Falas marcadas recebem prioridade no prompt.
- **`chat`**: transcrição completa no `system` + últimas 10 mensagens do histórico.
- **Idioma:** `aiLanguage` → frase fixa em `LANG` (fallback `pt-BR`; `auto` = idioma da transcrição).
- **Prompts** editáveis pelo usuário: `settings.prompts` (defaults em `shared/settings.ts`).
- **Permissões de host:** os domínios dos provedores não estão em `host_permissions`; o Studio pede a permissão opcional (`optional_host_permissions: https://*/*, http://*/*`) ao clicar em **Testar conexão**.
- **Modelos padrão / lista sugerida:** `PROVIDERS` em `shared/settings.ts`. Modelos aposentados da v1 são migrados em `normalizeSettings`.

---

## 10. Google Drive

Arquivo: `src/background/drive.ts`. Escopos: `drive.file` (só arquivos criados pela extensão), `userinfo.email`, `userinfo.profile`.

- **Client ID:** `googleClientId()` (`shared/settings.ts`) usa o ID digitado no Studio (`googleDrive.clientId`) e, se vazio, `VITE_GOOGLE_CLIENT_ID` do `.env`. Só o ID digitado é salvo nas configurações; o do `.env` é lido na hora de usar.
- **Dois fluxos de login:**
  - Sem Client ID (nem no Studio nem no `.env`) → `chrome.identity.getAuthToken` (exige bloco `oauth2` no manifest; só funciona no build da Chrome Web Store — **hoje o manifest não tem esse bloco**).
  - Com Client ID → `launchWebAuthFlow` (implicit flow, `response_type=token`). Funciona em Edge/Brave e em builds sem compactação. O redirect é `chrome.identity.getRedirectURL()` (`https://<id-da-extensão>.chromiumapp.org/`, exibido nas configurações) e precisa estar cadastrado no Google Cloud.
- Token e expiração ficam em `settings.googleDrive`; renovação silenciosa (`interactive: false`) 60 s antes de expirar.

### Pastas de projeto

Estrutura no Drive: **`<folderName>/<pasta de projeto>/<YYYY-MM-DD>/<arquivo>`** (a data só com `organizeByDate`). Montada por `driveFolderPath()` (`shared/export.ts`). `folderName` aceita `/` para subpastas (`Transcricao/Clientes` vira duas pastas aninhadas).

- Cada reunião guarda `googleDriveFolder` (pasta de projeto) e `googleDriveFolderPath` (caminho completo usado no último envio). `drive/sync-all` ("Enviar pendentes") inclui também as reuniões cujo `googleDriveFolderPath` difere do caminho calculado com as configurações atuais — assim, mudar a raiz ou remover uma pasta e clicar em "Enviar pendentes" **move** os arquivos já enviados. Reuniões enviadas antes desse campo existir entram uma vez nessa lista.
- Reconectar o Drive também dispara `drive/sync-all`.

- `googleDrive.projectFolders: string[]` — pastas disponíveis, editadas em Studio → Configurações → Google Drive (adicionar, remover, marcar padrão).
- `googleDrive.defaultProjectFolder` — pasta padrão. `normalizeSettings` garante que a lista nunca fica vazia e sempre contém a padrão; nomes passam por `cleanFolderName` (sem `/` nem `\`, sem duplicatas ignorando maiúsculas).
- **Escolha no envio:** o botão "Enviar ao Drive" do `MeetingView` abre um diálogo (`DriveFolderPicker`) com a lista e prévia do caminho; envia `meeting/drive-upload { id, folder }`.
- **Qual pasta é usada** (`resolveProjectFolder`): a pedida, se existir na lista → senão a pasta onde a reunião já está (`MeetingMeta.googleDriveFolder`) → senão a padrão. Envio automático ao fim da reunião e `drive/sync-all` não pedem pasta, então caem na atual ou na padrão.
- **Reupload / troca de pasta:** se a reunião já tem `googleDriveFileId`, o worker lê `parents` e `trashed` do arquivo e faz `PATCH` no mesmo arquivo com `addParents`/`removeParents` quando a pasta mudou — o arquivo é **movido**, não duplicado. Se o arquivo foi apagado ou está na lixeira do Drive, cria de novo.
### Regras para reuniões recorrentes

`googleDrive.rules: MeetingRule[]` (`shared/types.ts`) — pré-configuração por título, editada em Configurações → Google Drive ou criada pelo diálogo de envio ("Criar regra: reuniões com este título…").

| Campo | Significado |
|---|---|
| `pattern` | Texto que o título deve **conter**; sem diferença de maiúsculas/acentos/espaços repetidos. `*` é curinga (`[Acme]*Daily`) |
| `folder` | Pasta de projeto. Vazia ou fora da lista → pasta padrão |
| `upload` | `inherit` (segue "Enviar automaticamente"), `auto` ou `manual` — envio ao Drive no fim da reunião |
| `export` | Idem para o download local automático (`autoExport`) |
| `enabled` | Regra ativa |

- `matchRule(rules, title)`: **primeira** regra ativa que combina (a ordem da lista importa; a UI tem ↑/↓). `ruleMatches` faz a comparação; `ruleSays(mode, global)` aplica o modo.
- `endSession` usa o **título final** da reunião (o Teams costuma trocar o título no meio da chamada) para decidir export/upload.
- `resolveProjectFolder(drive, pedida, atual, título)`: pasta pedida → pasta onde a reunião já está → pasta da regra → padrão. Assim, uma regra nova não move reuniões já enviadas; use "Atualizar no Drive" para movê-las.
- Salvar configurações emite o broadcast `settings-changed`; o Studio recarrega as configurações (necessário porque o diálogo de envio cria regras fora da tela de Configurações).

- Cache de IDs de pasta por instância de `Drive` (evita consultar a mesma pasta várias vezes num `sync-all`).
- `drive/sync-all` envia todas as reuniões finalizadas sem `googleDriveUrl` (retorna no máximo 5 erros).

---

## 11. Exportação

Arquivo: `src/shared/export.ts` (puro, usado pelo worker e testado).

- Formatos: `markdown`, `txt`, `json` (`schema: 'transcoder.meeting/v2'`, com `durationMs` e `speakers`).
- Markdown: cabeçalho → participantes (% de fala) → resumo/decisões/ações (se `includeAiSummaryInExport`) → marcações → transcrição agrupada por orador.
- **Nome do arquivo:** `exportFileNamePattern` com `{title}`, `{date}`, `{time}`, `{platform}`; passa por `safeFileName`.
- **Caminho:** `<exportFolderPrefix>/<data conforme exportDateFormat>/<arquivo>` relativo à pasta Downloads.
- O worker baixa via `data:` URL (service workers não têm `URL.createObjectURL`) com `conflictAction: 'uniquify'`.

---

## 12. Configurações

Arquivo: `src/shared/settings.ts`. Chave: `transcoder_settings` em `chrome.storage.local`.

- `readSettings()` = `normalizeSettings(stored)` = `deepMerge(DEFAULT_SETTINGS, stored)` + migrações v1→v2. **Sempre leia por `readSettings()`**, nunca direto do storage, para garantir defaults e migrações.
- `settings/save` aceita patch parcial profundo; `deepMerge` substitui arrays e primitivos, mescla objetos e ignora `undefined`.
- Valores relevantes: `minMeetingSeconds` (60; 0 mantém tudo), `localRetentionDays` (0 = desligado), `autoSummarize` (true), `autoExport` (false), `theme` (`system|light|dark`).

---

## 13. Interfaces: widget, popup e Studio

Tudo em **Preact + CSS próprio**, compartilhando tokens de `src/ui/base.css`, ícones (`ui/icons.tsx`) e componentes (`ui/common.tsx`: `Avatar`, `PlatformMark`, `Markdown`, `useBroadcast`, `applyTheme`).

### Widget (`content/widget/`)

- Montado em um elemento custom `<transcoder-widget>` com **Shadow DOM fechado** e `all:initial`, z-index máximo. O CSS é importado como string (`widget.css?inline`) e injetado no shadow root — não vaza para a página nem herda dela.
- **Não usa hooks de estado próprios para os dados:** `content/index.ts` mantém um objeto `state: WidgetState` mutável e re-renderiza com `requestAnimationFrame` (`schedule()` → `paint()`). Para mudar o widget: altere `state`, chame `schedule()`.
- Ações (`WidgetActions`): pausar, marcar fala, recolher, mover (posição salva em `widgetPosition`), fechar, ligar legendas, abrir Studio, analisar, chat.
- Depois que a reunião termina, o widget fica 60 s mostrando o resultado e depois desmonta.

### Popup (`popup/`)

Status da aba atual (`capture/current`) e reuniões recentes.

### Studio (`studio/`)

App em aba cheia, também registrado como `options_ui`. Roteamento por hash:

| Hash | Tela |
|---|---|
| `#/` | `Overview` — visão geral, capturas ao vivo |
| `#/m/<id>` | `MeetingView` — transcrição, filtros, resumo, chat, exportação, mesclagem |
| `#/settings[/<seção>]` | `SettingsView` |

- Recarrega a lista em `meetings-changed` e atualiza a reunião ao vivo a cada 4 s enquanto há captura.
- `kit.tsx` traz `toast()`, `ask()` (diálogo promisificado), `Menu`, `Field`, `Toggle`, `Seg`.

---

## 14. Testes

```bash
npm test
```

`node:test` + `node:assert/strict`, executado com `tsx` (imports com extensão `.ts` nos testes). Sem DOM nem APIs `chrome.*` — **teste apenas código puro**.

| Arquivo | Cobre |
|---|---|
| `test/caption-buffer.test.ts` | `mergeText`, `delta`, oradores simultâneos, pausa/retomada, re-montagem do Teams, correções, `flush` |
| `test/titles.test.ts` | Extração de títulos do Teams e do Meet |
| `test/shared.test.ts` | Migração de configurações v1, `deepMerge`, caminho de download, Markdown, `parseAnalysisJson` |

O harness do buffer usa relógio falso (`() => t`) e `step(rows, advance)` / `wait(ms)` — reutilize-o para novos cenários. Ao corrigir um bug de captura, **reproduza a sequência de snapshots do DOM como teste primeiro**.

Não há testes para `db.ts`, `llm.ts`, `drive.ts`, `platforms.ts` nem para a UI; valide-os manualmente (§16).

---

## 15. Build, empacotamento e release

1. Atualize a versão em **`manifest.json`** (é ela que o zip usa) e em `package.json`.
2. `npm test && npm run package:zip` → `release/captions-anace-v<versão>.zip`.
3. Envie o zip à Chrome Web Store / Edge Add-ons.

- O build mira `chrome123`, sem sourcemaps e sem polyfill de modulepreload.
- `dist.crx` / `dist.pem` na raiz são de um empacotamento CRX manual. **O `.pem` é a chave privada da extensão** — não deve ir para o repositório. `dist/`, `release/`, `*.pem` e `*.crx` estão no `.gitignore`.

### Idiomas (i18n)

- Inglês é o padrão; português (Brasil) é o segundo idioma. Configuração: `settings.language` (`'en' | 'pt-BR'`), em *Configurações → Aparência e idioma*.
- Instalações antigas (configurações salvas sem `language`) continuam em português; instalações novas começam em inglês (`normalizeSettings`).
- `src/shared/i18n.ts`: `defineMessages(en, pt)` → `t('chave', { var })`; `tr(en, pt)` para casos isolados; `locale()` para datas/números. O TypeScript exige que o dicionário `pt` tenha todas as chaves do `en`.
- Cada módulo tem o seu dicionário ao lado (`Settings.i18n.ts`, `MeetingView.i18n.ts`, `Widget.i18n.ts`, `popup/main.i18n.ts`...).
- O idioma é global **por contexto JS**: o service worker chama `setLang` em `readSettings()`; Studio e popup usam `applyLanguage()` (ui/common) ao carregar configurações e no broadcast `settings-changed`; o content script lê `chrome.storage.local` e escuta `storage.onChanged`.
- Nunca deixe texto visível em constante de módulo (é avaliado uma vez só): use função.
- Instruções internas para a IA são sempre em inglês; o idioma da resposta vem de `aiLanguage` (padrão `auto` = idioma da reunião). Prompts padrão: `defaultPrompts(lang)`.
- Nome/descrição do manifest: `public/_locales/{en,pt_BR}/messages.json` (`default_locale: "en"`).
- Textos da página de Meet/Teams usados para **detectar** elementos (regex de legendas, botão de sair) não são UI: ficam em vários idiomas e não passam por `t()`.

### Chrome Web Store

- Ficha (título, resumo, descrição, permissões, privacidade, OAuth): `docs/store/listing-en.md` (principal) e `docs/store/listing-pt-BR.md`.
- Ícone da loja: `src/assets/icons/icon-128.png` (também 16/32/48 na mesma pasta). Fonte em SVG: `icon.svg` (32/48/128) e `icon-16.svg` (versão simplificada); edite o SVG e rode `npm run icons` para gerar os PNGs.
- Visual: padrão "tools by anace.dev" — tokens em `src/ui/base.css` (o widget tem cópia própria em `widget.css`, por causa do Shadow DOM). Fontes IBM Plex empacotadas via `@fontsource` (`src/ui/fonts.ts`).
- Prints e banners: `npm run store:shots` (inglês) ou `npm run store:shots -- pt-BR` → `store/images/<idioma>/`. O script sobe um Vite à parte (`vite.store.config.ts`) com as telas reais e um `chrome.*` falso com dados fictícios (`store/shots/`), e fotografa com o Chrome headless. Parâmetros das páginas: `?lang=`, `?theme=`, `?click=Texto` (clica numa aba), `?scroll=#seletor`.
- Para o Drive funcionar sem o usuário criar projeto na GCP, defina `VITE_GOOGLE_CLIENT_ID` no `.env` antes do build da loja (passo a passo no fim de `listing-en.md`); o campo de Client ID passa para "Avançado".

---

## 16. Depuração

| Contexto | Onde ver logs |
|---|---|
| Service worker | `chrome://extensions` → Captions → **Service worker** (inspecionar) |
| Content script | DevTools da aba da reunião → Console (selecione o contexto da extensão no seletor de contexto) |
| Popup | Botão direito no popup → Inspecionar |
| Studio | DevTools da própria aba |

- Logs usam o prefixo **`[Captions]`**.
- **IndexedDB:** DevTools do service worker ou do Studio → Application → IndexedDB → `TransCoderDB`.
- **Capturas ativas:** no console do worker, `await chrome.storage.session.get('captures')`.
- **Configurações:** `await chrome.storage.local.get('transcoder_settings')`.
- **Extensão recarregada:** o content script antigo detecta `!chrome.runtime?.id` e faz `teardown()`. Recarregue a aba para injetar o novo.
- **Testar sem reunião real:** é preciso uma chamada com legendas ativas. Uma reunião de uma pessoa só no Meet (falando) funciona; reuniões < 60 s são descartadas por padrão — reduza `minMeetingSeconds` nas configurações para testes curtos.

---

## 17. Receitas: tarefas comuns

### Adicionar uma mensagem nova

1. Declare em `MessageMap` (`shared/messages.ts`) com `req`/`res`.
2. Implemente em `handlers` (`background/index.ts`) — o tipo `Handlers` obriga a existência do handler.
3. Chame com `send('grupo/acao', payload)`.
4. Se alterar dados exibidos, emita `broadcast({ event: 'meetings-changed', id })`.

### Adicionar uma configuração

1. Campo em `AppSettings` (`shared/types.ts`).
2. Default em `DEFAULT_SETTINGS` (`shared/settings.ts`) — usuários existentes recebem o default via `deepMerge`.
3. Se renomear/substituir um campo antigo, trate em `normalizeSettings` e adicione teste em `test/shared.test.ts`.
4. Controle em `studio/Settings.tsx` (use `Field`, `Toggle`, `Seg`).

### Adicionar um provedor de IA

1. Inclua em `LLMProvider` e em `AppSettings.providers` (`types.ts`).
2. Default em `DEFAULT_SETTINGS.providers` e entrada em `PROVIDERS` (`settings.ts`).
3. Ramo em `call()` (`llm.ts`) e regra em `aiConfigured()` (`background/index.ts`).

### Adicionar uma plataforma de reunião

1. `Platform` em `types.ts` e rótulo em `PLATFORM_LABEL` (`format.ts`).
2. Adaptador em `platforms.ts` + caso em `detectPlatform()`.
3. Domínios em `host_permissions` e `content_scripts.matches` do `manifest.json`.
4. Ícone em `PlatformMark` (`ui/common.tsx`).

### Mudar o formato de exportação

`shared/export.ts` + teste em `test/shared.test.ts`. Se mudar o JSON de forma incompatível, suba a versão de `schema`.

---

## 18. Convenções

- **TypeScript estrito**, ES modules, Preact com JSX (`class`, não `className`).
- **Textos de interface e mensagens de erro em português (pt-BR).** Comentários de código em inglês.
- Erros mostrados ao usuário são `throw new Error('mensagem amigável')` no worker; o roteador repassa `e.message` à UI.
- Caminhos quentes do content script usam `post()` (nunca lança); ações do usuário usam `send()` e tratam erro.
- Toda chamada `chrome.*` que pode falhar sem importância termina em `.catch(() => {})`.
- Lógica nova que não depende de DOM/`chrome.*` deve ficar em módulo puro e ganhar teste.
- Seletores de DOM só em `platforms.ts`.
- Sem novas dependências de runtime sem motivo forte (tamanho do bundle).

---

## 19. Armadilhas e dívidas conhecidas

- **Chaves de API e token do Drive em texto puro** em `chrome.storage.local`. A política de privacidade em `WIKI.md` diz "criptografada" — não é verdade hoje; ajuste o texto ou o código antes de publicar.
- **`dist.pem` (chave privada)**: agora ignorado pelo git, mas se já tiver sido commitado antes, continua no histórico — remova com `git rm --cached` e considere a chave comprometida.
- **`fileName()` usa `.replace` (primeira ocorrência)**: um padrão com o mesmo placeholder duas vezes só substitui o primeiro.
- **Login nativo do Drive** exige bloco `oauth2` no manifest, que não existe — hoje só o fluxo com Client ID (Studio ou `.env`) funciona.
- **Remover uma pasta de projeto** da lista não move os arquivos já enviados; a reunião continua com `googleDriveFolder` antigo e, no próximo envio sem escolha explícita, vai para a pasta padrão (o arquivo é movido).
- **Consulta de pastas no Drive** escapa só `'`; nomes com `\` podem quebrar a query.
- **`session/utterance`** incrementa `utteranceCount` da captura (`storage.session`) também em reemissões/correções — o contador ao vivo pode ficar acima do real (o do banco está correto).
- **`platform: 'zoom'`** ainda aparece em `MeetingMeta`/`PLATFORM_LABEL` só para exibir reuniões antigas da v1; não há adaptador.
- **`WIKI.md` desatualizada** (ver aviso no topo).
