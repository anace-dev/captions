---
title: captions_ by anace.dev
description: Notas de reunião com IA para Google Meet e Teams. Resumo, decisões e ações com OpenAI, Claude, Gemini ou Ollama. Sem bot na chamada.
lang: pt-BR
---

<img src="images/icon-128.png" alt="" width="64" height="64">

# captions_
**by anace.dev**

**Notas de reunião com IA para Google Meet e Microsoft Teams, pela IA que você escolher.** Quando a chamada termina, você tem o resumo, as decisões e as ações, escritos pela OpenAI, Claude, Gemini ou por um modelo privado no seu computador com o Ollama. Funciona pelas legendas da tela, **sem bot na chamada** e **sem gravar áudio**.

[**Ver no GitHub**](https://github.com/anace-dev/captions) · [Baixar uma versão](https://github.com/anace-dev/captions/releases) · [Reportar um problema](https://github.com/anace-dev/captions/issues) · [English](index.md)

![Transcrição ao vivo num painel lateral durante uma chamada do Google Meet](images/pt-BR/1-live-widget.png)

---

## O que é

O Captions é uma extensão para Chrome e Edge. Ele lê as legendas que o Google Meet e o Microsoft Teams já mostram para você e as transforma numa transcrição limpa e pesquisável. Registra quem disse o quê e quando.

Nenhum bot entra na reunião, nenhum áudio é captado e não existe servidor do Captions. Tudo fica salvo no seu navegador. As transcrições só saem do seu computador quando você pede: para o seu provedor de IA (com a sua chave) ou para o seu Google Drive.

## Para quem é

- **Quem passa o dia em reuniões** e precisa de um registro do que foi decidido sem tomar notas.
- **Consultorias e agências** com muitos clientes. Reuniões recorrentes podem ir automaticamente para a pasta de cada cliente no Drive.
- **Líderes de produto, engenharia e projetos** que querem decisões e ações de cada sync, revisão e daily.
- **Times em que bot não é bem-vindo**: clientes, entrevistas, conversas sensíveis. Os outros participantes não veem nada diferente na chamada.
- **Pessoas e empresas atentas à privacidade**, que não querem o conteúdo das reuniões guardado num serviço de transcrição de terceiros.

Não serve se você precisa da gravação de áudio, de reuniões nos aplicativos de desktop (funciona nas versões de navegador do Meet e do Teams) ou de outras plataformas além de Meet e Teams.

## Principais recursos

### Durante a reunião
- **Transcrição ao vivo** num painel flutuante, com participantes e horários.
- **Marcações com um clique** para momentos importantes: Ação, Decisão ou Pergunta.
- **Participação**: quem está falando e quanto.
- **Pergunte à IA** por um resumo até agora ou sobre o que foi dito.

### Depois da reunião: Captions Studio
- **Todas as reuniões num só lugar**, agrupadas por dia e pesquisáveis.
- **Resumo executivo, decisões e ações**, gerados automaticamente quando a chamada termina (opcional).
- **Converse com a transcrição**: "O que decidimos sobre a data de lançamento?"
- **Filtre** a transcrição por participante ou pelas suas marcações.
- **Exporte** em Markdown, texto ou JSON.

### Backup no Google Drive (opcional)
- Envie para o **seu próprio Google Drive**, automaticamente ou quando quiser.
- **Pastas de projeto**: `Meu Drive / Captions / <Projeto> / <Data> / reuniao.md`.
- **Regras para reuniões recorrentes**: por exemplo, toda reunião com `[Acme]` no título vai para a pasta *Acme* e sobe automaticamente.
- Usa o escopo limitado `drive.file`: o Captions só enxerga os arquivos que ele mesmo cria.

### Use a sua IA
OpenAI, Anthropic Claude, Google Gemini, um modelo local no **Ollama** ou qualquer endpoint compatível com OpenAI. As requisições vão direto do seu navegador para o provedor; você escolhe o modelo e o idioma da resposta.

### Idiomas
Interface em **inglês** e **português (Brasil)**. A transcrição funciona em qualquer idioma que a plataforma da reunião legende.

## Telas

**Resumo, decisões e ações**
![Resumo da reunião com decisões e ações](images/pt-BR/2-summary.png)

**Transcrição pesquisável, com filtro por participante ou marcação**
![Transcrição com filtros por participante e marcações](images/pt-BR/3-transcript.png)

**Todas as reuniões num só lugar**
![Visão geral de todas as reuniões](images/pt-BR/4-overview.png)

**Pastas no Google Drive e regras para reuniões recorrentes**
![Configurações do Google Drive com pastas de projeto e regras](images/pt-BR/5-drive-rules.png)

*As telas usam dados fictícios de demonstração.*

## Como funciona

1. **Instale** a extensão.
2. **Entre** numa reunião do Google Meet ou do Microsoft Teams pelo navegador e **ative as legendas**.
3. O Captions começa a transcrição sozinho. Se quiser, marque os momentos importantes.
4. Quando a reunião terminar, abra o **Captions Studio** para ver o resumo, conversar com a transcrição, exportar ou enviar ao Drive.

## Privacidade

| | |
| :--- | :--- |
| Bot na chamada | Não |
| Gravação de áudio | Não (só legendas) |
| Servidor do Captions | Nenhum. Sem conta, sem métricas |
| Onde ficam as transcrições | No seu navegador (IndexedDB) |
| O que sai do seu computador | Só o que você envia ao seu provedor de IA ou ao seu Google Drive |
| Desinstalar | Apaga os dados locais |

As chaves de IA e o token do Drive ficam salvos no perfil do navegador, sem criptografia. Use um perfil de confiança.

## Instalação

- **Chrome Web Store / Edge Add-ons:** em breve.
- **Por uma versão pronta:** baixe o `.zip` em [Releases](https://github.com/anace-dev/captions/releases) e descompacte. Abra `chrome://extensions`, ative o *Modo do desenvolvedor*, clique em *Carregar sem compactação* e escolha a pasta.
- **Pelo código-fonte:** veja o [README](https://github.com/anace-dev/captions#readme) e o [guia de desenvolvimento](https://github.com/anace-dev/captions/blob/main/docs/DESENVOLVIMENTO.md).

```bash
git clone https://github.com/anace-dev/captions.git
cd captions
npm install
npm run build   # carregue a pasta dist/ como extensão sem compactação
```

## Links

- Código-fonte: [github.com/anace-dev/captions](https://github.com/anace-dev/captions)
- Versões: [github.com/anace-dev/captions/releases](https://github.com/anace-dev/captions/releases)
- Problemas e sugestões: [github.com/anace-dev/captions/issues](https://github.com/anace-dev/captions/issues)
- Guia de desenvolvimento: [docs/DESENVOLVIMENTO.md](https://github.com/anace-dev/captions/blob/main/docs/DESENVOLVIMENTO.md)
- Outras ferramentas: [anace.dev](https://anace.dev)

---

<sub>O Captions não é afiliado ao Google nem à Microsoft. Google Meet e Google Drive são marcas do Google LLC; Microsoft Teams é marca da Microsoft Corporation.</sub>
