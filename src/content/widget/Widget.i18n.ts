import { defineMessages } from '../../shared/i18n';
import type { CaptureStatus, UtteranceTag } from '../../shared/types';

export const t = defineMessages(
  {
    stIdle: 'Waiting',
    stWaiting: 'Captions off',
    stRecording: 'Transcribing',
    stPaused: 'Paused',
    stSaving: 'Saving',
    tagAction: 'Action',
    tagDecision: 'Decision',
    tagQuestion: 'Question',
    markAs: 'Mark as {tag}',
    emptyWaiting: 'As soon as captions appear, the lines show up here.',
    emptyFirst: 'Waiting for the first line…',
    newLines: 'New lines',
    nobodySpoke: 'Nobody has spoken yet.',
    turnOne: '1 line',
    turnMany: '{n} lines',
    words: '{n} words',
    analyzing: 'Analyzing…',
    updateSummary: 'Update summary',
    summarizeSoFar: 'Summarize so far',
    summary: 'Summary',
    decisions: 'Decisions',
    actions: 'Actions',
    askPlaceholder: 'Ask about the meeting…',
    send: 'Send',
    saved: 'Saved',
    expand: 'Expand',
    ended: 'Ended',
    resume: 'Resume',
    pause: 'Pause',
    minimize: 'Minimize',
    hide: 'Hide in this meeting',
    savingSummarizing: 'Saving and summarizing…',
    meetingSaved: 'Meeting saved',
    meetingDiscarded: 'Meeting discarded',
    discardedHint: 'Too short or no lines. Adjust the minimum in Settings.',
    open: 'Open',
    enableCaptionsTitle: 'Turn on captions to transcribe',
    enable: 'Turn on',
    tabTranscript: 'Transcript',
    tabPeople: 'Participants',
    tabAi: 'AI',
    openInStudio: 'Open in Studio',
    // toasts (content script)
    sessionResumed: 'Session resumed',
    enablingCaptions: 'Turning on captions…',
    captionsButtonNotFound: 'Couldn’t find the button — follow the tip above',
  },
  {
    stIdle: 'Aguardando',
    stWaiting: 'Legendas desligadas',
    stRecording: 'Transcrevendo',
    stPaused: 'Pausado',
    stSaving: 'Salvando',
    tagAction: 'Ação',
    tagDecision: 'Decisão',
    tagQuestion: 'Pergunta',
    markAs: 'Marcar como {tag}',
    emptyWaiting: 'Assim que as legendas aparecerem, as falas entram aqui.',
    emptyFirst: 'Aguardando a primeira fala…',
    newLines: 'Novas falas',
    nobodySpoke: 'Ninguém falou ainda.',
    turnOne: '1 fala',
    turnMany: '{n} falas',
    words: '{n} palavras',
    analyzing: 'Analisando…',
    updateSummary: 'Atualizar resumo',
    summarizeSoFar: 'Resumir até agora',
    summary: 'Resumo',
    decisions: 'Decisões',
    actions: 'Ações',
    askPlaceholder: 'Pergunte sobre a reunião…',
    send: 'Enviar',
    saved: 'Salvo',
    expand: 'Expandir',
    ended: 'Encerrada',
    resume: 'Retomar',
    pause: 'Pausar',
    minimize: 'Minimizar',
    hide: 'Ocultar nesta reunião',
    savingSummarizing: 'Salvando e resumindo…',
    meetingSaved: 'Reunião salva',
    meetingDiscarded: 'Reunião descartada',
    discardedHint: 'Curta demais ou sem falas. Ajuste o mínimo em Configurações.',
    open: 'Abrir',
    enableCaptionsTitle: 'Ative as legendas para transcrever',
    enable: 'Ativar',
    tabTranscript: 'Transcrição',
    tabPeople: 'Participantes',
    tabAi: 'IA',
    openInStudio: 'Abrir no Studio',
    sessionResumed: 'Sessão retomada',
    enablingCaptions: 'Ligando legendas…',
    captionsButtonNotFound: 'Não achei o botão — siga a dica acima',
  },
);

export function tagLabel(tag: UtteranceTag): string {
  return tag === 'action-item' ? t('tagAction') : tag === 'decision' ? t('tagDecision') : t('tagQuestion');
}

export function statusText(s: CaptureStatus): string {
  switch (s) {
    case 'idle':
      return t('stIdle');
    case 'waiting-captions':
      return t('stWaiting');
    case 'recording':
      return t('stRecording');
    case 'paused':
      return t('stPaused');
    case 'saving':
      return t('stSaving');
  }
}
