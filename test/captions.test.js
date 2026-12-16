import { expect, test } from 'vitest';
import { readCaptions } from '../src/lib/captions';

test('garder les temps du SRT sans envoyer les numéros ni la mise en forme à Claude', () => {
  expect(readCaptions('\uFEFF1\r\n00:00:01,350 --> 00:00:02,200\r\n<i>Qui</i>\r\nest là ?')).toEqual([
    { start: 1.35, end: 2.2, text: 'Qui est là ?' },
  ]);
});
test('les notes WebVTT et les plages inversées ne sont pas du dialogue', () => {
  expect(readCaptions('WEBVTT\n\nNOTE test\n\na\n00:01.000 --> 00:02.000 align:start\nOui.\n\n00:10.000 --> 00:03.000\nNon')).toEqual([
    { start: 1, end: 2, text: 'Oui.' },
  ]);
});
