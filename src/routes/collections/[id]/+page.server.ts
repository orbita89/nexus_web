import { loadCollection } from '#lib/social/collectionLoad.ts';
import { isUuid } from '#lib/social/slug.ts';
import type { PageServerLoad } from './$types';

// Подборка редакции (/collections/{slug}) — статика, как карточка: данные грузит сервер, они
// попадают в __data.json на диске (server/isr.js), и переход по ссылке не ходит в API.
// Перерисовка — по сигналу бэкенда (правка подборки админом) и из админки (группа «Подборки»);
// счётчики лайков и комментариев обновляются вместе с ней.
//
// Коллекции пользователей (/collections/{uuid}) — живые: здесь ничего, грузит +page.ts (в браузере
// — от имени пользователя, приватные тоже).
export const prerender = 'auto';

export const load: PageServerLoad = async (event) =>
	isUuid(event.params.id)
		? { collection: null, others: [], live: true }
		: {
				...(await loadCollection(event)),
				live: false
			};
