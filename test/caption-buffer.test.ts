import test from 'node:test';
import assert from 'node:assert/strict';
import { CaptionBuffer, delta, mergeText, type CaptionRow } from '../src/content/caption-buffer.ts';
import type { Utterance } from '../src/shared/types.ts';

function harness(silence = 1000) {
  let t = 1_000_000;
  const finals: Utterance[] = [];
  let live: Utterance[] = [];
  const buf = new CaptionBuffer({ onFinal: (u) => finals.push(u), onLive: (o) => (live = o) }, silence, () => t);
  return {
    buf,
    finals,
    get live() {
      return live;
    },
    step(rows: CaptionRow[], advance = 200) {
      buf.ingest(rows);
      t += advance;
      buf.tick();
    },
    wait(ms: number) {
      t += ms;
      buf.tick();
    },
    /** latest version of each utterance id, in order of first emission */
    transcript() {
      const map = new Map<string, Utterance>();
      for (const u of finals) map.set(u.id, u);
      return [...map.values()];
    },
  };
}

test('mergeText: progressive growth and punctuation refinement', () => {
  assert.equal(mergeText('Oi', 'Oi tudo bem'), 'Oi tudo bem');
  assert.equal(mergeText('oi tudo bem', 'Oi, tudo bem?'), 'Oi, tudo bem?');
  assert.equal(mergeText('Oi tudo bem', 'Oi tudo'), 'Oi tudo bem');
});

test('mergeText: Meet trims the start of a long block', () => {
  const a = 'vamos revisar o orçamento do terceiro trimestre agora';
  const b = 'do terceiro trimestre agora e depois falamos de contratação';
  assert.equal(mergeText(a, b), 'vamos revisar o orçamento do terceiro trimestre agora e depois falamos de contratação');
});

test('delta returns only new words', () => {
  assert.equal(delta('Bom dia a todos.', 'Bom dia a todos. Vamos começar'), 'Vamos começar');
  assert.equal(delta('a b c d e f', 'd e f g h'), 'g h');
  assert.equal(delta('Bom dia a todos', 'bom dia, a todos'), '');
});

test('single speaker: streaming row becomes one utterance after silence', () => {
  const h = harness();
  h.step([{ key: 'r1', speaker: 'Ana', text: 'Bom' }]);
  h.step([{ key: 'r1', speaker: 'Ana', text: 'Bom dia' }]);
  h.step([{ key: 'r1', speaker: 'Ana', text: 'Bom dia a todos.' }]);
  assert.equal(h.finals.length, 0);
  assert.equal(h.live[0]?.text, 'Bom dia a todos.');
  h.wait(1200);
  assert.deepEqual(
    h.transcript().map((u) => [u.speaker, u.text]),
    [['Ana', 'Bom dia a todos.']],
  );
});

test('two speakers streaming at the same time are kept apart', () => {
  const h = harness();
  h.step([
    { key: 'r1', speaker: 'Ana', text: 'Eu acho que' },
    { key: 'r2', speaker: 'Bruno', text: 'Posso' },
  ]);
  h.step([
    { key: 'r1', speaker: 'Ana', text: 'Eu acho que devemos adiar' },
    { key: 'r2', speaker: 'Bruno', text: 'Posso falar uma coisa?' },
  ]);
  h.wait(1200);
  const t = h.transcript().map((u) => `${u.speaker}: ${u.text}`);
  assert.deepEqual(t, ['Ana: Eu acho que devemos adiar', 'Bruno: Posso falar uma coisa?']);
});

test('row that resumes after a pause yields only the new words', () => {
  const h = harness();
  h.step([{ key: 'r1', speaker: 'Ana', text: 'Primeiro ponto é o orçamento.' }]);
  h.wait(1200);
  h.wait(9000);
  h.step([{ key: 'r1', speaker: 'Ana', text: 'Primeiro ponto é o orçamento. Segundo ponto, contratação.' }]);
  h.wait(1200);
  assert.deepEqual(
    h.transcript().map((u) => u.text),
    ['Primeiro ponto é o orçamento.', 'Segundo ponto, contratação.'],
  );
});

test('Teams virtual list re-mounting an old row does not duplicate it', () => {
  const h = harness();
  h.step([{ key: 'r1', speaker: 'Ana', text: 'Precisamos fechar o contrato até sexta.' }]);
  h.wait(1200);
  h.step([{ key: 'r9', speaker: 'Ana', text: 'Precisamos fechar o contrato até sexta.' }]);
  h.wait(1200);
  assert.equal(h.transcript().length, 1);
});

test('platform correction of a saved utterance updates it in place', () => {
  const h = harness();
  h.step([{ key: 'r1', speaker: 'Ana', text: 'O prazo é dia doze de março' }]);
  h.wait(1200);
  h.step([{ key: 'r1', speaker: 'Ana', text: 'O prazo é dia 12 de março.' }]);
  h.wait(1200);
  const t = h.transcript();
  assert.equal(t.length, 1);
  assert.equal(t[0].text, 'O prazo é dia 12 de março.');
});

test('flush finalizes open rows', () => {
  const h = harness();
  h.step([{ key: 'r1', speaker: 'Ana', text: 'Encerrando por hoje' }]);
  h.buf.flush();
  assert.equal(h.transcript()[0]?.text, 'Encerrando por hoje');
});

test('Meet block trimmed at the start after a pause still yields only new words', () => {
  const h = harness();
  h.step([{ key: 'r1', speaker: 'Ana', text: 'um dois três quatro cinco seis sete' }]);
  h.wait(1200);
  h.wait(9000);
  h.step([{ key: 'r1', speaker: 'Ana', text: 'cinco seis sete oito nove dez' }]);
  h.wait(1200);
  assert.deepEqual(h.transcript().map((u) => u.text), ['um dois três quatro cinco seis sete', 'oito nove dez']);
});

test('short repeated phrases from different moments are not swallowed as duplicates', () => {
  const h = harness();
  h.step([{ key: 'r1', speaker: 'Ana', text: 'Ok.' }]);
  h.wait(1200);
  h.step([{ key: 'r2', speaker: 'Ana', text: 'Ok.' }]);
  h.wait(1200);
  assert.equal(h.transcript().length, 2);
});

test('short pause inside the same row extends the saved utterance instead of splitting it', () => {
  const h = harness();
  h.step([{ key: 'r1', speaker: 'Bruno', text: 'Concordo, mas o bug do login vem antes' }]);
  h.wait(2500);
  h.step([{ key: 'r1', speaker: 'Bruno', text: 'Concordo, mas o bug do login vem antes de tudo.' }]);
  h.wait(1200);
  const t = h.transcript();
  assert.equal(t.length, 1);
  assert.equal(t[0].text, 'Concordo, mas o bug do login vem antes de tudo.');
});
