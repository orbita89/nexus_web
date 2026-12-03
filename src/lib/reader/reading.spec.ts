import { describe, expect, it } from 'vitest';
import { READING_MAX, withBook, type ReadingBook } from './reading.ts';

const book = (slug: string, at: number, fraction = 0.3): ReadingBook => ({
	slug,
	title: slug,
	cover_url: null,
	fraction,
	at
});

describe('withBook', () => {
	it('прочитанная книга — наверх, без повторов', () => {
		const list = withBook([book('a', 1), book('b', 2)], book('a', 3, 0.5));
		expect(list.map((b) => b.slug)).toEqual(['a', 'b']);
		expect(list[0].fraction).toBe(0.5);
	});

	it('не больше READING_MAX', () => {
		const many = Array.from({ length: READING_MAX }, (_, i) => book(`b${i}`, i));
		const list = withBook(many, book('new', 100));
		expect(list).toHaveLength(READING_MAX);
		expect(list[0].slug).toBe('new');
		expect(list.some((b) => b.slug === 'b0')).toBe(false);
	});
});
