#!/usr/bin/env node
// Подборки редакции и баннеры по всем разделам (фильмы, сериалы, книги, игры, картины, аниме): создаёт
// публичную коллекцию, наполняет её из поискового индекса (GET /catalog/search) и помечает
// особой (PUT /admin/collections/{id}/featured). Повторный запуск подборки с тем же slug
// пропускает — можно гонять сколько угодно, дубликатов не будет.
//
//   NEXUS_LOGIN=admin NEXUS_PASSWORD=… node scripts/seed-collections.mjs   # вход админом
//   node scripts/seed-collections.mjs                 # dev с DEV_LOGIN=true на бэкенде
//   NEXUS_TOKEN=… BASE=https://site node scripts/seed-collections.mjs   # с готовым токеном
//   DRY=1 node scripts/seed-collections.mjs           # только показать, что будет создано
//
// Тег, которого нет в каталоге, или выдача меньше MIN_ITEMS — подборка пропускается с пометкой.

const BASE = process.env.BASE ?? 'https://localhost';
const DRY = Boolean(process.env.DRY);
const MIN_ITEMS = 6;
// Локальный шлюз — самоподписанный сертификат.
if (BASE.startsWith('https://localhost')) process.env.NODE_TLS_REJECT_UNAUTHORIZED = '0';

/**
 * slug, название, описание и запрос к поиску: kind (один или несколько), tag, sort, год.
 * @type {{ slug: string, title: string, description: string, kind: string[], tag?: string,
 *   sort: string, year_from?: number, year_to?: number, limit: number }[]}
 */
const PRESETS = [
	// Фильмы
	{
		slug: 'klassika-kino',
		title: 'Классика кино',
		description: 'Фильмы, на которых выросло кино: лучшие по рейтингу до 1980 года.',
		kind: ['movie'],
		sort: 'top_rated',
		year_to: 1979,
		limit: 24
	},
	{
		slug: 'luchshie-filmy-90-h',
		title: 'Лучшие фильмы 90-х',
		description: 'Десятилетие, которое дало «Криминальное чтиво», «Матрицу» и «Бойцовский клуб».',
		kind: ['movie'],
		sort: 'top_rated',
		year_from: 1990,
		year_to: 1999,
		limit: 24
	},
	{
		slug: 'luchshie-filmy-2010-h',
		title: 'Лучшие фильмы 2010-х',
		description: 'Главное кино прошлого десятилетия по оценкам зрителей.',
		kind: ['movie'],
		sort: 'top_rated',
		year_from: 2010,
		year_to: 2019,
		limit: 24
	},
	{
		slug: 'uzhasy-kotorye-pugayut',
		title: 'Ужасы, которые правда пугают',
		description: 'Лучшие фильмы ужасов — смотреть при свете.',
		kind: ['movie'],
		tag: 'horror',
		sort: 'top_rated',
		limit: 20
	},
	{
		slug: 'komedii-na-vecher',
		title: 'Комедии на вечер',
		description: 'Проверенные комедии, после которых настроение лучше.',
		kind: ['movie'],
		tag: 'comedy',
		sort: 'top_rated',
		limit: 20
	},
	{
		slug: 'nauchnaya-fantastika',
		title: 'Научная фантастика',
		description: 'Космос, будущее и другие миры: лучшая фантастика в кино.',
		kind: ['movie'],
		tag: 'sci-fi',
		sort: 'top_rated',
		limit: 20
	},
	{
		slug: 'seychas-v-trende-kino',
		title: 'Сейчас в тренде',
		description: 'Фильмы, которые смотрят прямо сейчас.',
		kind: ['movie'],
		sort: 'trending',
		limit: 20
	},
	// Сериалы
	{
		slug: 'serialy-na-vse-vremena',
		title: 'Сериалы на все времена',
		description: 'Лучшие сериалы по оценкам зрителей.',
		kind: ['series'],
		sort: 'top_rated',
		limit: 24
	},
	{
		slug: 'kriminalnye-serialy',
		title: 'Криминальные сериалы',
		description: 'Детективы, мафия и расследования, от которых не оторваться.',
		kind: ['series'],
		tag: 'crime',
		sort: 'top_rated',
		limit: 20
	},
	{
		slug: 'serialy-v-trende',
		title: 'Сериалы в тренде',
		description: 'Что смотрят сейчас.',
		kind: ['series'],
		sort: 'trending',
		limit: 20
	},
	{
		slug: 'komediynye-serialy',
		title: 'Комедийные сериалы',
		description: 'Ситкомы и комедии для лёгкого вечера.',
		kind: ['series'],
		tag: 'comedy',
		sort: 'top_rated',
		limit: 20
	},
	// Аниме
	{
		slug: 'luchshee-anime',
		title: 'Лучшее аниме',
		description: 'Фильмы и сериалы аниме с самыми высокими оценками.',
		kind: ['movie', 'series'],
		tag: 'anime',
		sort: 'top_rated',
		limit: 24
	},
	{
		slug: 'anime-v-trende',
		title: 'Аниме в тренде',
		description: 'Аниме, которое смотрят прямо сейчас.',
		kind: ['movie', 'series'],
		tag: 'anime',
		sort: 'trending',
		limit: 20
	},
	// Книги
	{
		slug: 'knigi-kotorye-chitayut',
		title: 'Книги, которые читают',
		description: 'Самые обсуждаемые книги каталога.',
		kind: ['book'],
		sort: 'recommended',
		limit: 24
	},
	{
		slug: 'fantastika-i-fentezi-knigi',
		title: 'Фантастика и фэнтези',
		description: 'Книги о других мирах и будущем.',
		kind: ['book'],
		tag: 'fantasy',
		sort: 'recommended',
		limit: 20
	},
	{
		slug: 'detektivy-knigi',
		title: 'Детективы',
		description: 'Загадки, расследования и неожиданные развязки.',
		kind: ['book'],
		tag: 'detective',
		sort: 'recommended',
		limit: 20
	},
	{
		slug: 'russkaya-klassika',
		title: 'Русская классика',
		description: 'Книги, которые стоит перечитать.',
		kind: ['book'],
		tag: 'name:Русская классическая проза',
		sort: 'recommended',
		limit: 20
	},
	// Игры
	{
		slug: 'igry-stavshie-klassikoy',
		title: 'Игры, ставшие классикой',
		description: 'Игры до 2020 года, в которые стоит сыграть и сегодня.',
		kind: ['game'],
		year_to: 2019,
		sort: 'recommended',
		limit: 24
	},
	{
		slug: 'rpg-na-sotni-chasov',
		title: 'RPG на сотни часов',
		description: 'Ролевые игры с огромными мирами.',
		kind: ['game'],
		tag: 'rpg',
		sort: 'recommended',
		limit: 20
	},
	{
		// trending у игр совпадает с recommended («Лучшие игры») — вместо него новинки.
		slug: 'novye-igry',
		title: 'Новые игры',
		description: 'Свежие релизы, о которых говорят.',
		kind: ['game'],
		sort: 'new',
		limit: 20
	},
	// Картины
	{
		slug: 'shedevry-zhivopisi',
		title: 'Шедевры живописи',
		description: 'Картины, которые знает каждый.',
		kind: ['painting'],
		sort: 'recommended',
		limit: 24
	},
	{
		slug: 'impressionizm',
		title: 'Импрессионизм',
		description: 'Свет, воздух и мгновение: Моне, Ренуар, Дега.',
		kind: ['painting'],
		tag: 'name:Импрессионизм',
		sort: 'recommended',
		limit: 20
	}
];

async function call(method, path, { token, body } = {}) {
	const res = await fetch(`${BASE}${path}`, {
		method,
		headers: {
			...(body ? { 'content-type': 'application/json' } : {}),
			...(token ? { authorization: `Bearer ${token}` } : {})
		},
		body: body ? JSON.stringify(body) : undefined
	});
	const text = await res.text();
	if (!res.ok) throw new Error(`${method} ${path}: ${res.status} ${text.slice(0, 200)}`);
	return text ? JSON.parse(text) : null;
}

async function login() {
	if (process.env.NEXUS_TOKEN) return process.env.NEXUS_TOKEN;
	const { NEXUS_LOGIN: login, NEXUS_PASSWORD: password } = process.env;
	if (login && password)
		return (await call('POST', '/api/v1/auth/login', { body: { login, password } })).access_token;
	// Без пароля — только если на бэкенде включён DEV_LOGIN=true (вход под любым пользователем).
	return (
		await call('POST', '/api/v1/auth/dev/login', { body: { login: 'editor', role: 'admin' } })
	).access_token;
}

/** @type {Map<string, string> | null} имя тега (нижний регистр) → slug */
let tagNames = null;
/** Тег пресета: slug как есть или `name:Название` — slug ищем в справочнике по названию. */
async function tagSlug(tag) {
	if (!tag?.startsWith('name:')) return tag;
	tagNames ??= new Map(
		(await call('GET', '/api/v1/catalog/tags')).map((t) => [t.name.toLowerCase(), t.slug])
	);
	return tagNames.get(tag.slice(5).toLowerCase()) ?? '__missing__';
}

/**
 * Порог голосов IMDb для `top_rated`: у работы с горсткой голосов бэкенд берёт оценки сайта,
 * и новинки с парой десяток обгоняют классику (как TOP_MIN_VOTES в src/lib/catalog/top.ts).
 */
// У сериалов поиск отдаёт imdb_votes пустым — для них порога нет, только наличие рейтинга IMDb.
const MIN_IMDB = { movie: 25_000 };
/** Название только иероглифами/каной — в русской витрине выглядит как ошибка. */
const CJK_ONLY = /^[\s\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{P}\d]+$/u;

async function search(p) {
	const want = p.limit;
	// top_rated после отсева по голосам редеет — берём выдачу с запасом.
	// У сериалов top_rated сломан (наверху новинки без голосов IMDb): берём популярные и сами
	// упорядочиваем по рейтингу IMDb — как в src/lib/catalog/top.ts.
	const rerank = p.sort === 'top_rated' && p.kind.length === 1 && p.kind[0] === 'series';
	const q = new URLSearchParams({
		sort: rerank ? 'trending' : p.sort,
		limit: String(p.sort === 'top_rated' ? 100 : want)
	});
	for (const k of p.kind) q.append('kind', k);
	const tag = await tagSlug(p.tag);
	if (tag) q.set('tag', tag);
	if (p.year_from) q.set('year_from', String(p.year_from));
	if (p.year_to) q.set('year_to', String(p.year_to));
	const page = await call('GET', `/api/v1/catalog/search?${q}`);
	return (
		page.items
			// Подборка — витрина: без обложки работа в ней выглядит дырой.
			.filter((e) => e.cover_url && !CJK_ONLY.test(e.title))
			.filter((e) => p.sort !== 'top_rated' || (e.imdb_votes ?? 0) >= (MIN_IMDB[e.kind] ?? 0))
			.filter((e) => !rerank || e.imdb_rating)
			.toSorted((a, b) => (rerank ? (b.imdb_rating ?? 0) - (a.imdb_rating ?? 0) : 0))
			.slice(0, want)
	);
}

/** Обложка для бэкенда — только https: свои (/covers/…) — от адреса сайта, http — не годится. */
function https(url) {
	if (!url) return null;
	if (url.startsWith('/')) url = `${BASE}${url}`;
	return url.startsWith('https://') ? url : null;
}

/** Публичная, ещё не особая коллекция с таким названием (недоделка прошлого запуска). */
async function orphan(title) {
	const q = new URLSearchParams({ q: title, featured: 'false', limit: '20' });
	const page = await call('GET', `/api/v1/social/admin/collections?${q}`, { token });
	const list = Array.isArray(page) ? page : (page?.items ?? []);
	return list.find((c) => c.title === title) ?? null;
}

async function exists(slug) {
	try {
		await call('GET', `/api/v1/social/collections/by-slug/${slug}`);
		return true;
	} catch {
		return false;
	}
}

const token = DRY ? null : await login();
let made = 0;
for (const [i, p] of PRESETS.entries()) {
	try {
		if (await exists(p.slug)) {
			console.log(`= ${p.slug}: уже есть`);
			continue;
		}
		const items = await search(p);
		if (items.length < MIN_ITEMS) {
			console.log(`- ${p.slug}: мало работ (${items.length}) — тег «${p.tag ?? '—'}» есть?`);
			continue;
		}
		if (DRY) {
			console.log(
				`? ${p.slug}: ${items.length} — ${items
					.slice(0, 3)
					.map((e) => e.title)
					.join(', ')}…`
			);
			continue;
		}
		// Прошлый запуск мог создать коллекцию и упасть на «особой» — берём её, а не плодим дубль.
		const c =
			(await orphan(p.title)) ??
			(await call('POST', '/api/v1/social/collections', {
				token,
				body: { title: p.title, description: p.description, is_public: true }
			}));
		for (const [position, e] of items.entries())
			await call('PUT', `/api/v1/social/collections/${c.id}/items/${e.slug}`, {
				token,
				body: { position }
			});
		await call('PUT', `/api/v1/social/admin/collections/${c.id}/featured`, {
			token,
			body: {
				slug: p.slug,
				position: 100 + i,
				...(https(items[0].cover_url) && { cover_url: https(items[0].cover_url) })
			}
		});
		made++;
		console.log(`+ ${p.slug}: ${items.length} работ`);
	} catch (error) {
		console.log(`! ${p.slug}: ${error.message}`);
	}
}
console.log(`Подборки: создано ${made} из ${PRESETS.length}.`);

// Баннеры разделов: ведут на топы и подборки. Картинка — обложка первой работы выдачи
// (повтор по заголовку пропускается). Страница перерисуется сама: бэкенд шлёт ISR-сигнал.
/** @type {{ page: string, title: string, subtitle: string, link: string, kind: string[], tag?: string, sort: string }[]} */
const BANNERS = [
	{
		page: 'films',
		title: 'Топ-100 фильмов',
		subtitle: 'Лучшее кино всех времён по оценкам зрителей',
		link: '/films/top',
		kind: ['movie'],
		sort: 'top_rated'
	},
	{
		page: 'films',
		title: 'Ужасы, которые правда пугают',
		subtitle: 'Подборка редакции',
		link: '/collections/uzhasy-kotorye-pugayut',
		kind: ['movie'],
		tag: 'horror',
		sort: 'top_rated'
	},
	{
		page: 'films',
		title: 'Лучшее аниме',
		subtitle: 'Топ-10 и большая подборка',
		link: '/collections/luchshee-anime',
		kind: ['movie', 'series'],
		tag: 'anime',
		sort: 'top_rated'
	},
	{
		page: 'series',
		title: 'Топ-100 сериалов',
		subtitle: 'Сериалы, которые стоит посмотреть',
		link: '/series/top',
		kind: ['series'],
		sort: 'top_rated'
	},
	{
		page: 'series',
		title: 'Криминальные сериалы',
		subtitle: 'Детективы и мафия — подборка редакции',
		link: '/collections/kriminalnye-serialy',
		kind: ['series'],
		tag: 'crime',
		sort: 'top_rated'
	},
	{
		page: 'series',
		title: 'Аниме в тренде',
		subtitle: 'Что смотрят прямо сейчас',
		link: '/collections/anime-v-trende',
		kind: ['series'],
		tag: 'anime',
		sort: 'trending'
	},
	{
		page: 'books',
		title: 'Топ-100 книг',
		subtitle: 'Книги с лучшими оценками читателей',
		link: '/books/top',
		kind: ['book'],
		sort: 'recommended'
	},
	{
		page: 'books',
		title: 'Фантастика и фэнтези',
		subtitle: 'Книги о других мирах',
		link: '/collections/fantastika-i-fentezi-knigi',
		kind: ['book'],
		tag: 'fantasy',
		sort: 'recommended'
	},
	{
		page: 'books',
		title: 'Русская классика',
		subtitle: 'Книги, которые стоит перечитать',
		link: '/collections/russkaya-klassika',
		kind: ['book'],
		tag: 'name:Русская классическая проза',
		sort: 'recommended'
	},
	{
		page: 'games',
		title: 'Игры, ставшие классикой',
		subtitle: 'Подборка редакции',
		link: '/collections/igry-stavshie-klassikoy',
		kind: ['game'],
		year_to: 2019,
		sort: 'recommended'
	},
	{
		page: 'games',
		title: 'RPG на сотни часов',
		subtitle: 'Ролевые игры с огромными мирами',
		link: '/collections/rpg-na-sotni-chasov',
		kind: ['game'],
		tag: 'rpg',
		sort: 'recommended'
	},
	{
		page: 'paintings',
		title: 'Шедевры живописи',
		subtitle: 'Картины, которые знает каждый',
		link: '/collections/shedevry-zhivopisi',
		kind: ['painting'],
		sort: 'recommended'
	},
	{
		page: 'paintings',
		title: 'Импрессионизм',
		subtitle: 'Моне, Ренуар, Дега',
		link: '/collections/impressionizm',
		kind: ['painting'],
		tag: 'name:Импрессионизм',
		sort: 'recommended'
	}
];

const existing = DRY
	? []
	: await call('GET', '/api/v1/catalog/admin/banners?limit=200', { token }).catch(() => null);
const taken = new Set(
	(Array.isArray(existing) ? existing : (existing?.items ?? [])).map((b) => `${b.page}:${b.title}`)
);
let banners = 0;
for (const [i, b] of BANNERS.entries()) {
	try {
		if (taken.has(`${b.page}:${b.title}`)) {
			console.log(`= баннер ${b.page}: ${b.title} — уже есть`);
			continue;
		}
		const [cover] = await search({ ...b, limit: 5 });
		if (!cover) {
			console.log(`- баннер ${b.page}: ${b.title} — нет картинки (тег «${b.tag ?? '—'}» есть?)`);
			continue;
		}
		if (DRY) {
			console.log(`? баннер ${b.page}: ${b.title} → ${b.link}`);
			continue;
		}
		await call('POST', '/api/v1/catalog/admin/banners', {
			token,
			body: {
				kind: 'image',
				page: b.page,
				title: b.title,
				subtitle: b.subtitle,
				image_url: https(cover.cover_url) ?? cover.cover_url,
				link_url: b.link,
				position: i,
				is_active: true
			}
		});
		banners++;
		console.log(`+ баннер ${b.page}: ${b.title}`);
	} catch (error) {
		console.log(`! баннер ${b.page}: ${b.title}: ${error.message}`);
	}
}
console.log(`Баннеры: создано ${banners} из ${BANNERS.length}.`);
