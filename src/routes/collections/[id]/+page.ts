import { loadCollection } from '#lib/social/collectionLoad.ts';
import { rememberCollection } from '#lib/social/collectionCache.ts';
import type { PageLoad } from './$types';

// Коллекция по UUID или slug особой; редиректы, кэш и похожие — см. loadCollection. Подборку
// редакции уже загрузил сервер (+page.server.ts, статика) — берём её как есть, без запроса в API.
// Загруженную запоминаем для вкладки: обсуждение возьмёт её оттуда (collectionCache.ts).
export const load: PageLoad = async (event) => {
	const result = event.data.live
		? await loadCollection(event)
		: { collection: event.data.collection, others: event.data.others };
	rememberCollection(event.params.id, result.collection);
	return result;
};
