import { publicApi } from '#lib/api/client.ts';
import { orError } from '#lib/catalog/load.ts';
import { getFeaturedCollections } from '#lib/social/collections.ts';
import type { PageServerLoad } from './$types';

// /collections — главная раздела: все подборки редакции в порядке API; коллекции пользователей —
// /collections/all. Статика: перерисовывается
// вместе с подборками (сигнал бэкенда, группа «Подборки» в админке). orError: сбой API не попадёт
// в статику ошибкой на странице.
export const prerender = 'auto';

export const load: PageServerLoad = async ({ fetch, url }) => ({
	featured: {
		data: await orError(getFeaturedCollections(publicApi(fetch, url))),
		error: null as string | null
	}
});
