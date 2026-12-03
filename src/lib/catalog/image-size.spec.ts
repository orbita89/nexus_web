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

describe('Wikimedia Special:FilePath', () => {
	const fp =
		'https://commons.wikimedia.org/wiki/Special:FilePath/La_Libert%C3%A9_guidant_le_peuple_-_Eug%C3%A8ne_Delacroix_-_Mus%C3%A9e_du_Louvre_Peintures_RF_129_-_apr%C3%A8s_restauration_2024.jpg?width=1000';

	it('прямой адрес превью (md5-путь), без перенаправлений', () => {
		expect(imageAt(fp, 400)).toBe(
			'/covers/wiki/wikipedia/commons/thumb/0/02/La_Libert%C3%A9_guidant_le_peuple_-_Eug%C3%A8ne_Delacroix_-_Mus%C3%A9e_du_Louvre_Peintures_RF_129_-_apr%C3%A8s_restauration_2024.jpg/500px-La_Libert%C3%A9_guidant_le_peuple_-_Eug%C3%A8ne_Delacroix_-_Mus%C3%A9e_du_Louvre_Peintures_RF_129_-_apr%C3%A8s_restauration_2024.jpg'
		);
	});

	it('запятая — как у Wikimedia, без кодирования', () => {
		expect(
			imageAt(
				'https://commons.wikimedia.org/wiki/Special:FilePath/Eug%C3%A8ne_Delacroix_-_La_Gr%C3%A8ce_sur_les_ruines_de_Missolonghi%2C_1826.jpg?width=1000',
				330
			)
		).toContain(
			'/thumb/6/67/Eug%C3%A8ne_Delacroix_-_La_Gr%C3%A8ce_sur_les_ruines_de_Missolonghi,_1826.jpg/330px-'
		);
	});

	it('превью thumb.wikimedia.org с utm-хвостом — меньше, но не больше исходника', () => {
		const thumb =
			'https://thumb.wikimedia.org/wikipedia/commons/thumb/0/02/A.jpg/3840px-A.jpg?utm_source=commons.wikimedia.org';
		expect(imageAt(thumb, 900)).toBe('/covers/wiki/wikipedia/commons/thumb/0/02/A.jpg/960px-A.jpg');
	});
});

describe('Wikimedia: обложки из разделов Википедии', () => {
	it('оригинал /wikipedia/en/ — превью через шлюз, не шире 250', () => {
		expect(
			imageAt('https://upload.wikimedia.org/wikipedia/en/4/46/Grand_Theft_Auto_VI.png', 500)
		).toBe(
			'/covers/wiki/wikipedia/en/thumb/4/46/Grand_Theft_Auto_VI.png/250px-Grand_Theft_Auto_VI.png'
		);
	});
});
