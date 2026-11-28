import { publicApi } from '#lib/api/client.ts';
import { awardsList } from '#lib/catalog/awards.ts';
import { orError } from '#lib/catalog/load.ts';
import type { PageServerLoad } from './$types';

// /awards — статика: все премии, первая страница. awards.html.br и awards/__data.json.br на диске
// (server/isr.js), отдаёт nginx; перерисовка — с премиями (группа «Премии» в админке, правки
// премий в бэкенде). Вкладка (?kind), поиск (?q) и страницы (?offset) — в браузере: nginx отдаёт
// файл без учёта query. orError: сбой API не попадёт в статику ошибкой страницы.
export const prerender = 'auto';

export const load: PageServerLoad = async ({ fetch, url }) => ({
	list: await orError(awardsList(publicApi(fetch, url)))
});
