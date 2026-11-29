// Выдача раздела каталога (/films, /series, …): одна функция для статики (+page.server.ts — вид
// без фильтров) и для браузера (фильтры, порядок, поиск, возврат с карточки — после открытия
// страницы). Оценки — из строк поиска (nexus_rating), отдельного запроса оценок нет.
import { publicApi } from '#lib/api/client.ts';
import { unwrap } from '#lib/api/errors.ts';
import type { SchemaTagWithCount } from '#lib/api/generated/catalog.ts';
import { readFilters, readMode } from '#lib/catalog/filters.ts';
import { kindBySlug } from '#lib/catalog/kinds.ts';
import { ratingsOf, settle } from '#lib/catalog/load.ts';
import { archiveMovies, personName, sectionPage } from '#lib/catalog/search.ts';
import { shown, shownUrl } from '#lib/catalog/shown.ts';
import { PAGE_SIZE, feedKey, readOffset, shownSize } from '#lib/catalog/url.ts';

/**
 * /films?q=дюна&studio=…&person=…&role=actor&tag=…&year=2014&archive=1&sort=new&offset=24 —
 * всё состояние выдачи в адресе (filters.ts). Текст, студия, человек — поиск Tantivy; без них —
 * обычный список. Архив (archive=1) здесь не читаем — его догружает страница (archive.svelte.ts),
 * чтобы переключатель не перезапрашивал выдачу сайта.
 */
export async function loadSection(
	fetch: typeof globalThis.fetch,
	url: URL,
	kindSlug: string,
	/** Уже известное со статики (браузер при фильтрах): теги и размер архива не перезапрашиваем. */
	known?: { tags: SchemaTagWithCount[]; archiveSize: number | null }
) {
	const kind = kindBySlug(kindSlug)!;
	const filters = readFilters(url);
	const mode = readMode(url, filters, kind.kind);
	const offset = readOffset(url);
	const api = publicApi(fetch, url);

	// Назад с карточки: вкладка помнит, что выдача уже показывала, — не запрашиваем это снова.
	const here = shownUrl(url);
	const want = shownSize(here);
	const was = want > PAGE_SIZE ? shown(feedKey(here)) : null;
	const ready = was && was.items.length >= want ? was : null;

	const [results, tags, person, archiveSize] = await Promise.all([
		ready
			? { data: { items: ready.items, total: ready.total, offset }, error: null }
			: settle(sectionPage(api, kind.kind, filters, mode, offset, want)),
		known
			? { data: known.tags, error: null }
			: settle(unwrap(api.catalog.GET('/api/v1/catalog/tags'))),
		personName(api, filters.person),
		// Размер архива — для подписи «ещё N в архиве»; меняется только при пересборке архива.
		known ? known.archiveSize : kind.kind === 'movie' ? archiveMovies(fetch, url.origin) : null
	]);
	return {
		kind,
		filters,
		mode,
		ratings: ready ? ready.ratings : ratingsOf(results.data?.items ?? []),
		list: results,
		personName: person,
		archiveSize,
		tags: (tags.data ?? []).toSorted((a, b) => a.name.localeCompare(b.name, 'ru'))
	};
}

export type SectionData = Awaited<ReturnType<typeof loadSection>>;
