import { describe, expect, it } from 'vitest';
import { trusted } from './top.ts';

const work = (extra: object) => ({
	id: '1',
	slug: 's',
	kind: 'series' as const,
	title: 't',
	cover_url: null,
	release_date: null,
	...extra
});

describe('trusted', () => {
	it('фильм с горсткой голосов IMDb в топ не идёт', () => {
		expect(trusted('movie', work({ kind: 'movie', imdb_votes: 300 }))).toBe(false);
		expect(trusted('movie', work({ kind: 'movie', imdb_votes: 250_000 }))).toBe(true);
	});

	it('сериал — только с рейтингом IMDb', () => {
		expect(trusted('series', work({}))).toBe(false);
		expect(trusted('series', work({ imdb_rating: 8.9 }))).toBe(true);
	});

	it('книга — по числу оценок сайта', () => {
		expect(trusted('book', work({ nexus_rating: { count: 1 } }))).toBe(false);
		expect(trusted('book', work({ nexus_rating: { count: 12 } }))).toBe(true);
	});

	it('раздел без порога — всё проходит', () => {
		expect(trusted('game', work({}))).toBe(true);
	});
});
