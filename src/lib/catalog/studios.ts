// Студии: страница /studios/{slug} (GET /studios/{slug}) и её фильмы — тот же список, что в
// каталоге: Tantivy с фильтром `studio_slug`.
import type { Api } from '#lib/api/client.ts';
import { unwrap } from '#lib/api/errors.ts';
import type { SchemaEntityKind, SchemaStudioHit } from '#lib/api/generated/catalog.ts';
import { listPage } from './search.ts';
import type { ListSort } from './sort.ts';
import { PAGE_SIZE } from './url.ts';

export const studioHref = (slug: string) => `/studios/${slug}`;

/** Порция фильмов студии — для load страницы и для «Показать ещё» и сортировки в браузере. */
export function studioFilms(
	api: Api,
	slug: string,
	sort: ListSort,
	offset: number,
	limit = PAGE_SIZE
) {
	return listPage(api, {}, { studioSlug: slug, sort, limit, offset });
}

/** Флаг страны из ISO 3166-1 alpha-2: US → 🇺🇸. Не две латинские буквы — пусто. */
export function countryFlag(code: string): string {
	const upper = code.toUpperCase();
	if (!/^[A-Z]{2}$/.test(upper)) return '';
	return String.fromCodePoint(...[...upper].map((c) => 0x1f1e6 + c.charCodeAt(0) - 65));
}

/** Подпись ссылки на сайт: https://www.warnerbros.com/ → warnerbros.com; не адрес — null. */
export function homepageLabel(href: string): string | null {
	try {
		const url = new URL(href);
		if (url.protocol !== 'https:' && url.protocol !== 'http:') return null;
		const path = url.pathname.replace(/\/+$/, '');
		return url.hostname.replace(/^www\./, '') + path;
	} catch {
		return null;
	}
}

// Список студий (/studios, главная): справочника-страницы у бэкенда нет — это подсказки фасета
// GET /search/studios (Tantivy, в БД не ходит): без q — самые крупные, с q — по названию с
// опечатками; не больше 50.
export const STUDIOS_MAX = 50;

/** Разделы, у которых есть студии (у книг — издательства, это другой справочник). */
export const STUDIO_KINDS = [
	{ value: undefined, title: 'Все' },
	{ value: 'movie', title: 'Фильмы' },
	{ value: 'series', title: 'Сериалы' },
	{ value: 'game', title: 'Игры' }
] as const satisfies readonly { value: SchemaEntityKind | undefined; title: string }[];

export type StudioKind = (typeof STUDIO_KINDS)[number]['value'];

/** Студии со slug (без него не на что сослаться); без запроса — с логотипом вперёд. */
export async function listStudios(
	api: Api,
	query: { q?: string; kind?: StudioKind; limit?: number } = {}
): Promise<(SchemaStudioHit & { slug: string })[]> {
	const { q, kind, limit = STUDIOS_MAX } = query;
	const hits = await unwrap(
		api.catalog.GET('/api/v1/catalog/search/studios', {
			params: { query: { q: q || undefined, kind, limit } }
		})
	);
	const linked = hits.filter((s): s is SchemaStudioHit & { slug: string } => !!s.slug);
	return q ? linked : linked.toSorted((a, b) => Number(!!b.logo_url) - Number(!!a.logo_url));
}
