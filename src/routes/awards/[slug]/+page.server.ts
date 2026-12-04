import { publicApi } from '#lib/api/client.ts';
import { unwrap } from '#lib/api/errors.ts';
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
	// В статику — только то, что рисуют плитки годов: у победителей четыре постера (название,
	// тип, обложка), без IMDb, оригинальных названий и статусов (~200 КБ данных у «Оскара»).
	return {
		award: {
			...award,
			editions: award.editions.map((e) => ({
				...e,
				top: e.top.slice(0, 4).map((t) => ({
					slug: t.slug,
					kind: t.kind,
					title: t.title,
					cover_url: t.cover_url ?? null
				}))
			}))
		}
	};
};
