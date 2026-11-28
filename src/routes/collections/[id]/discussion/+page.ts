import { cachedCollection } from '#lib/social/collectionCache.ts';
import { loadCollection } from '#lib/social/collectionLoad.ts';
import type { PageLoad } from './$types';

// Обсуждение коллекции — живое (статики нет: от коллекции тут только заголовок, автор и
// «закрыто ли»). Пришли со страницы коллекции — она уже в памяти вкладки, запроса нет; по прямой
// ссылке — один запрос коллекции. Комментарии грузятся в браузере; похожие обсуждению не нужны.
export const load: PageLoad = async (event) => {
	const known = cachedCollection(event.params.id);
	if (known) return { collection: known, others: [] };
	return loadCollection(event, {
		suffix: '/discussion',
		others: false,
		cacheControl: 'public, max-age=0, s-maxage=60, stale-while-revalidate=300'
	});
};
