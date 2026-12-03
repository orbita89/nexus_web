import { describe, expect, it } from 'vitest';
import { WORKS_SHOWN } from './labels.ts';
import { personPage, topWorksOf } from './person-page.ts';

const work = (i: number) => ({
	id: `id${i}`,
	slug: `w${i}`,
	kind: 'movie' as const,
	title: `Фильм ${i}`,
	cover_url: null,
	release_date: `${2000 + i}-01-01`,
	original_title: 'лишнее поле',
	description: 'тоже лишнее'
});

describe('personPage', () => {
	const credits = Array.from({ length: 30 }, (_, i) => ({
		entity: work(i),
		role: 'actor',
		character_name: `Герой ${i}`
	}));
	const person = {
		bio: '🎬Главные проекты🎬: «Фильм 3» (2003)',
		credits,
		entity_ratings: Object.fromEntries(credits.map((c) => [c.entity.slug, { avg: 7 }]))
	};

	it('по WORKS_SHOWN работ на роль, total — все, credits убраны', () => {
		const page = personPage(person);
		expect(page.person.credits).toEqual([]);
		expect(page.roles[0].total).toBe(30);
		expect(page.roles[0].works).toHaveLength(WORKS_SHOWN);
		expect(page.roles[0].works[0].caption).toBe('Герой 29');
	});

	it('у работы — только поля плитки', () => {
		const entity = personPage(person).roles[0].works[0].entity;
		expect(entity).not.toHaveProperty('original_title');
		expect(entity).not.toHaveProperty('description');
		expect(entity.slug).toBe('w29');
	});

	it('оценки — только показанных работ и «Главных проектов»', () => {
		const ratings = personPage(person).person.entity_ratings;
		expect(Object.keys(ratings)).toHaveLength(WORKS_SHOWN + 1);
		expect(ratings).toHaveProperty('w3');
	});
});

describe('topWorksOf', () => {
	it('находит работы по названию и году', () => {
		const credits = [{ entity: work(3), role: 'actor' }];
		expect(topWorksOf('🎬Главные проекты🎬: «Фильм 3» (2003)', credits).map((e) => e.slug)).toEqual(
			['w3']
		);
		expect(topWorksOf('🎬Главные проекты🎬: «Фильм 3» (1999)', credits)).toEqual([]);
		expect(topWorksOf(null, credits)).toEqual([]);
	});
});
