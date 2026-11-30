// Фильтры раздела каталога (/films): всё состояние — в адресе, чтобы ссылкой можно было
// поделиться.
//
//   /films?q=дюна&studio=Warner%20Bros.%20Pictures&person=christopher-nolan&role=director
//         &tag=drama&year_from=2000&year_to=2010&archive=1&sort=new
//
// Выдача всегда из Tantivy (GET /search): быстро и без PostgreSQL. С текстом — по
// релевантности, без него — «Рекомендуемые». Жанр — тоже тег (kind = genre): фильтр один, `tag`. Год — либо ровно (`year`), либо период
// (`year_from` / `year_to`, можно одну границу). Архив — фильмы GET /archive/search за фильмами
// сайта в той же выдаче, только по названию (без названия и фильтров — весь архив); выключен по
// умолчанию, включённый — archive=1. Его читает страница (readArchive), не load: переключатель не
// перезапрашивает выдачу сайта.
import type { SchemaEntityKind, SchemaSearchSort } from '#lib/api/generated/catalog.ts';
import { DEFAULT_SORT, LIST_SORTS } from './sort.ts';
import { readText, readYear, type UrlLike } from './url.ts';

/** Роли для фильтра «Человек»; пустая — любая. */
export const PERSON_ROLES = [
	{ value: '', title: 'Любая роль' },
	{ value: 'actor', title: 'Актёр' },
	{ value: 'director', title: 'Режиссёр' },
	{ value: 'writer', title: 'Сценарист' },
	{ value: 'producer', title: 'Продюсер' },
	{ value: 'composer', title: 'Композитор' },
	{ value: 'cinematographer', title: 'Оператор' },
	{ value: 'editor', title: 'Монтажёр' },
	{ value: 'author', title: 'Автор' },
	{ value: 'translator', title: 'Переводчик' },
	{ value: 'illustrator', title: 'Иллюстратор' },
	{ value: 'artist', title: 'Художник' }
] as const;

export type PersonRole = (typeof PERSON_ROLES)[number]['value'];

/**
 * Набор фильтров раздела: он свой у каждого типа. У книг нет студии (её место — издательство), у
 * игр нет титров, а роль по умолчанию у фильма и книги разная: «Актёр» против «Автора».
 */
export interface FilterSet {
	/** Роли в выпадающем списке; пустой список — поля «Человек» в разделе нет. */
	roles: readonly PersonRole[];
	/** Роль, выбранная заранее: по ней ищут чаще всего. Пустая — любая. */
	defaultRole: PersonRole;
	/** Подсказка в поле «Человек»: кого тут обычно ищут. */
	personPlaceholder: string;
	/** Студия производства (`metadata.studios`, страница студии). */
	studio: boolean;
	/** Издатель: издательство книги, издатель или разработчик игры. `null` — поля нет. */
	publisherLabel: string | null;
	/** Музей или собрание картины. */
	museum: boolean;
	/** Страна производства: есть у фильмов и сериалов (`metadata.countries`). */
	country: boolean;
	/** «Архив» — холодный архив фильмов. */
	archive: boolean;
}

const FILM_ROLES = [
	'actor',
	'director',
	'writer',
	'producer',
	'composer',
	'cinematographer',
	'editor'
] as const satisfies readonly PersonRole[];

// Сезона здесь нет: своей выдачи у него не будет, и фильтровать в ней нечего.
const SETS: Record<Exclude<SchemaEntityKind, 'season'>, FilterSet> = {
	movie: {
		roles: FILM_ROLES,
		defaultRole: 'actor',
		personPlaceholder: 'Актёр, режиссёр…',
		studio: true,
		publisherLabel: null,
		museum: false,
		country: true,
		archive: true
	},
	series: {
		roles: FILM_ROLES,
		defaultRole: 'actor',
		personPlaceholder: 'Актёр, режиссёр…',
		studio: true,
		publisherLabel: null,
		museum: false,
		country: true,
		archive: false
	},
	book: {
		roles: ['author', 'translator', 'illustrator'],
		defaultRole: 'author',
		personPlaceholder: 'Автор, переводчик…',
		studio: false,
		publisherLabel: 'Издательство',
		museum: false,
		country: false,
		archive: false
	},
	game: {
		// Титров у игр нет, поэтому нет и поля «Человек»; студию заменяют издатель и разработчик.
		roles: [],
		defaultRole: '',
		personPlaceholder: '',
		studio: false,
		publisherLabel: 'Издатель или разработчик',
		museum: false,
		country: false,
		archive: false
	},
	painting: {
		// У картины один человек — художник, а вместо студии музей, где она висит.
		roles: ['artist'],
		defaultRole: 'artist',
		personPlaceholder: 'Художник…',
		studio: false,
		publisherLabel: null,
		museum: true,
		country: false,
		archive: false
	}
};

/** Общая страница поиска (`/search`): раздел не выбран — показываем всё и без умолчаний. */
const ALL: FilterSet = {
	roles: [...FILM_ROLES, 'author', 'translator', 'illustrator', 'artist'],
	defaultRole: '',
	personPlaceholder: 'Актёр, режиссёр, автор…',
	studio: true,
	publisherLabel: 'Издатель',
	museum: true,
	country: true,
	archive: true
};

/** Набор фильтров раздела; без раздела (общий поиск) — все поля. */
export function filterSet(kind?: SchemaEntityKind): FilterSet {
	return kind && kind !== 'season' ? SETS[kind] : ALL;
}

/** Роли выпадающего списка раздела: первой всегда «Любая роль». */
export function roleOptions(set: FilterSet) {
	return PERSON_ROLES.filter((r) => !r.value || set.roles.includes(r.value));
}

/** Порядок поиска: «по релевантности» — когда sort не передан. */
export type SearchSort = SchemaSearchSort | 'relevance';

/** С текстом в запросе — ещё «По релевантности» (по умолчанию). */
export const SEARCH_SORTS: readonly { value: SearchSort; title: string }[] = [
	{ value: 'relevance', title: 'По релевантности' },
	...LIST_SORTS
];

export interface CatalogFilters {
	q?: string;
	/** Slug тега или жанра. */
	tag?: string;
	/** Ровно этот год; с периодом не бывает. */
	year?: number;
	yearFrom?: number;
	yearTo?: number;
	/** Точное название студии (из подсказок GET /search/studios). */
	studio?: string;
	/** Точное название издателя: издательство книги, издатель или разработчик игры. */
	publisher?: string;
	/** Точное название музея или собрания картины. */
	museum?: string;
	/** Страна производства, код ISO 3166-1 alpha-2 («US»): ссылка со строки «Страна» в карточке. */
	country?: string;
	/** Slug человека. */
	person?: string;
	/** Роль человека; без person не используется. */
	role?: string;
	/** Slug премии: работы с её наградой или номинацией. */
	award?: string;
	/** Год церемонии; без award не используется. */
	awardYear?: number;
	/** Только с полученной наградой (не номинацией). */
	awarded?: boolean;
	/** Только книги с обложкой (`cover=1`): фильтр книжного поиска. */
	hasCover?: boolean;
	/**
	 * Вид текста книги (`book_form`): `book,collection` или `all`. Пусто — умолчание раздела, параметр
	 * не передаём: бэкенд отдаёт только книги.
	 */
	bookForm?: string;
}

/** Виды текста в разделе книг, по порядку переключателя. */
export const BOOK_FORMS = [
	{ value: 'book', title: 'Книги' },
	{ value: 'collection', title: 'Сборники' },
	{ value: 'article', title: 'Статьи' },
	{ value: 'document', title: 'Документы' },
	{ value: 'all', title: 'Все' }
] as const;

export type BookForm = (typeof BOOK_FORMS)[number]['value'];

/**
 * ?book_form= в нормальный вид: известные значения через запятую, в порядке переключателя; `all`
 * поглощает остальные. Только «Книги» — умолчание, его в адрес не пишем.
 */
export function normalizeBookForm(raw: string | null | undefined): string | undefined {
	const set = new Set((raw ?? '').split(',').map((v) => v.trim()));
	if (set.has('all')) return 'all';
	const forms = BOOK_FORMS.map((f) => f.value).filter((v) => set.has(v));
	return forms.length && !(forms.length === 1 && forms[0] === 'book') ? forms.join(',') : undefined;
}

/**
 * Выбранные виды для переключателя и запроса. У автора (person) по умолчанию «Все»: у кого только
 * статьи, тот иначе получил бы пустую выдачу.
 */
export function bookForms(f: Pick<CatalogFilters, 'bookForm' | 'person'>): BookForm[] {
	const value = f.bookForm ?? (f.person ? 'all' : 'book');
	return value.split(',') as BookForm[];
}

/**
 * Значение book_form после щелчка по виду: «Все» — только оно; вид — добавить или убрать (последний
 * не убирается). null — умолчание, параметр из адреса убираем.
 */
export function toggleBookForm(
	f: Pick<CatalogFilters, 'bookForm' | 'person'>,
	form: BookForm
): string | null {
	const current = bookForms(f).filter((v) => v !== 'all');
	let next: string[];
	if (form === 'all') next = ['all'];
	else if (current.includes(form))
		next = current.length > 1 ? current.filter((v) => v !== form) : current;
	else next = [...current, form];
	const value = normalizeBookForm(next.join(',')) ?? 'book';
	const fallback = f.person ? 'all' : 'book';
	return value === fallback ? null : value;
}

export function readFilters(url: UrlLike): CatalogFilters {
	const person = readText(url, 'person');
	const award = readText(url, 'award');
	const role = readText(url, 'role');
	const yearFrom = readYear(url, 'year_from');
	const yearTo = readYear(url, 'year_to');
	const range = yearFrom !== undefined || yearTo !== undefined;
	return {
		q: readText(url, 'q'),
		tag: readText(url, 'tag'),
		// Период важнее: вместе бэкенд ответил бы 400.
		year: range ? undefined : readYear(url),
		yearFrom,
		yearTo,
		studio: readText(url, 'studio'),
		publisher: readText(url, 'publisher'),
		museum: readText(url, 'museum'),
		// Код страны — две латинские буквы; мусор не отправляем, иначе бэкенд ответит 400.
		country: /^[A-Za-z]{2}$/.test(readText(url, 'country') ?? '')
			? readText(url, 'country')!.toUpperCase()
			: undefined,
		person,
		role: person && PERSON_ROLES.some((r) => r.value === role) ? role : undefined,
		award,
		awardYear: award ? readYear(url, 'award_year') : undefined,
		awarded: url.searchParams.get('awarded') === '1' || undefined,
		hasCover: url.searchParams.get('cover') === '1' || undefined,
		// Явное «Книги» у автора тоже значимо: там умолчание — «Все».
		bookForm:
			person && url.searchParams.get('book_form') === 'book'
				? 'book'
				: normalizeBookForm(url.searchParams.get('book_form'))
	};
}

/**
 * «Архив» (archive=1): фильмы архива за фильмами сайта. По умолчанию выключен. Только для
 * страницы, не для load: иначе переключатель перезапрашивал бы выдачу сайта.
 */
export function readArchive(url: UrlLike): boolean {
	return url.searchParams.get('archive') === '1';
}

/** Активен хоть один фильтр — показываем «Сбросить». Архив не фильтр: он только добавляет фильмы. */
export function hasFilters(f: CatalogFilters): boolean {
	return !!(
		f.q ||
		f.tag ||
		f.year ||
		f.yearFrom ||
		f.yearTo ||
		f.studio ||
		f.publisher ||
		f.museum ||
		f.country ||
		f.person ||
		f.award ||
		f.awarded ||
		f.hasCover ||
		f.bookForm
	);
}

/** Порядок выдачи: с текстом — по релевантности или любой из списка, без текста — из списка. */
export interface Mode {
	sort: SearchSort;
	options: readonly { value: SearchSort; title: string }[];
	/** Порядок по умолчанию: в адрес не пишется. */
	fallback: SearchSort;
}

/**
 * Сортировки книг: у книжного поиска (Tantivy) нет статистики TMDB/IMDb и наград, поэтому
 * «Смотрят сейчас», «Высокий рейтинг», «Скоро» и «Больше наград» в разделе не предлагаются.
 */
const BOOK_SORTS: readonly SearchSort[] = [
	'relevance',
	'recommended',
	'new',
	'popular',
	'rating',
	'title'
];

/**
 * Порядок из ?sort=; не подходящий режиму (релевантность без текста) — умолчание режима.
 * `kind` — раздел: у книг свой набор сортировок.
 */
export function readMode(url: UrlLike, f: CatalogFilters, kind?: SchemaEntityKind): Mode {
	const raw = url.searchParams.get('sort');
	const text = !!f.q;
	const all = text ? SEARCH_SORTS : LIST_SORTS;
	const options = kind === 'book' ? all.filter((s) => BOOK_SORTS.includes(s.value)) : all;
	// Картины по умолчанию — по высокому рейтингу: «рекомендуемые» для них ничего не говорят.
	const fallback = text ? 'relevance' : kind === 'painting' ? 'top_rated' : DEFAULT_SORT;
	const sort = options.find((s) => s.value === raw)?.value ?? fallback;
	return { sort, options, fallback };
}

/** Значение sort для API поиска: релевантность — без параметра. */
export function searchSortParam(sort: SearchSort): SchemaSearchSort | undefined {
	return sort === 'relevance' ? undefined : sort;
}

/** Подпись года для плашки: «2014», «2000–2010», «с 2000», «до 2010». */
export function yearLabel(f: Pick<CatalogFilters, 'year' | 'yearFrom' | 'yearTo'>): string | null {
	if (f.year) return String(f.year);
	if (f.yearFrom && f.yearTo) return `${f.yearFrom}–${f.yearTo}`;
	if (f.yearFrom) return `с ${f.yearFrom}`;
	if (f.yearTo) return `до ${f.yearTo}`;
	return null;
}
