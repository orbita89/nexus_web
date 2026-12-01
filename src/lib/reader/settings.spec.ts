import { describe, expect, it } from 'vitest';
import { layoutAttributes, parseSettings } from './settings.ts';

describe('parseSettings', () => {
	it('умолчания: телефон — страница, большой экран — разворот; сепия, шрифт 120%', () => {
		expect(parseSettings(null, true).layout).toBe('page');
		expect(parseSettings(null, false).layout).toBe('spread');
		expect(parseSettings(null, false)).toMatchObject({ theme: 'sepia', fontSize: 120 });
	});
	it('сохранённое поверх умолчаний, мусор — умолчание', () => {
		expect(parseSettings('{"theme":"dark","layout":"spread","fontSize":500}', true)).toEqual({
			theme: 'dark',
			layout: 'spread',
			fontSize: 200,
			autoHide: true
		});
		expect(parseSettings('{"theme":"x","layout":"y"}', false)).toMatchObject({
			theme: 'sepia',
			layout: 'spread'
		});
		expect(parseSettings('не json', false).theme).toBe('sepia');
	});
	it('«Панели»: старое сохранённое «выкл» не считается, выбор v2 — считается', () => {
		expect(parseSettings('{"autoHide":false}', false).autoHide).toBe(true);
		expect(parseSettings('{"autoHide":false,"v":2}', false).autoHide).toBe(false);
	});
});

describe('layoutAttributes', () => {
	it('страница — одна колонка, разворот — две, лента — прокрутка', () => {
		expect(layoutAttributes('page')).toMatchObject({ flow: 'paginated', 'max-column-count': '1' });
		expect(layoutAttributes('spread')).toMatchObject({
			flow: 'paginated',
			'max-column-count': '2'
		});
		expect(layoutAttributes('scroll')).toMatchObject({ flow: 'scrolled' });
	});
});
