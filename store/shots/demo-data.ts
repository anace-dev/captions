/** Fictional demo data for store screenshots. No real people or companies. */
import type { Meeting, Utterance } from '../../src/shared/types';

const DAY = 86_400_000;
const base = new Date();
base.setHours(10, 0, 0, 0);
const at = (daysAgo: number, h: number, m = 0) => {
  const d = new Date(base.getTime() - daysAgo * DAY);
  d.setHours(h, m, 0, 0);
  return d.getTime();
};

type Line = [speaker: string, text: string, tag?: Utterance['tags']];

function transcript(start: number, lines: Line[]): Utterance[] {
  return lines.map(([speaker, text, tags], i) => ({
    id: `u${i}`,
    speaker,
    text,
    timestamp: start + i * 47_000,
    isFinal: true,
    ...(tags ? { tags } : {}),
  }));
}

const EN = {
  roadmap: {
    title: 'Q3 Product Roadmap Review',
    lines: [
      ['Maya Chen', 'Thanks everyone for joining. The goal today is to lock the Q3 roadmap and agree on what we cut.'],
      ['Daniel Ortiz', 'From engineering, the offline mode is the biggest risk. We need about six weeks for it.'],
      ['Priya Nair', 'Customers keep asking for shared workspaces, though. That came up in every interview last month.'],
      ['Maya Chen', 'Then let us ship shared workspaces first and move offline mode to early Q4.', ['decision']],
      ['Daniel Ortiz', 'That works. I will update the delivery plan and share it by Friday.', ['action-item']],
      ['Sam Okafor', 'Do we still have budget for the onboarding redesign?', ['question']],
      ['Maya Chen', 'Yes, it stays. Priya, can you prepare the research summary for the design team?'],
      ['Priya Nair', 'Sure, I will send it on Wednesday.', ['action-item']],
      ['Sam Okafor', 'I will also sync with marketing about the launch date for workspaces.', ['action-item']],
      ['Maya Chen', 'Great. Let us review progress again in two weeks.'],
    ] as Line[],
    summary: `**Context and goals** — The team met to finalize the Q3 roadmap and decide what to postpone.

**Discussion** — Offline mode needs ~6 weeks and carries the highest engineering risk, while shared workspaces are the most requested feature in customer interviews.

**Next steps** — Shared workspaces ship first; offline mode moves to early Q4. Progress review in two weeks.`,
    decisions: ['Ship shared workspaces in Q3; move offline mode to early Q4', 'Keep the onboarding redesign in scope'],
    actions: ['Daniel Ortiz — Update the delivery plan — Friday', 'Priya Nair — Research summary for design — Wednesday', 'Sam Okafor — Align launch date with marketing — no deadline'],
  },
};

const PT = {
  roadmap: {
    title: 'Revisão do roadmap de produto do 3º tri',
    lines: [
      ['Maya Chen', 'Obrigada a todos. O objetivo hoje é fechar o roadmap do 3º trimestre e decidir o que sai.'],
      ['Daniel Ortiz', 'Pela engenharia, o modo offline é o maior risco. Precisamos de umas seis semanas.'],
      ['Priya Nair', 'Os clientes pedem muito os espaços compartilhados. Apareceu em todas as entrevistas do mês passado.'],
      ['Maya Chen', 'Então entregamos os espaços compartilhados primeiro e o modo offline vai para o início do 4º tri.', ['decision']],
      ['Daniel Ortiz', 'Combinado. Atualizo o plano de entrega e compartilho até sexta.', ['action-item']],
      ['Sam Okafor', 'Ainda temos orçamento para o redesenho do onboarding?', ['question']],
      ['Maya Chen', 'Sim, continua. Priya, você prepara o resumo da pesquisa para o time de design?'],
      ['Priya Nair', 'Claro, envio na quarta.', ['action-item']],
      ['Sam Okafor', 'Também alinho com marketing a data de lançamento dos espaços.', ['action-item']],
      ['Maya Chen', 'Ótimo. Revisamos o andamento de novo em duas semanas.'],
    ] as Line[],
    summary: `**Contexto e objetivos** — O time se reuniu para fechar o roadmap do 3º tri e decidir o que adiar.

**Discussão** — O modo offline leva ~6 semanas e tem o maior risco técnico; os espaços compartilhados são o pedido mais frequente dos clientes.

**Próximos passos** — Espaços compartilhados primeiro; modo offline no início do 4º tri. Nova revisão em duas semanas.`,
    decisions: ['Entregar espaços compartilhados no 3º tri; modo offline no início do 4º tri', 'Manter o redesenho do onboarding'],
    actions: ['Daniel Ortiz — Atualizar o plano de entrega — sexta', 'Priya Nair — Resumo da pesquisa para design — quarta', 'Sam Okafor — Alinhar data de lançamento com marketing — sem prazo'],
  },
};

const OTHER_EN = [
  ['[Acme] Weekly Sync', 'meet', 0, 15, 32, true],
  ['Design critique: onboarding flow', 'teams', 1, 14, 41, true],
  ['Customer interview — logistics team', 'meet', 1, 11, 27, false],
  ['[Acme] Weekly Sync', 'meet', 7, 15, 30, true],
  ['Hiring panel: backend engineer', 'teams', 2, 16, 45, false],
  ['Marketing launch planning', 'meet', 3, 9, 38, true],
  ['1:1 Maya / Daniel', 'meet', 4, 17, 22, false],
] as const;

const OTHER_PT = [
  ['[Acme] Sync semanal', 'meet', 0, 15, 32, true],
  ['Crítica de design: onboarding', 'teams', 1, 14, 41, true],
  ['Entrevista com cliente — logística', 'meet', 1, 11, 27, false],
  ['[Acme] Sync semanal', 'meet', 7, 15, 30, true],
  ['Banca de contratação: backend', 'teams', 2, 16, 45, false],
  ['Planejamento do lançamento', 'meet', 3, 9, 38, true],
  ['1:1 Maya / Daniel', 'meet', 4, 17, 22, false],
] as const;

export function demoMeetings(lang: string): Meeting[] {
  const L = lang === 'pt-BR' ? PT : EN;
  const start = at(0, 10);
  const lines = L.roadmap.lines;
  const main: Meeting = {
    id: 'demo-roadmap',
    platform: 'meet',
    title: L.roadmap.title,
    startedAt: start,
    endedAt: start + 48 * 60_000,
    utteranceCount: lines.length,
    transcript: transcript(start, lines),
    summary: L.roadmap.summary,
    decisions: L.roadmap.decisions,
    actionItems: L.roadmap.actions,
    googleDriveUrl: 'https://drive.google.com/',
    googleDriveFolder: 'Product',
    googleDriveFolderPath: 'Captions/Product',
  };
  const others = (lang === 'pt-BR' ? OTHER_PT : OTHER_EN).map(([title, platform, d, h, mins, up], i): Meeting => {
    const s = at(d, h);
    const tr = transcript(s, lines.slice(0, 4));
    return {
      id: `demo-${i}`,
      platform,
      title,
      startedAt: s,
      endedAt: s + mins * 60_000,
      utteranceCount: 40 + i * 13,
      transcript: tr,
      ...(i % 2 === 0 ? { summary: L.roadmap.summary } : {}),
      ...(up ? { googleDriveUrl: 'https://drive.google.com/', googleDriveFolder: 'Acme', googleDriveFolderPath: 'Captions/Acme' } : {}),
    };
  });
  return [main, ...others];
}

export function liveLines(lang: string): Utterance[] {
  const L = lang === 'pt-BR' ? PT : EN;
  return transcript(at(0, 10), L.roadmap.lines.slice(0, 7));
}
