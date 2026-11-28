import { loadCollection } from '#lib/social/collectionLoad.ts';
import { isUuid } from '#lib/social/slug.ts';
import type { PageServerLoad } from './$types';

// У подборки редакции (/collections/{slug}/similar) — статика, как сама подборка: данные грузит
// сервер, переход по ссылке берёт __data.json с диска (server/isr.js), без запросов в API.
// Коллекции пользователей (/collections/{uuid}/similar) — живые: здесь ничего, грузит +page.ts.
export const prerender = 'auto';

export const load: PageServerLoad = async (event) =>
	isUuid(event.params.id)
		? { collection: null, others: [], live: true }
		: { ...(await loadCollection(event, { suffix: '/similar' })), live: false };
