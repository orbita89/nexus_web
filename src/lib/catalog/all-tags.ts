import type { SchemaTagWithCount } from '#lib/api/generated/catalog.ts';
import { unwrap } from '#lib/api/errors.ts';
import { guestApi } from '#lib/auth/session.svelte.ts';

// Все теги (жанры и темы) — для фильтра раздела каталога. Раньше лежали в статике каждого раздела:
// ~760 тегов, 117 КБ из 137 КБ данных /films (31 из 37 КБ после сжатия), хотя без фильтра они не
// нужны вовсе. Теперь — один запрос из браузера, когда понадобились (выбран тег, открыт выбор
// тегов), и один на вкладку: ответ общий для всех разделов.

/** Поля, которые нужны фильтру: название, вкладка (жанр/тема) и счётчик. */
export type FilterTag = Pick<SchemaTagWithCount, 'slug' | 'name' | 'kind' | 'entities_count'>;

let loading: Promise<FilterTag[]> | null = null;

export function allTags(): Promise<FilterTag[]> {
	loading ??= unwrap(guestApi.catalog.GET('/api/v1/catalog/tags'))
		.then((tags) =>
			tags
				.map(({ slug, name, kind, entities_count }) => ({ slug, name, kind, entities_count }))
				.toSorted((a, b) => a.name.localeCompare(b.name, 'ru'))
		)
		.catch(() => {
			loading = null; // сбой — следующий запрос попробует снова
			return [];
		});
	return loading;
}
