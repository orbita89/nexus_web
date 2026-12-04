import { publicApi } from '#lib/api/client.ts';
import { orError } from '#lib/catalog/load.ts';
import { directoryTag, listTags } from '#lib/catalog/tags.ts';
import type { PageServerLoad } from './$types';

// /genres — статика (как /awards): весь справочник одним списком, genres.html.br и __data.json.br на
// диске (server/isr.js), отдаёт nginx. Справочник меняют раз в неделю — перерисовка с группой
// «Теги» в админке. Вкладка раздела (?kind) — в браузере: у каждого тега есть by_kind, и список
// раздела отбирается без запроса. url не читаем: смена ?kind не перезапускает load.
export const prerender = 'auto';

export const load: PageServerLoad = async ({ fetch, url }) => ({
	tags: (await orError(listTags(publicApi(fetch, url))))
		.filter((t) => t.kind === 'genre')
		.map(directoryTag)
});
