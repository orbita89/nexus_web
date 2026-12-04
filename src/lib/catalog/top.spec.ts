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

	it('сериал — любой с обложкой: рейтинга IMDb в выдаче поиска может не быть', () => {
		expect(trusted('series', work({}))).toBe(false);
		expect(trusted('series', work({ cover_url: '/c.jpg' }))).toBe(true);
	});

	it('книга — любая с обложкой (оценок сайта у книг почти нет)', () => {
		expect(trusted('book', work({ kind: 'book' }))).toBe(false);
		expect(trusted('book', work({ kind: 'book', cover_url: '/c.jpg' }))).toBe(true);
	});

	it('раздел без порога — всё проходит', () => {
		expect(trusted('game', work({}))).toBe(true);
	});
});
