import test from 'node:test';
import assert from 'node:assert/strict';
import { isGenericTeamsTitle, meetTitleFromDocTitle, teamsTitleFromDocTitle } from '../src/content/titles.ts';

test('Teams: meeting name is the middle part, not the app section', () => {
  assert.equal(teamsTitleFromDocTitle('Chat | Sprint review | Microsoft Teams'), 'Sprint review');
  assert.equal(teamsTitleFromDocTitle('Calendar | Daily squad pagamentos | Microsoft Teams'), 'Daily squad pagamentos');
  assert.equal(teamsTitleFromDocTitle('(3) Calendário | 1:1 com Carla | Microsoft Teams'), '1:1 com Carla');
  assert.equal(teamsTitleFromDocTitle('Reunião em Planejamento Q4 | Microsoft Teams'), 'Planejamento Q4');
  assert.equal(teamsTitleFromDocTitle('Planejamento Q4 | Microsoft Teams'), 'Planejamento Q4');
});

test('Teams: titles without a meeting name return empty', () => {
  assert.equal(teamsTitleFromDocTitle('Chat | Microsoft Teams'), '');
  assert.equal(teamsTitleFromDocTitle('Calendar | Microsoft Teams'), '');
  assert.equal(teamsTitleFromDocTitle('Microsoft Teams'), '');
  assert.ok(isGenericTeamsTitle('Chat'));
  assert.ok(isGenericTeamsTitle('Calendário'));
  assert.ok(!isGenericTeamsTitle('Chat com fornecedores'));
});

test('Meet: name after the prefix, code-only titles are empty', () => {
  assert.equal(meetTitleFromDocTitle('Meet – Revisão semanal'), 'Revisão semanal');
  assert.equal(meetTitleFromDocTitle('Meet - abc-defg-hij'), '');
  assert.equal(meetTitleFromDocTitle('Google Meet'), '');
});
