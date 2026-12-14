# 🌐 Wiki Completa da Solução: Captions by anace.dev
### *Guia Oficial de Produto, Arquitetura e Publicação nas Lojas de Extensões (Chrome, Edge, Firefox, Opera e Brave)*

---

## 📑 Índice Geral

1. [Visão Geral & Proposta de Valor](#1-visão-geral--proposta-de-valor)
2. [Arquitetura Técnica do Sistema](#2-arquitetura-técnica-do-sistema)
3. [Funcionalidades e Diferenciais Competitivos](#3-funcionalidades-e-diferenciais-competitivos)
4. [Fichas de Cadastro para as Web Stores (PT-BR / EN-US)](#4-fichas-de-cadastro-para-as-web-stores)
5. [Especificações de Ativos Visuais & Mídia](#5-especificações-de-ativos-visuais--mídia)
6. [Declaração de Privacidade e Justificativa de Permissões](#6-declaração-de-privacidade-e-justificativa-de-permissões)
7. [Política de Privacidade Oficial (Pronta para Publicação)](#7-política-de-privacidade-oficial)
8. [Compatibilidade Cross-Browser (Chromium vs Firefox)](#8-compatibilidade-cross-browser)
9. [Passo a Passo de Publicação por Loja](#9-passo-a-passo-de-publicação-por-loja)
10. [Manual do Usuário & FAQ / Troubleshooting](#10-manual-do-usuário--faq--troubleshooting)

---

## 1. Visão Geral & Proposta de Valor

O **Captions by anace.dev** (anteriormente catalogado como *Botless Meeting Transcriber*) é uma extensão web moderna para navegadores Chromium (Google Chrome, Microsoft Edge, Brave, Opera) e Firefox, desenhada para capturar, higienizar, organizar e sumarizar reuniões virtuais em tempo real no **Google Meet**, **Microsoft Teams** e **Zoom Web**.

### Princípios Norteadores
* **100% Zero-Bot**: Nenhuma conta externa, bot ou participante virtual necessita ingressar na sala. Não requer permissão de gravação do host nem permissões de administrador de TI da organização.
* **Privacidade Local-First**: O áudio não é gravado nem transmitido para servidores da extensão. A transcrição apoia-se exclusivamente no pipeline nativo de Closed Captions (CC) renderizado pelo próprio navegador.
* **Modelo BYOK (Bring Your Own Key)**: O usuário tem soberania total sobre sua inteligência artificial. Suporta chaves próprias de OpenAI, Anthropic Claude, Google Gemini ou execução 100% local e offline com Ollama.
* **Zero Perda de Dados**: Persistência imediata fala-a-fala em IndexedDB com redundância de sessão em memória, tolerante a recarregamento acidental de abas.

---

## 2. Arquitetura Técnica do Sistema

```mermaid
flowchart TD
    subgraph Browser["Navegador Web (Chrome / Edge / Firefox)"]
        subgraph WebMeeting["Página da Reunião (Meet / Teams / Zoom)"]
            CC["Closed Captions (CC) no DOM"] --> Obs["Platform Observer (MutationObserver)"]
            PiP["Teams PiP / Compact Monitor"] --> DW["DomWatcher (Validador 1s)"]
            Obs --> CS["CaptionSanitizer (Sliding Window & Debounce)"]
        end

        subgraph ShadowDOM["Closed Shadow DOM (:host)"]
            FW["FloatingWidget (React 18 + Tailwind)"]
            TV["TranscriptView (Falantes & Tags)"]
            AI_UI["Aba Assistente de IA & Chat"]
            FW --> TV
            FW --> AI_UI
        end

        CS -->|"Utterance Finalizada"| FW
        CS -->|"Persistência Direta"| IDB[("IndexedDB (idb)")]

        subgraph Background["Service Worker / Event Page"]
            BG["Background Router (index.ts)"]
            LLM["LLM Client (Universal Engine)"]
            EXP["Export Services (MD, TXT, JSON)"]
            DL["chrome.downloads API"]
        end

        FW <-->|"chrome.runtime.sendMessage"| BG
        BG --> IDB
        BG --> LLM
        BG --> EXP
        EXP --> DL
    end

    subgraph ExternalAI["Provedores de IA (BYOK)"]
        LLM -.->|"HTTPS REST"| OAI["OpenAI (GPT-4o)"]
        LLM -.->|"HTTPS REST"| ANT["Anthropic (Claude 3.5)"]
        LLM -.->|"HTTPS REST"| GEM["Google (Gemini 1.5)"]
        LLM -.->|"HTTP Localhost"| OLL["Ollama (Llama 3 / Mistral)"]
    end
```

### Componentes Chave

| Módulo | Caminho do Arquivo | Função Principal |
| :--- | :--- | :--- |
| **DomWatcher** | `src/content/utils/dom-watcher.ts` | Detecta plataformas, monitora status da chamada, gerencia Document Picture-in-Picture e compact mode no Teams. |
| **CaptionSanitizer** | `src/content/utils/caption-sanitizer.ts` | Desduplica expansões progressivas de texto, mescla palavras por sobreposição e finaliza falas instantaneamente ao alternar orador. |
| **ShadowMount** | `src/content/ui/ShadowMount.tsx` | Monta a interface React isolada em um Shadow Root fechado, evitando conflito de CSS com as plataformas. |
| **FloatingWidget** | `src/content/ui/FloatingWidget.tsx` | Widget flutuante com barra de status visual (Cinza, Amarelo, Verde, Azul, Vermelho), tabs de transcrição, estatísticas de participantes e IA. |
| **LLM Client** | `src/services/llm/client.ts` | Integração universal agnóstica para OpenAI, Claude, Gemini e Ollama com diretivas multilíngues. |
| **Path Formatter** | `src/services/exporter/path-formatter.ts` | Organização inteligente de arquivos exportados por data (`YYYY-MM-DD/Nome_Reuniao.md`). |
| **IndexedDB Store** | `src/background/storage.ts` | Banco de dados cliente estruturado em `meetings` e `utterances` com suporte a indexação cronológica. |
| **Google Drive Client** | `src/services/drive/client.ts` | Autenticação OAuth2 segura via `chrome.identity`, criação de pastas e upload de transcrições com escopo restrito `drive.file`. |
| **StudioApp** | `src/options/StudioApp.tsx` | Aplicação web completa em aba de tela cheia com lista lateral de reuniões, KPIs executivos, taxa de fala (Speaking Share), transcrição com busca/filtros, chat com IA e configurações integradas da solução. |

---

## 3. Funcionalidades e Diferenciais Competitivos

### 1. Higienização Inteligente de Legendas
O Teams e o Meet disparam mutações contínuas no DOM à medida que as palavras são sintetizadas. O `CaptionSanitizer` aplica uma janela deslizante de sobreposição de termos e um debounce de 1500ms de silêncio, garantindo textos limpos, sem repetições nem pontuações duplicadas.

### 2. Tratamento do Modo Compacto (Picture-in-Picture)
Ao navegar para outros menus no Microsoft Teams (Chat, Canais, Tarefas), a reunião entra em modo compacto (`window.documentPictureInPicture`). O Captions detecta essa transição em tempo real, mantém a sessão ativa e notifica em **Amarelo** que o Teams oculta legendas nessa visualização, retomando a transcrição em **Verde** automaticamente quando a janela é restaurada.

### 3. Descarte de Reuniões de Teste (< 60 Segundos)
Entradas rápidas para testar fone ou câmera durando menos de 1 minuto são automaticamente identificadas como chamadas de teste. A extensão descarta os registros, evitando consumo desnecessário de tokens de IA e poluição da pasta de downloads.

### 4. Cobertura Multilíngue para IA
Resumos executivos, planos de ação, decisões e respostas no chat com o histórico da reunião são formulados estritamente no idioma escolhido pelo usuário (`pt-BR`, `en-US`, `es-ES`, etc.).

### 5. Sincronização Direta com Google Drive (Nuvem)
Upload automático e manual das transcrições, resumos da IA e atas diretamente para a nuvem do usuário no Google Drive.
* **Escopo Restrito de Segurança (`drive.file`)**: O aplicativo acessa exclusivamente os arquivos e pastas criados por ele (`Captions by anace.dev`), sem ler dados pessoais existentes no Drive.
* **Organização Inteligente**: Cria subpastas cronológicas no Google Drive (ex: `Meu Drive/Captions by anace.dev/2026-11-04/Nome_Reuniao.md`).
* **Sincronização em Lote de Histórico**: Botão para subir em massa todo o histórico de reuniões anteriores gravadas localmente quando conectado pela primeira vez.
* **Abertura em 1 Clique**: Gera links diretos para visualizar o documento no navegador imediatamente após o término da chamada.

### 6. Identificação da Conta / E-mail do Transcritor (Multi-Contas & Multi-Navegador)
Para usuários que utilizam múltiplos perfis de navegadores (Chrome, Edge) ou alternam entre contas pessoais e corporativas do Teams/Google Meet:
* **Detecção Automática no DOM**: O Captions extrai de forma passiva o e-mail da conta logada a partir dos elementos de avatar/me-control do Microsoft Teams e Google Meet.
* **Cabeçalho Transparente**: O e-mail associado é gravado diretamente no topo do arquivo Markdown (`**Account / Transcriber:** usuario@empresa.com`), facilitando a catalogação e auditoria das notas.
* **Controle Total**: O usuário pode configurar ou alterar manualmente seu e-mail padrão na página de opções e no modal de configurações rápidas do widget flutuante.

### 7. Flags Independentes de Ações Automáticas ao Finalizar Reunião
O usuário possui controle granular sobre o que acontece assim que uma chamada é encerrada:
* **Flag de Download Automático**: Salva as notas formatadas (.md, .txt ou .json) na máquina sem intervenção manual.
* **Flag de Upload para a Nuvem (Google Drive)**: Envia a ata e os resumos de IA diretamente para a pasta corporativa ou pessoal na nuvem.
* Ambas as flags podem ser ativadas em conjunto ou de forma independente tanto na página de configurações quanto no menu rápido do widget.

### 8. Modelo de Retenção de Dados Locais por X Dias (Limpeza Automática do IndexedDB)
Para manter o navegador ágil e preservar o armazenamento do usuário:
* **Períodos Customizáveis**: Configure retenção de 7, 14, 30 (padrão), 60, 90, 180, 365 dias ou desativado.
* **Proteção contra Perda**: Opção de salvaguarda que purga registros antigos apenas se já tiverem sido baixados ou enviados para a nuvem.
* **Execução Silenciosa & Manual**: Executa na inicialização do navegador, ao término de reuniões ou através do botão "Executar Limpeza Agora".
* **Garantia de Segurança**: A limpeza atua estritamente no banco de dados temporário do navegador. Todos os arquivos baixados no computador e documentos salvos no Google Drive permanecem intactos.

### 9. Posicionamento Vertical Flexível por Arraste (Drag & Drop)
Ajuste fino de layout durante reuniões ao vivo sem sobrepor botões ou painéis das plataformas de videoconferência:
* **Arraste Vertical Intuitivo**: Clique e arraste o menu flutuante para cima ou para baixo através da alça superior dedicada ("Mover"), do seletor lateral de abas, da barra de status ou da pílula recolhida.
* **Delimitação Automática no Viewport**: Algoritmo inteligente que impede o menu de ultrapassar as bordas superior e inferior da janela, mantendo todos os controles 100% visíveis.
* **Persistência de Posição**: A coordenada vertical preferida pelo usuário é gravada automaticamente, sendo restaurada em novas reuniões e ao alternar de aba.

### 10. Captions Studio em Aba Dedicada do Navegador (Hub de Transcrições, KPIs & Interações com IA)
Visualização executiva e imersiva de todas as reuniões passadas e em andamento em tela cheia no navegador (`chrome-extension://.../src/options/index.html`):
* **Painel Lateral com Lista de Transcrições (Fixo e Minimizável)**: Ancorado e fixo com rolagem independente (não se desloca ao rolar o texto da ata), com opção de minimizar/recolher via botão dedicado ou barra superior, maximizando 100% da largura útil para leitura da transcrição e chat com a IA (com preferência gravada automaticamente). Oferece busca por palavras-chave em tempo real, filtros rápidos por plataforma (Teams, Meet, Zoom, Todas), atualização ao vivo e status de sincronização (Google Drive / Download local).
* **Painel Executivo de KPIs da Reunião**:
  - Duração total da conferência e status da gravação.
  - Total de participantes únicos identificados.
  - Volume de transcrição (total de falas/linhas e contagem de palavras).
  - Contagem de itens de ação (*Action Items*) e decisões mapeadas pela IA.
  - Status e provedor do resumo executivo gerado.
* **Gráfico de Participação (Speaking Share)**: Distribuição percentual do tempo de fala entre cada participante com barras coloridas e badges com contagem de intervenções e palavras por orador.
* **Transcrição Completa & Acessível**: Linha do tempo estruturada com avatares de oradores, busca interna por texto, filtro individual por participante, cópia individual de trechos e categorização de tags (*Ação*, *Decisão*, *Pergunta*).
* **Interações com IA & Chat Interativo**:
  - Resumo executivo, plano de ação e deliberações com re-geração modular com 1 clique.
  - Chat interativo em linguagem natural com a reunião: pergunte qualquer detalhe da conferência ("Quem ficou responsável pelo cronograma?", "Quais foram os acordos financeiros?").
  - Prompts prontos com 1 clique (*O que combinamos?*, *Principais objeções*, *Resumo executivo de 3 pontos*).
* **Mesclagem e Junção de Transcrições (Merge / Append)**: Permite unir reuniões fragmentadas acidentalmente (por exemplo, quando uma chamada é minimizada e salva antecipadamente gerando uma nova sessão). Com 1 clique, anexa a gravação ao vivo atual ou qualquer outra chamada do histórico ao final da transcrição selecionada, garantindo sequência cronológica perfeita, recalibrando métricas/KPIs e excluindo opcionalmente a sessão de origem duplicada.
* **Configurações Robustas Integradas**: Transição instantânea sem sair da tela entre a central de reuniões e os 4 painéis de configuração da solução (Provedores BYOK com validação ao vivo, Modelos de Prompt, Automação & Retenção e Integração Google Drive).

---

## 4. Fichas de Cadastro para as Web Stores

### 🇧🇷 Versão Português (Brasil)

* **Nome do Aplicativo**: `Captions by anace.dev: Transcrição e Resumo de Reuniões`
* **Nome Curto (Short Name)**: `Captions by anace.dev`
* **Resumo / Descrição Curta (até 132 caracteres)**:
  > Transcrição em tempo real e resumos com IA para Google Meet, Teams e Zoom. Sem bots, 100% privado e com suas próprias chaves de IA.

* **Descrição Detalhada**:
```markdown
O Captions by anace.dev é a ferramenta definitiva para quem participa de reuniões no Google Meet, Microsoft Teams e Zoom Web e precisa de notas impecáveis sem comprometer a privacidade.

Diferente de outros assistentes de reunião, o Captions by anace.dev é 100% ZERO-BOT: nenhum perfil falso ou robô precisa entrar na sua chamada. Toda a captura ocorre diretamente no seu navegador através das legendas nativas, garantindo total conformidade com as regras de segurança corporativa.

PRINCIPAIS RECURSOS:
✓ Transcrição em Tempo Real com Separação de Participantes
✓ Captions Studio em Tela Cheia: Painel web completo com KPIs executivos, taxa de fala (Speaking Share) e histórico lateral
✓ Resumo Inteligente com IA: Resumo Executivo, Itens de Ação e Decisões Tomadas
✓ Chat Interativo com a Reunião: Pergunte qualquer detalhe da conferência com prompts inteligentes
✓ Sincronização Direta com Google Drive: Backup em nuvem automático ou sob demanda em pastas organizadas
✓ 100% Seguro & Privado: Seus dados ficam no seu computador (IndexedDB) com retenção e limpeza configurável
✓ Traga sua Própria Chave (BYOK): Conecte OpenAI (GPT-4o), Claude 3.5, Gemini 1.5 ou use Ollama localmente sem custos
✓ Exportação em Markdown Organizado: Salve automaticamente em pastas categorizadas por data com identificação do usuário
✓ Identificação de Modo Compacto (PiP): Não perde a sessão se você minimizar a chamada no Teams
✓ Filtro Inteligente: Descarta chamadas de teste com menos de 1 minuto
✓ Menu Flutuante com Arraste Vertical: Mova para cima e para baixo livremente na tela da conferência

COMPATIBILIDADE:
- Google Meet (meet.google.com)
- Microsoft Teams Web e PWA (teams.microsoft.com e teams.live.com)
- Zoom Web Client (zoom.us/wc)

Instale agora e nunca mais perca um detalhe de suas reuniões!
```

---

### 🇺🇸 Versão Inglês (Global / US)

* **App Name**: `Captions by anace.dev: Botless Meeting Transcriber & AI Notes`
* **Short Name**: `Captions by anace.dev`
* **Short Description (max 132 characters)**:
  > Real-time meeting transcriber & AI summaries for Google Meet, Teams, and Zoom. 100% botless, private, and BYOK AI keys.

* **Detailed Description**:
```markdown
Captions by anace.dev is the private, botless meeting companion for Google Meet, Microsoft Teams Web, and Zoom Web. 

Get automated meeting minutes, speaker analytics, and AI summaries without inviting intrusive bots to your confidential calls. Captions by anace.dev observes native closed captions directly inside your browser.

KEY FEATURES:
✓ Zero-Bot Architecture: No bot joining your call, no recording indicators, and no IT approval bottlenecks.
✓ Captions Studio Browser Hub: Dedicated wide-screen tab with meeting KPIs, Speaking Share charts, and sidebar history.
✓ Real-Time Speaker Attribution: Accurate separation of participants as they speak.
✓ Instant AI Summaries: Executive takeaways, Action Items, and Key Decisions.
✓ Interactive AI Meeting Chat: Ask questions and query transcript context live during or after the call.
✓ Direct Google Drive Sync: Automatic or manual cloud backups into clean dated folder hierarchies.
✓ Bring Your Own Key (BYOK): Connect OpenAI (GPT-4o), Anthropic Claude 3.5, Google Gemini, or run 100% offline with local Ollama.
✓ Local-First & Private: All transcripts are stored securely in your browser's IndexedDB with customizable data retention.
✓ Automatic Markdown Export: Auto-saves neatly organized notes into dated folder structures with transcriber email attribution.
✓ Teams PiP & Compact Mode Aware: Smoothly alerts and resumes when switching tabs.
✓ Auto-Discards Short Test Calls: Never clutters storage or burns tokens on quick mic checks (<60s).
✓ Draggable Floating Widget: Drag vertically up and down to position comfortably over any meeting UI.

COMPATIBILITY:
- Google Meet (meet.google.com)
- Microsoft Teams Web & PWA (teams.microsoft.com)
- Zoom Web Client (zoom.us/wc)
```

---

## 5. Especificações de Ativos Visuais & Mídia

Ao submeter a extensão para a **Chrome Web Store**, **Edge Add-ons** e **Firefox AMO**, prepare os seguintes arquivos gráficos:

| Ativo | Dimensões | Formato | Finalidade |
| :--- | :--- | :--- | :--- |
| **Ícone da Extensão 16** | 16 x 16 px | PNG (Transparente) | Favicon e barra de ferramentas |
| **Ícone da Extensão 32** | 32 x 32 px | PNG (Transparente) | Telas de alta densidade (Retina/DPI) |
| **Ícone da Extensão 48** | 48 x 48 px | PNG (Transparente) | Gerenciador de extensões (`chrome://extensions`) |
| **Ícone da Extensão 128** | 128 x 128 px | PNG (Transparente) | Ícone principal nas páginas da loja |
| **Screenshots (4 a 5)** | 1280 x 800 px ou 640 x 400 px | PNG / JPEG (sRGB) | Apresentação na loja (Transcriber, Chat IA, Configurações) |
| **Small Promo Tile** | 440 x 280 px | PNG / JPEG | Banner de destaque nas listagens |
| **Marquee Promo Tile** | 1400 x 560 px | PNG / JPEG | Banner promocional de capa principal (Edge / Chrome) |

> [!TIP]
> Garanta que os screenshots contenham legendas explicativas em destaque (ex.: *"Zero-Bot: Transcrição sem robôs na chamada"*, *"Resumo Executivo com IA configurável"*).

---

## 6. Declaração de Privacidade e Justificativa de Permissões

Tanto o Google quanto a Microsoft e a Mozilla exigem a justificativa detalhada de cada permissão listada no `manifest.json`. Utilize as justificativas oficiais abaixo:

| Permissão | Por que é estritamente necessária? (Justificativa para a Loja) |
| :--- | :--- |
| `storage` | Necessária para armazenar de forma segura as configurações do usuário, provedor de IA selecionado, idioma preferido e preferências de exportação. |
| `unlimitedStorage` | Necessária para persistir transcrições completas e metadados de reuniões de longa duração no banco de dados local IndexedDB sem ultrapassar a cota padrão do navegador. |
| `activeTab` | Permite que a extensão identifique se a aba em primeiro plano é uma sessão de videoconferência suportada e atualize o badge indicador de status. |
| `scripting` | Utilizada para injetar a interface do painel lateral flutuante e os observadores de legendas nos quadros da chamada. |
| `downloads` | Necessária para permitir o download automático e manual dos arquivos gerados em Markdown (`.md`), Texto (`.txt`) ou JSON (`.json`) diretamente para o disco local do usuário. |
| `identity` | Utilizada para autenticação segura via OAuth 2.0 (`chrome.identity`) na conta Google do próprio usuário, permitindo o envio de atas de reunião para o Google Drive. |
| `host_permissions` | Limitada estritamente às URLs de videoconferência (`meet.google.com`, `teams.microsoft.com`, `teams.cloud.microsoft`, `teams.live.com`, `zoom.us`) para leitura das legendas no DOM, e `https://www.googleapis.com/*` / `https://accounts.google.com/*` para comunicação direta com a Google Drive REST API. |

---

## 7. Política de Privacidade Oficial

*(Copie o texto abaixo e hospede em uma página pública como GitHub Pages, Notion ou seu domínio corporativo para preencher o campo "Privacy Policy URL" das lojas)*.

```markdown
# Política de Privacidade — Captions by anace.dev

Última atualização: 23 de Outubro de 2026

A privacidade de suas conversas e reuniões é o alicerce fundamental do Captions by anace.dev. Esta Política de Privacidade descreve como a extensão lida com as informações dos usuários.

1. NENHUM DADO DE ÁUDIO OU VÍDEO É GRAVADO OU TRANSMITIDO
O Captions by anace.dev não intercepta o microfone, não captura áudio da placa de som e não grava imagens ou streams de vídeo. A captura é realizada exclusivamente a partir do texto das legendas nativas (Closed Captions) exibidas na interface da página.

2. ARMAZENAMENTO LOCAL (LOCAL-FIRST)
Todas as falas, notas, oradores e transcrições geradas durante suas chamadas são armazenadas localmente no navegador do próprio usuário através da tecnologia IndexedDB. Nenhum dado de transcrição é enviado para servidores de nossa propriedade.

3. USO DE CHAVES DE INTELIGÊNCIA ARTIFICIAL (BYOK)
Se o usuário optar por habilitar os recursos de inteligência artificial (resumos automáticos e chat interativo), as chamadas de API são feitas diretamente do navegador do usuário para o provedor selecionado (OpenAI, Anthropic, Google Gemini ou Ollama local). As chaves de API do usuário são armazenadas de maneira criptografada na memória do navegador e jamais são compartilhadas com terceiros.

4. COMPARTILHAMENTO DE DADOS COM TERCEIROS
Nós não vendemos, não alugamos e não compartilhamos nenhum dado pessoal, histórico de reuniões ou informações de telemetria com anunciantes ou agregadores de dados.

5. CONFORMIDADE COM LGPD E GDPR
Em conformidade com a Lei Geral de Proteção de Dados (LGPD) e o Regulamento Geral sobre a Proteção de Dados (GDPR), o usuário possui controle e posse total sobre seus dados, podendo visualizá-los, exportá-los ou excluí-los a qualquer momento pelo menu de histórico da extensão.

6. CONTATO
Dúvidas ou solicitações sobre privacidade podem ser encaminhadas para o suporte do desenvolvedor através da página oficial do projeto.
```

---

## 8. Compatibilidade Cross-Browser

O Captions by anace.dev utiliza a especificação **Manifest V3**. Para assegurar compatibilidade em todos os navegadores, observe os seguintes pontos de compilação:

### Chromium (Chrome, Edge, Brave, Opera)
* Utiliza `"background": { "service_worker": "src/background/index.ts", "type": "module" }`.
* Suporte nativo completo a `window.documentPictureInPicture` (usado pelo Teams no Chrome e Edge).
* Carregamento direto da pasta `dist/`.

### Mozilla Firefox (AMO)
* O Firefox suporta Manifest V3, mas requer o campo `browser_specific_settings` no `manifest.json`:
  ```json
  "browser_specific_settings": {
    "gecko": {
      "id": "captions@anace.dev",
      "strict_min_version": "109.0"
    }
  }
  ```
* Em versões legadas do Firefox que exigem scripts de background tradicionais em vez de Service Workers, o campo `background.scripts = ["dist/service-worker.js"]` pode ser adaptado no bundle de distribuição.
* Conexão com Ollama Local: No Firefox, requisições de extensões para `http://localhost:11434` necessitam de permissão declarada para conexões de rede local.

---

## 9. Passo a Passo de Publicação por Loja

### 🟡 Google Chrome Web Store
1. Acesse o [Chrome Web Store Developer Dashboard](https://chrome.google.com/webstore/devcenter).
2. Se for a primeira publicação, pague a taxa única de registro de desenvolvedor do Google (\$5 USD).
3. Gere o arquivo ZIP do projeto executando `npm run build` e compactando o conteúdo da pasta `dist/`.
4. Clique em **Add new item** (*Adicionar novo item*) e envie o arquivo `.zip`.
5. Preencha as informações da aba **Store Listing**:
   * Título, descrição curta e detalhada.
   * Carregue os ícones (128x128) e no mínimo 1 screenshot (1280x800).
   * Categoria: **Productivity** (*Produtividade*).
6. Acesse a aba **Privacy**:
   * Justifique cada permissão conforme a tabela da Seção 6 deste guia.
   * Marque que a extensão **não comercializa dados** e **não coleta informações para fins não relacionados**.
   * Insira a URL da Política de Privacidade.
7. Clique em **Submit for review** (*Enviar para revisão*). A aprovação geralmente ocorre em 24 a 72 horas.

---

### 🔵 Microsoft Edge Add-ons
1. Acesse o [Microsoft Partner Center](https://partner.microsoft.com/dashboard/microsoftedge).
2. O cadastro de desenvolvedor no ecossistema Edge é **gratuito**.
3. Clique em **Create new extension** (*Criar nova extensão*).
4. Envie o mesmo arquivo `.zip` gerado da pasta `dist/`.
5. O Partner Center permite importar automaticamente os metadados cadastrados na Chrome Web Store ou preencher manualmente as descrições em Português e Inglês.
6. Adicione o screenshot de 1280x800 e a URL da Política de Privacidade.
7. Submeta para revisão. O tempo médio de homologação no Edge é de 24 a 48 horas.

---

### 🟠 Mozilla Firefox Add-ons (AMO)
1. Acesse o [Mozilla Add-on Developer Hub](https://addons.mozilla.org/developers/).
2. Faça login com sua conta Firefox Accounts.
3. Clique em **Submit a New Add-on** (*Enviar novo complemento*).
4. Escolha o canal de distribuição: **On this site** (*Listado publicamente na AMO*).
5. Envie o pacote `.zip` com o `manifest.json` contendo o bloco `browser_specific_settings.gecko`.
6. Forneça notas para os revisores explicando que a extensão requer estar em uma chamada ativa com legendas ligadas para testar a captura.
7. Conclua o envio e acompanhe o processo de validação automática e revisão manual.

---

## 10. Manual do Usuário & FAQ / Troubleshooting

### Como Iniciar uma Transcrição?
1. Abra qualquer reunião no **Google Meet**, **Microsoft Teams** ou **Zoom Web**.
2. Certifique-se de que a legenda ao vivo da própria plataforma está ativada:
   * **Google Meet**: Clique no botão `[CC]` no rodapé da chamada.
   * **Microsoft Teams**: Clique no menu de três pontos `[...]` -> *Idioma e fala* -> *Ativar legendas ao vivo*.
   * **Zoom Web**: Clique em `Legendas ocultas` na barra inferior.
3. O painel flutuante do Captions by anace.dev mudará para o status **Verde (Transcrevendo falas em tempo real)** e registrará as falas identificando os participantes automaticamente.

### O que Fazer se o Status Ficar Amarelo no Teams?
* O status **Amarelo** indica que uma reunião foi detectada, mas as legendas ainda não estão disponíveis.
* Se a reunião estiver em **modo compacto/minimizada**, basta clicar na janela para restaurá-la para a tela principal. O Captions retomará a transcrição em Verde imediatamente.

### Como Funciona a Proteção contra Chamadas Curtas?
* Chamadas com duração inferior a 60 segundos são consideradas testes de equipamento (verificação de microfone/áudio). A extensão descarta essas sessões automaticamente sem acionar APIs de IA nem gerar arquivos de download vazios.

### Como Utilizar Minha Própria Chave de IA (BYOK)?
1. No painel lateral, clique no ícone de engrenagem **(⚙️)** no rodapé ou abra a página de Opções da extensão.
2. Escolha o provedor de sua preferência (OpenAI, Anthropic, Google Gemini ou Ollama).
3. Insira sua chave de API e clique em **Testar Conexão**.
4. Defina o **Idioma da IA** (ex.: Português do Brasil). A partir deste momento, ao término de cada chamada, a extensão organizará o resumo executivo de forma totalmente autônoma.

### Como Conectar e Sincronizar com o Google Drive?
1. Clique no ícone de engrenagem **(⚙️)** do widget ou clique com o botão direito na extensão e selecione **Opções**.
2. Acesse a aba **Google Drive (Nuvem)**.
3. Insira seu **Google Cloud OAuth Client ID** (ou use as instruções rápidas na tela com link direto para o Google Cloud Console).
4. Clique em **Conectar com Google Drive** e autorize com a sua conta Google.
5. Ative a opção **"Subir automaticamente ao término da reunião"**.
6. Durante a reunião, você também pode clicar no ícone de nuvem **(☁️)** na barra inferior do painel para fazer o upload instantâneo de qualquer transcrição com link direto para abrir no Google Drive!

### Como Subir Todo o Histórico Anterior para o Google Drive?
1. Assim que você conecta sua conta pela primeira vez nas **Opções**, um banner de destaque perguntará se você deseja subir todo o histórico com 1 clique: clique em **"Sim, Subir Todo o Histórico"**.
2. A qualquer momento na aba **Google Drive (Nuvem)**, você pode clicar no botão **"Subir Todo o Histórico"** para sincronizar em lote todas as reuniões passadas (com opção de filtrar apenas aquelas ainda não enviadas).
3. No **Popup da extensão**, na lista de reuniões salvas, você também encontra o botão de sincronização em lote **"Subir tudo no Drive"** para sincronizar com 1 clique!
