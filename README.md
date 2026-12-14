# Captions by anace.dev

> Antes chamado TransCoder.ai e Transcode. Site: [anace.dev](https://anace.dev).

Extensão para Chrome, Edge e Brave que transcreve reuniões do **Google Meet** e do **Microsoft Teams (web)** a partir das legendas da própria plataforma. Nenhum bot entra na chamada, nenhum áudio é gravado e nada sai do navegador, exceto quando você pede um resumo à sua IA ou um backup no seu Google Drive.

## O que mudou em relação à v1

| | v1 | v2 |
|---|---|---|
| Onde as reuniões ficavam | IndexedDB gravado pelo content script, ou seja, na origem do site (meet.google.com, teams…). O histórico ficava dividido e o Studio não via tudo | Só o service worker grava, sempre no banco da extensão. Os dados antigos são recuperados automaticamente na primeira visita a cada site |
| Observação do DOM | `MutationObserver` no `<body>` inteiro, testando 20 a 40 seletores a cada mutação, mais polling de 1 s | Observa só o contêiner de legendas, com leitura agrupada em 150 ms, e verifica a chamada a cada 2 s |
| Falas simultâneas | Uma única fala "atual": quando duas pessoas falavam juntas, uma sobrescrevia a outra | Um fluxo por linha de legenda. Correções da plataforma atualizam a fala já salva, e linhas re-renderizadas pelo Teams não duplicam |
| Estado da sessão | Em memória no service worker, perdido quando o Chrome suspendia o worker | Em `chrome.storage.session`. Recarregar a página retoma a mesma reunião, e fechar a aba finaliza e resume |
| Resumo por IA | 3 chamadas sequenciais (resumo, ações, decisões) | 1 chamada que devolve JSON com as três partes |
| Interface | React + Tailwind + lucide, com mais de 500 KB de JS e componentes de 40 a 97 KB | Preact + CSS próprio, cerca de 125 KB no total. Widget, popup e Studio compartilham o mesmo design |
| Plataformas | Meet, Teams, Zoom | Meet e Teams |

## Uso

1. Entre numa chamada no Meet ou no Teams pelo navegador.
2. Ative as legendas: **Shift + C** no Meet, ou **Mais → Idioma e fala → Legendas ao vivo** no Teams. O painel tem um botão **Ativar** que tenta fazer isso por você.
3. O painel aparece no canto da tela. Você pode arrastar, minimizar para uma pílula, pausar e marcar falas como **Ação**, **Decisão** ou **Pergunta**.
4. Ao sair da chamada, a reunião é salva. Se houver IA configurada, o resumo é gerado, e a exportação e o Drive rodam conforme suas configurações.
5. No **Studio** (ícone → Abrir Studio) você encontra a busca, os filtros por pessoa e por marcação, o resumo, o chat com a reunião, a exportação, a mesclagem de reuniões divididas e as configurações.

## Desenvolvimento

```bash
npm install
npm run build      # gera dist/
npm test           # testes do buffer de legendas, exportação e configurações
npm run package:zip
```

Para carregar a extensão, abra `chrome://extensions`, ative o **Modo do desenvolvedor**, clique em **Carregar sem compactação** e selecione `dist/`.

Arquitetura, fluxo de mensagens, persistência, depuração e receitas para tarefas comuns estão no [Guia de Desenvolvimento](docs/DESENVOLVIMENTO.md).

## Estrutura

```
src/
  background/   service worker: roteador de mensagens, IndexedDB, IA, Drive
  content/      detecção da chamada, adaptadores Meet/Teams, buffer de legendas, widget (Shadow DOM)
  popup/        status da aba atual e reuniões recentes
  studio/       app em tela cheia: visão geral, reunião, configurações
  shared/       tipos, mensagens tipadas, formatação, exportação, configurações
  ui/           tokens de design, ícones e componentes compartilhados
test/           node:test
```

## Notas

- **IA (BYOK):** OpenAI, Anthropic, Gemini, Ollama ou qualquer servidor compatível com OpenAI. A chave fica em `chrome.storage.local`. Ao clicar em **Testar conexão**, o Chrome pede permissão para o domínio do provedor.
- **Google Drive:** usa o escopo `drive.file`, então a extensão só enxerga os arquivos que ela mesma cria. Fora da Chrome Web Store, informe um OAuth Client ID com o redirecionamento exibido nas configurações.
- **Seletores:** Meet e Teams mudam o DOM com frequência. Os seletores ficam concentrados em `src/content/platforms.ts`.
