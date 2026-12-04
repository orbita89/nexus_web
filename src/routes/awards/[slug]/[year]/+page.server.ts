import { error } from '@sveltejs/kit';
import { publicApi } from '#lib/api/client.ts';
import { unwrap } from '#lib/api/errors.ts';
import { orError, ratingsFor } from '#lib/catalog/load.ts';
import { slim } from '#lib/catalog/person-page.ts';
import type { PageServerLoad } from './$types';

// Церемония — статика, как карточка (+page.server.ts: при переходе по ссылке — __data.json с
// диска, без запроса в API). Правка в админке присылает сигнал на перерисовку.
export const prerender = 'auto';

export const load: PageServerLoad = async ({ fetch, url, params }) => {
	// Год в адресе — четыре цифры: кривой не уходит в API (там он int и дал бы 400).
	if (!/^\d{4}$/.test(params.year)) error(404, 'Такой церемонии нет.');
	const api = publicApi(fetch, url);
	const edition = await orError(
		unwrap(
			api.catalog.GET('/api/v1/catalog/awards/{slug}/{year}', {
				params: { path: { slug: params.slug, year: Number(params.year) } }
			})
		),
		'Такой церемонии в каталоге нет.'
	);
	// Оценки — как в сетке каталога: один пакетный запрос, сначала победители.
	const works = edition.categories.flatMap((c) =>
		c.nominations.toSorted((a, b) => Number(b.won) - Number(a.won)).flatMap((n) => n.entity ?? [])
	);
	const ratings = await ratingsFor(api, works);
	// В статику — только поля плиток: у работы без IMDb, оригинала и статуса, у человека — имя,
	// фото и ссылка (биография, даты и пр. на церемонии не рисуются).
	const categories = edition.categories.map((c) => ({
		...c,
		nominations: c.nominations.map((n) => ({
			...n,
			entity: n.entity ? (slim(n.entity) as typeof n.entity) : n.entity,
			person: n.person
				? ({
						slug: n.person.slug,
						full_name: n.person.full_name,
						photo_url: n.person.photo_url ?? null
					} as typeof n.person)
				: n.person
		}))
	}));
	return { edition: { ...edition, categories }, ratings };
};
