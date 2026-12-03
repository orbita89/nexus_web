import type { Api } from '#lib/api/client.ts';
import { KINDS } from '#lib/catalog/kinds.ts';

type KindInfo = (typeof KINDS)[number];
import { listPage, SEARCH_MAX_LIMIT } from '#lib/catalog/search.ts';
import { DEFAULT_SORT } from '#lib/catalog/sort.ts';

// Страница тега: список его работ одного или нескольких разделов. Нужна и серверу (статика —
// вкладка по умолчанию), и браузеру (другая вкладка из ?kind=).

/** Вкладка по умолчанию: первый раздел, где у тега есть работы (сезоны — это сериалы). */
export function defaultKinds(byKind: Partial<Record<string, number>>): KindInfo[] {
	const first = KINDS.find(
		(k) => (byKind[k.kind] ?? 0) > 0 || (k.kind === 'series' && (byKind.season ?? 0) > 0)
	);
	return first ? [first] : [];
}

/** Работ тега в статике и в одной догрузке: дальше — «Показать ещё». Раньше в HTML уходили все
 *  работы тега (до 1000 плиток со всеми полями) — у «Драмы» это сотни килобайт. */
export const TAG_PAGE = 48;

/** Порция работ тега в разделах kinds: с offset, limit штук (не больше SEARCH_MAX_LIMIT). */
export function tagChunk(
	api: Api,
	slug: string,
	kinds: readonly KindInfo[],
	offset = 0,
	limit = TAG_PAGE
) {
	return listPage(
		api,
		{ tag: slug },
		{
			kind: kinds.map((k) => k.kind),
			sort: DEFAULT_SORT,
			limit: Math.min(limit, SEARCH_MAX_LIMIT),
			offset
		}
	);
}
