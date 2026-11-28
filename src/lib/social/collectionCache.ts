// Подборки, уже загруженные в этой вкладке: обсуждение (/collections/{id}/discussion) берёт
// коллекцию отсюда и не спрашивает API — от неё там только заголовок, автор и «закрыто ли».
// Кладёт её страница коллекции (+page.ts: и при открытии со статики, и при переходе). Ключ — то,
// что в адресе: slug подборки редакции или UUID. Только в браузере, только на время вкладки.
import { browser } from '$app/env';
import type { SchemaCollectionDetail } from '#lib/api/generated/social.ts';

/** Хватает с запасом: держим только последние открытые. */
const MAX = 20;
const seen = new Map<string, SchemaCollectionDetail>();

export function rememberCollection(key: string, collection: SchemaCollectionDetail | null) {
	if (!browser || !collection) return;
	seen.delete(key);
	seen.set(key, collection);
	if (seen.size > MAX) seen.delete(seen.keys().next().value!);
}

export function cachedCollection(key: string): SchemaCollectionDetail | null {
	return (browser && seen.get(key)) || null;
}
