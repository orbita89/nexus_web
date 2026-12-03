import { describe, expect, it } from 'vitest';
import { imageAt, resizable, shownCover, widthSet } from './image-size.ts';

describe('imageAt', () => {
	it('TMDB — ближайший размер не меньше нужного', () => {
		expect(imageAt('https://image.tmdb.org/t/p/w780/a.jpg', 200)).toBe(
			'https://image.tmdb.org/t/p/w342/a.jpg'
		);
		expect(imageAt('https://image.tmdb.org/t/p/h632/a.jpg', 92)).toBe(
			'https://image.tmdb.org/t/p/w92/a.jpg'
		);
	});

	it('OpenLibrary — M для плиток, L для крупного', () => {
		const url = 'http://localhost/covers/ol/b/id/11508608-L.jpg';
		expect(imageAt(url, 185)).toBe('/covers/ol/b/id/11508608-M.jpg');
		expect(imageAt(url, 342)).toBe('/covers/ol/b/id/11508608-L.jpg');
		expect(resizable('/covers/ol/b/id/1-M.jpg')).toBe(true);
		expect(widthSet(url, [185, 342, 500])).toBe(
			'/covers/ol/b/id/11508608-M.jpg 185w, /covers/ol/b/id/11508608-L.jpg 342w'
		);
	});

	it('свои обложки с localhost — относительным адресом, остальное как есть', () => {
		expect(imageAt('http://localhost/covers/books/1-2/3.avif', 342)).toBe(
			'/covers/books/1-2/3.avif'
		);
		expect(imageAt('https://cdn.example.com/covers/books/3.avif', 342)).toBe(
			'https://cdn.example.com/covers/books/3.avif'
		);
	});
});

describe('shownCover', () => {
	it('Google Books — как нет обложки, остальное как есть', () => {
		expect(
			shownCover('http://localhost/covers/google/books/content?vid=ISBN1&printsec=frontcover')
		).toBeNull();
		expect(shownCover('/covers/books/1-2/3.avif')).toBe('/covers/books/1-2/3.avif');
		expect(shownCover(null)).toBeNull();
	});
});
