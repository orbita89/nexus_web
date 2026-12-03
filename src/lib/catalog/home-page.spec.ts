import { describe, expect, it } from 'vitest';
import { homeCollections, homeFaces, homeWork, shownWorks } from './home-page.ts';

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
			slug: id,
			full_name: id,
			photo_url: photo
		});
		expect(
			homeFaces([p('a', null), p('b', 'b.jpg'), p('c', 'c.jpg')], 2).map((x) => x.slug)
		).toEqual(['b', 'c']);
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
		expect(out.map((x) => x.href)).toEqual(['/collections/a', '/collections/d']);
		expect(out[0].preview).toHaveLength(3);
	});
});

describe('shownWorks', () => {
	it('кадры, «Актуальное» и шесть лучших — в исходном порядке', () => {
		const items = Array.from({ length: 12 }, (_, i) => ({
			slug: `w${i}`,
			kind: 'movie' as const,
			title: `${i}`,
			cover_url: 'c.jpg',
			rating: i === 11 ? 9 : 1
		}));
		const slugs = shownWorks(items).map((e) => e.slug);
		expect(slugs.slice(0, 6)).toEqual(['w0', 'w1', 'w2', 'w3', 'w4', 'w5']);
		expect(slugs).toContain('w11');
		expect(slugs).toHaveLength(7);
	});
});
