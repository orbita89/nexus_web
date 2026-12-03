import { describe, expect, it } from 'vitest';
import { homeCollections, homeFaces, homeWork } from './home-page.ts';

describe('homeWork', () => {
	it('только поля плитки и средняя оценка', () => {
		const w = homeWork({
			id: '1',
			slug: 'a',
			kind: 'movie',
			title: 'А',
			cover_url: 'x.jpg',
			release_date: '2020-01-01',
			nexus_rating: { average: 8.1 },
			...({ imdb_rating: 7, original_title: 'A' } as object)
		});
		expect(w).toEqual({
			id: '1',
			slug: 'a',
			kind: 'movie',
			title: 'А',
			cover_url: 'x.jpg',
			release_date: '2020-01-01',
			rating: 8.1
		});
	});
});

describe('homeFaces', () => {
	it('сначала с фото, не больше лимита', () => {
		const p = (id: string, photo: string | null) => ({
			id,
			slug: id,
			full_name: id,
			photo_url: photo
		});
		expect(homeFaces([p('a', null), p('b', 'b.jpg'), p('c', 'c.jpg')], 2).map((x) => x.id)).toEqual(
			['b', 'c']
		);
	});
});

describe('homeCollections', () => {
	it('без повторов и пустых, по три обложки', () => {
		const c = (id: string, n: number) => ({
			id,
			is_featured: true,
			title: id,
			preview: Array.from({ length: n }, (_, i) => ({
				kind: 'movie',
				title: `${i}`,
				cover_url: null
			}))
		});
		const out = homeCollections([[c('a', 5)], [c('a', 5), c('b', 0), c('d', 1)]], 6);
		expect(out.map((x) => x.id)).toEqual(['a', 'd']);
		expect(out[0].preview).toHaveLength(3);
	});
});
