// Топы разделов (/films/top, /series/top, /books/top): лучшие по рейтингу — сортировка поиска
// `top_rated` (байесовский рейтинг IMDb: работа с горсткой голосов наверх не выходит). Собираются
// сами, редактор ничего не ведёт; перерисовка — таймером ISR вместе с разделами (server/index.js).
import type { Api } from '#lib/api/client.ts';
import type { SchemaEntityKind } from '#lib/api/generated/catalog.ts';
import { ratingsOf, type Ratings } from './load.ts';
import { SEARCH_MAX_LIMIT, listPage } from './search.ts';
import { slim } from './person-page.ts';
import { getCollectionBySlug, isCollectionDetail } from '#lib/social/collections.ts';

/** Мест в топе раздела. */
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

/**
 * Сколько голосов нужно, чтобы попасть в топ. `top_rated` у работы с малым числом голосов IMDb
 * берёт оценки сайта (catalog_rank_kinds в бэкенде), и новый сериал с парой десяток выходит выше
 * «Аркейна». Фильмы и сериалы — по голосам IMDb, книги (IMDb нет) — по оценкам Кассандры.
 */
export const TOP_MIN_VOTES: Partial<Record<SchemaEntityKind, { imdb?: number; site?: number }>> = {
	movie: { imdb: 25_000 }
};
/** Разделы, где топ — популярные, упорядоченные по IMDb (top_rated бэкенда для них не годится). */
// Книги: порог «3 оценки сайта» не проходила ни одна — топ был пуст, /books/top отдавал 503.
export const TOP_BY_IMDB: readonly SchemaEntityKind[] = ['series', 'book'];

/**
 * Топ, собранный вручную, — подборка редакции (scripts/seed-collections.mjs). Книги: IMDb нет,
 * оценок сайта почти нет, а «популярные» — это новинки, не «лучшие книги всех времён».
 */
export const TOP_COLLECTION: Partial<Record<SchemaEntityKind, string>> = { book: 'top-100-knig' };

/** Ручной топ: работы подборки по порядку, одним запросом. Нет подборки — null (берём автоматический). */
async function curated(api: Api, slug: string, limit: number) {
	try {
		const c = await getCollectionBySlug(api, slug);
		if (!isCollectionDetail(c) || !c.items.length) return null;
		const items = c.items
			.slice(0, limit)
			.map((it) => slim(it.entity as Parameters<typeof slim>[0]));
		return { items, ratings: {} as Ratings };
	} catch {
		return null;
	}
}

/** Сколько выдачи просматриваем, чтобы набрать топ после отсева (по 100 за запрос). */
const TOP_SCAN = 500;

type Hit = Parameters<typeof slim>[0] & {
	imdb_votes?: number | null;
	imdb_rating?: number | null;
	nexus_rating?: { count?: number | null } | null;
};

/** Хватает ли работе голосов для топа. */
export function trusted(kind: SchemaEntityKind, e: Hit): boolean {
	const min = TOP_MIN_VOTES[kind];
	if (min?.imdb && (e.imdb_votes ?? 0) < min.imdb) return false;
	if (min?.site && (e.nexus_rating?.count ?? 0) < min.site) return false;
	// Сериалы и книги: поиск не отдаёт ни голосов, ни (часто) рейтинга IMDb — порога нет, только обложка.
	// Требование рейтинга IMDb давало пустой топ и 503 на /series/top.
	if (TOP_BY_IMDB.includes(kind) && !e.cover_url) return false;
	return true;
}

/** Оценка сериала для порядка: IMDb, иначе средняя Кассандры (та же 10-балльная шкала). */
const score = (e: Hit) =>
	e.imdb_rating ?? (e.nexus_rating as { average?: number | null } | null)?.average ?? 0;

/**
 * Лучшие работы раздела (при желании — одного тега): поля плитки и оценки Кассандры. Выдачу
 * `top_rated` листаем по 100, пока не наберём `limit` работ с достаточным числом голосов.
 */
export async function topList(
	api: Api,
	kind: SchemaEntityKind,
	limit: number,
	tag?: string
): Promise<{ items: ReturnType<typeof slim>[]; ratings: Ratings }> {
	const own = !tag && TOP_COLLECTION[kind];
	if (own) {
		const top = await curated(api, own, limit);
		if (top) return top;
	}
	// У сериалов top_rated сломан: наверху новинки без голосов IMDb, среди первых 500 нет ни одного
	// с 10 тыс. голосов. Берём «в тренде» (известные сериалы) и упорядочиваем по рейтингу IMDb сами.
	const byImdb = TOP_BY_IMDB.includes(kind);
	const picked: Hit[] = [];
	for (
		let offset = 0;
		offset < TOP_SCAN && (byImdb || picked.length < limit);
		offset += SEARCH_MAX_LIMIT
	) {
		const page = await listPage(
			api,
			{ tag },
			{ kind, sort: byImdb ? 'trending' : 'top_rated', limit: SEARCH_MAX_LIMIT, offset }
		);
		picked.push(...(page.items as Hit[]).filter((e) => trusted(kind, e)));
		if (page.items.length < SEARCH_MAX_LIMIT) break;
	}
	const items = // Устойчивая сортировка: без рейтинга — порядок «в тренде» сохраняется.
		(byImdb ? picked.toSorted((a, b) => score(b) - score(a)) : picked).slice(0, limit);
	return { items: items.map(slim), ratings: ratingsOf(items as Parameters<typeof ratingsOf>[0]) };
}
