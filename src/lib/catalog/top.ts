// Топы разделов (/films/top, /series/top, /books/top): лучшие по рейтингу — сортировка поиска
// `top_rated` (байесовский рейтинг IMDb: работа с горсткой голосов наверх не выходит). Собираются
// сами, редактор ничего не ведёт; перерисовка — таймером ISR вместе с разделами (server/index.js).
import type { Api } from '#lib/api/client.ts';
import type { SchemaEntityKind } from '#lib/api/generated/catalog.ts';
import { ratingsOf, type Ratings } from './load.ts';
import { listPage } from './search.ts';
import { slim } from './person-page.ts';

/** Мест в топе раздела. Поиск отдаёт до 100 за запрос — один запрос. */
export const TOP_SIZE = 100;
/** Мест в топе аниме (блок над топом фильмов и сериалов). */
export const ANIME_TOP_SIZE = 10;
/** Жанр «Аниме» (миграция catalog_anime_genre). */
export const ANIME_TAG = 'anime';

/** Разделы, у которых есть топ, — `top_rated` осмыслен там, где у работ есть рейтинг IMDb. */
export const TOP_KINDS: readonly SchemaEntityKind[] = ['movie', 'series', 'book'];
/** Разделы с блоком «Топ-10 аниме». */
export const ANIME_KINDS: readonly SchemaEntityKind[] = ['movie', 'series'];

export const hasTop = (kind: SchemaEntityKind) => TOP_KINDS.includes(kind);

/** Лучшие работы раздела (при желании — одного тега): поля плитки и оценки Кассандры. */
export async function topList(
	api: Api,
	kind: SchemaEntityKind,
	limit: number,
	tag?: string
): Promise<{ items: ReturnType<typeof slim>[]; ratings: Ratings }> {
	const page = await listPage(api, { tag }, { kind, sort: 'top_rated', limit });
	return { items: page.items.map(slim), ratings: ratingsOf(page.items) };
}
