// Старая главная (v1) — свой загрузчик с полными ответами API: новая главная (../+page.server.ts)
// отдаёт только поля, которые рисует сама, а v1 читает больше (описания каналов, ошибки выдачи).
import { publicApi } from '#lib/api/client.ts';
import { unwrap } from '#lib/api/errors.ts';
import type { SchemaEntityKind } from '#lib/api/generated/catalog.ts';
import { listStudios } from '#lib/catalog/studios.ts';
import { KINDS } from '#lib/catalog/kinds.ts';
import { ratingsOf, settle } from '#lib/catalog/load.ts';
import { archiveMovies, listPage } from '#lib/catalog/search.ts';
import { DEFAULT_SORT } from '#lib/catalog/sort.ts';
import { listTags, type TagEntry } from '#lib/catalog/tags.ts';
import { collectionsPage, getFeaturedCollections } from '#lib/social/collections.ts';
import type { PageServerLoad } from './$types';

const STRIP_SIZE = 12;
/** Людей в ленте: круглые портреты мельче постеров, их влезает больше. */
const PEOPLE_SIZE = 30;
/** Каналов: четыре штуки — две строки по две, показывают, что в чате живут. */
const ROOMS_SIZE = 4;
/** Студий на главной: самые крупные по числу работ, ровно два ряда по шесть. */
const STUDIOS_SIZE = 12;
/** Жанров в блоке: по два на раздел — ровно две строки плиток по четыре. */
const GENRES_PER_KIND = 2;
/** Тем в блоке: по пятьдесят на раздел, чтобы блок не пустовал, но и не разрастался. */
const THEMES_PER_KIND = 50;

/**
 * Жанры для плиток: по очереди разделами, самые крупные в своём разделе. Тег, уже взятый другим
 * разделом, пропускаем — иначе «Драма» занимает две плитки подряд с одним и тем же описанием.
 */
function takenGenres(all: TagEntry[]) {
	const used = new Set<string>();
	return KINDS.flatMap((k) => {
		const picked: { tag: TagEntry; kind: SchemaEntityKind }[] = [];
		for (const tag of all
			.filter((t) => t.kind === 'genre' && (t.by_kind?.[k.kind] ?? 0) > 0)
			.toSorted((a, b) => (b.by_kind?.[k.kind] ?? 0) - (a.by_kind?.[k.kind] ?? 0))) {
			if (picked.length === GENRES_PER_KIND) break;
			if (used.has(tag.slug)) continue;
			used.add(tag.slug);
			picked.push({ tag, kind: k.kind });
		}
		return picked;
	});
}

// Серверный загрузчик: главная — статика (ISR, server/isr.js). При переходе по ссылке
// («КАССАНДРА» в шапке) браузер берёт готовый __data.json с диска, а не ходит в API сам — с
// универсальным +page.ts это было бы десять запросов (выдачи, теги, подборки, люди, чат).
export const load: PageServerLoad = async ({ fetch, url }) => {
	const api = publicApi(fetch, url);
	const [sections, tags, featured, people, archive, rooms, publicCollections, studios] =
		await Promise.all([
			Promise.all(
				KINDS.map(async (k) => ({
					...k,
					result: await settle(
						listPage(
							api,
							{},
							{
								kind: k.kind,
								sort: k.kind === 'painting' ? 'top_rated' : DEFAULT_SORT,
								limit: STRIP_SIZE
							}
						)
					)
				}))
			),
			settle(listTags(api)),
			settle(getFeaturedCollections(api)),
			settle(
				unwrap(
					api.catalog.GET('/api/v1/catalog/search/people', {
						params: { query: { limit: PEOPLE_SIZE } }
					})
				)
			),
			// Сколько фильмов в холодном архиве: их на порядок больше, чем на сайте, и в строке под
			// поиском это главная цифра. Архив лежит отдельно (Tantivy), недоступен — просто молчим.
			archiveMovies(fetch, url.origin),
			// Форум ещё не доделан, а каналы работают — на главной показываем живые комнаты:
			// порядок «active» ставит вперёд те, где писали за сутки.
			settle(
				unwrap(
					api.social.GET('/api/v1/social/chat/rooms', {
						params: { query: { sort: 'active', limit: ROOMS_SIZE } }
					})
				)
			),
			// Новые публичные коллекции — добивка к подборкам редакции, если их мало.
			settle(collectionsPage(api)),
			// Студии — самые крупные, с логотипом вперёд (подсказки фасета, в БД не ходит).
			settle(listStudios(api, { limit: STUDIOS_SIZE * 2 }))
		]);
	// Оценки всех полос — из строк выдачи поиска (nexus_rating), без запроса.
	const ratings = ratingsOf(sections.flatMap((s) => s.result.data?.items ?? []));
	const all: TagEntry[] = tags.data ?? [];
	return {
		sections,
		// Сколько всего в каталоге: сумма total по разделам — цифра под поиском.
		total: sections.reduce((sum, s) => sum + (s.result.data?.total ?? 0), 0),
		archive,
		people: people.data?.items ?? [],
		rooms: rooms.data?.items ?? [],
		// Подборки редакции — порядок как пришёл; ошибка или пусто — блок скрыт.
		featured: featured.data ?? [],
		publicCollections: publicCollections.data?.items ?? [],
		studios: (studios.data ?? []).slice(0, STUDIOS_SIZE),
		ratings,
		// Жанры — по два на раздел, иначе блок целиком занимают фильмы: у них тегов на порядок
		// больше, и «Драма» с «Комедией» вытесняют и книги, и картины. Жанр берём только раз:
		// «Драма» есть и в фильмах, и в сериалах — две одинаковые плитки читались как сбой.
		genres: takenGenres(all),
		// Темы — всё, что не жанр: чипами и без чисел. Набираем так же по разделам: по общему
		// счётчику весь блок заняли бы стили живописи — у фильмов таких меток почти нет.
		themes: [
			...new Map(
				KINDS.flatMap((k) =>
					all
						.filter((t) => t.kind === 'tag' && (t.by_kind?.[k.kind] ?? 0) > 0)
						.toSorted((a, b) => (b.by_kind?.[k.kind] ?? 0) - (a.by_kind?.[k.kind] ?? 0))
						.slice(0, THEMES_PER_KIND)
				).map((t) => [t.slug, t])
			).values()
		]
	};
};
