import { describe, expect, it } from 'vitest';
import { findPrompt, parseSuggestions, sameWork } from './ai-find.ts';

describe('parseSuggestions', () => {
	it('достаёт массив из ```json и текста вокруг', () => {
		const text =
			'Вот:\n```json\n[{"title":"Достать ножи","original":"Knives Out","year":2019,"kind":"movie","why":"детектив с юмором"}]\n```';
		expect(parseSuggestions(text)).toEqual([
			{
				title: 'Достать ножи',
				original: 'Knives Out',
				year: 2019,
				kind: 'movie',
				why: 'детектив с юмором'
			}
		]);
	});
	it('пропускает мусор и неизвестный тип', () => {
		expect(parseSuggestions('[{"title":""},{"title":"X","kind":"opera","year":"abc"}, 5]')).toEqual(
			[{ title: 'X', original: undefined, year: undefined, kind: undefined, why: undefined }]
		);
	});
	it('не JSON — пусто', () => {
		expect(parseSuggestions('не знаю')).toEqual([]);
		expect(parseSuggestions('[oops]')).toEqual([]);
	});
});

describe('sameWork', () => {
	const s = { title: 'Ёлки', original: 'Yolki', year: 2010 };
	it('то же название и близкий год', () => {
		expect(sameWork({ title: 'Елки', release_date: '2011-01-01' }, s)).toBe(true);
		expect(sameWork({ title: 'Другое', original_title: 'Yolki', release_date: null }, s)).toBe(
			true
		);
	});
	it('другой год или название — нет', () => {
		expect(sameWork({ title: 'Ёлки', release_date: '2015-01-01' }, s)).toBe(false);
		expect(sameWork({ title: 'Ёлки 2', release_date: '2010-01-01' }, s)).toBe(false);
	});
});

describe('findPrompt', () => {
	it('содержит запрос', () => {
		expect(findPrompt('  комедия про студента  ')).toContain('«комедия про студента»');
	});
});
