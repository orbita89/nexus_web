import { describe, expect, it } from 'vitest';
import { PreloadBudget, preloadableHref } from './hover-preload.ts';

describe('PreloadBudget', () => {
	it('пускает не больше лимита за окно, затем пауза', () => {
		const b = new PreloadBudget(5, 10_000, 30_000);
		for (let i = 0; i < 5; i++) expect(b.take(i * 100)).toBe(true);
		expect(b.take(600)).toBe(false); // шестая — лимит, включилась пауза
		expect(b.take(20_000)).toBe(false); // пауза ещё идёт
		expect(b.take(30_700)).toBe(true); // после паузы — снова
	});

	it('старые предзагрузки выходят из окна', () => {
		const b = new PreloadBudget(2, 1000, 5000);
		expect(b.take(0)).toBe(true);
		expect(b.take(100)).toBe(true);
		expect(b.take(1200)).toBe(true); // обе предыдущие старше секунды
	});
});

describe('preloadableHref', () => {
	const link = (href: string, attrs: Record<string, string> = {}, off = false) => ({
		href,
		target: attrs.target,
		hasAttribute: (n: string) => n in attrs,
		closest: () => (off ? {} : null)
	});
	const origin = 'https://localhost';

	it('своя страница — путь с query', () => {
		expect(preloadableHref(link('https://localhost/films/x?a=1'), origin, '/')).toBe(
			'/films/x?a=1'
		);
	});

	it('чужой сайт, админка, скачивание, новая вкладка, отключено — нет', () => {
		expect(preloadableHref(link('https://example.com/a'), origin, '/')).toBeNull();
		expect(preloadableHref(link('https://localhost/admin/banners'), origin, '/')).toBeNull();
		expect(preloadableHref(link('https://localhost/f', { download: '' }), origin, '/')).toBeNull();
		expect(
			preloadableHref(link('https://localhost/f', { target: '_blank' }), origin, '/')
		).toBeNull();
		expect(preloadableHref(link('https://localhost/f', {}, true), origin, '/')).toBeNull();
	});

	it('та же страница (якорь) — нет', () => {
		expect(preloadableHref(link('https://localhost/films/x#cast'), origin, '/films/x')).toBeNull();
	});
});
