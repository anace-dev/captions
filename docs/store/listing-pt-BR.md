# Ficha da Chrome Web Store — Português (Brasil)

Idioma secundário da ficha (o padrão é inglês: [listing-en.md](listing-en.md), que também tem
as justificativas de permissões, as práticas de privacidade e o passo a passo do OAuth do Google).
No painel: *Store listing → Language → Portuguese (Brazil)*.

## Título do pacote

> Vem de `public/_locales/pt_BR/messages.json` → `extName`.

```
Captions by anace.dev — Transcrição de reuniões
```

## Resumo do pacote

> Vem de `extDescription` (máx. 132 caracteres).

```
Transcreve Google Meet e Microsoft Teams pelas legendas, sem bot na chamada. Resumo, decisões e ações com a sua própria IA.
```

## Descrição

```
O Captions transforma as legendas ao vivo do Google Meet e do Microsoft Teams em uma transcrição limpa e pesquisável — sem colocar um bot na chamada e sem gravar áudio.

Tudo acontece no seu navegador. Entre na reunião, ative as legendas e o Captions anota quem disse o quê. Quando a reunião termina, você tem a transcrição completa, mais resumo, decisões e ações geradas pela IA que você escolher.

POR QUE O CAPTIONS
• Nenhum bot entra na reunião — os outros participantes não veem nada diferente.
• Nenhum áudio é gravado — só as legendas que a plataforma já mostra para você.
• Seus dados ficam no seu navegador. Não existe servidor do Captions.
• Use a sua IA: OpenAI, Anthropic Claude, Google Gemini, um modelo local no Ollama ou qualquer endpoint compatível com OpenAI.

DURANTE A REUNIÃO
• Painel flutuante com a transcrição ao vivo, participantes e horários.
• Marque momentos importantes como Ação, Decisão ou Pergunta com um clique.
• Veja quem está falando mais.
• Peça à IA um resumo até agora ou faça perguntas sobre o que foi dito.

DEPOIS DA REUNIÃO — CAPTIONS STUDIO
• Todas as reuniões em um só lugar, agrupadas por dia e pesquisáveis.
• Resumo executivo, decisões e ações.
• Converse com a transcrição: "O que decidimos sobre a data de lançamento?"
• Filtre a transcrição por participante ou pelas suas marcações.
• Exporte em Markdown, texto ou JSON.

BACKUP NO GOOGLE DRIVE (OPCIONAL)
• Envie as transcrições para o seu próprio Google Drive, automaticamente ou quando quiser.
• Organize por pastas de projeto: Meu Drive / Captions / <Projeto> / <Data> / reuniao.md
• Regras para reuniões recorrentes: por exemplo, toda reunião com "[Acme]" no título vai para a pasta Acme, enviada automaticamente.
• Usa o escopo limitado drive.file — o Captions só enxerga os arquivos que ele mesmo cria.

FUNCIONA COM
• Google Meet (meet.google.com)
• Microsoft Teams (trabalho, escola e pessoal, no navegador)

IDIOMAS
A interface está em inglês e português (Brasil). A transcrição funciona em qualquer idioma que a plataforma legende, e a IA pode responder no idioma da reunião ou no idioma que você escolher.

PRIVACIDADE
O Captions não tem servidor e não coleta métricas. As transcrições ficam salvas no seu navegador (IndexedDB) e só saem do seu computador quando você pede: para o provedor de IA escolhido (com a sua própria chave) ou para o seu Google Drive. Desinstalar a extensão apaga os dados locais.

O Captions não é afiliado ao Google nem à Microsoft. Google Meet e Google Drive são marcas do Google LLC; Microsoft Teams é marca da Microsoft Corporation.
```

## Imagens

Mesmos tamanhos da ficha em inglês, em `store/images/pt-BR/` (gerar com `npm run store:shots -- pt-BR`).
O ícone é o mesmo: `src/assets/icons/icon-128.png`.
