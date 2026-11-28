import { publicApi } from '#lib/api/client.ts';
import { orError } from '#lib/catalog/load.ts';
import { collectionsPage } from '#lib/social/collections.ts';
import type { PageServerLoad } from './$types';

// /collections/all — статика: первая страница новых коллекций пользователей (подборки редакции —
// /collections). collections/al/all.html.br и …/all/__data.json.br на диске (server/isr.js), отдаёт nginx. Новые коллекции пользователей
// появляются в ней раз в ISR_COLLECTIONS_REFRESH_SEC (15 минут) — перерисовка по таймеру Node.
// Поиск (?q) и страницы (?offset) — в браузере: nginx отдаёт файл без учёта query.
export const prerender = 'auto';

export const load: PageServerLoad = async ({ fetch, url }) => ({
	collections: await orError(collectionsPage(publicApi(fetch, url)))
});
