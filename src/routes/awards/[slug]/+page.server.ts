import { publicApi } from '#lib/api/client.ts';
import { unwrap } from '#lib/api/errors.ts';
import { AWARD_EDITIONS_SHOWN, tileEdition } from '#lib/catalog/awards.ts';
import { orError } from '#lib/catalog/load.ts';
import type { PageServerLoad } from './$types';

// Страница премии — такая же статика, как карточка произведения (+page.server.ts: при переходе
// по ссылке браузер берёт готовый __data.json с диска, а не ходит в API). Меняется только из админки,
// бэкенд шлёт сигнал на перерисовку. 'auto', а не true: премия, заведённая после сборки,
// должна открываться сразу.
export const prerender = 'auto';

export const load: PageServerLoad = async ({ fetch, url, params }) => {
	const award = await orError(
		unwrap(
			publicApi(fetch, url).catalog.GET('/api/v1/catalog/awards/{slug}', {
				params: { path: { slug: params.slug } }
			})
		),
		'Такой премии в каталоге нет.'
	);
	// В статику — последние AWARD_EDITIONS_SHOWN церемоний, у победителей только поля плитки
	// (у «Оскара» 99 лет с IMDb и статусами — ~200 КБ данных). Остальные — «Показать ещё».
	return {
		award: {
			...award,
			editions: award.editions.slice(0, AWARD_EDITIONS_SHOWN).map(tileEdition)
		}
	};
};
