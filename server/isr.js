// ISR статических страниц (карточки произведений и студии): перерисовать одну страницу сборкой
// SvelteKit и атомарно положить HTML и __data.json (и их .br/.gz) туда, откуда их отдаёт nginx.
// Полная сборка для этого не нужна.
import { randomBytes } from 'node:crypto';
import { mkdir, readdir, readFile, rename, rm, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { promisify } from 'node:util';
import { brotliCompress, brotliDecompress, constants, gzip } from 'node:zlib';
import { minify } from 'html-minifier-terser';

const br = promisify(brotliCompress);
const unbr = promisify(brotliDecompress);
const gz = promisify(gzip);

/**
 * Статическая страница и её данные: карточка (/films/dune-2021, /films/dune-2021/__data.json) или
 * студия (/studios/mosfilm). slug — как на бэкенде: латиница, цифры, дефисы; заодно в путь файла
 * не попадут `..` и `%2e`. Те же адреса — в location статики deploy/nginx.conf.
 */
export const STATIC_PAGE =
	/^(\/people|\/awards|\/tags|\/genres|\/collections|\/(?:films|series|books|games|paintings)|\/collections\/(?![0-9a-f]{8}-[0-9a-f]{4}-)[a-z0-9]+(?:-[a-z0-9]+)*(?:\/similar)?|\/(?:films|series|books|games|paintings|studios|people|tags)\/[a-z0-9]+(?:-[a-z0-9]+)*|\/awards\/[a-z0-9]+(?:-[a-z0-9]+)*(?:\/\d{4})?)(\/__data\.json)?$/;

/** Главная: адрес без слага, поэтому её данные лежат в /__data.json, а не в //__data.json. */
export const HOME = /^\/(__data\.json)?$/;

/**
 * Статическая страница по адресу: карточки (STATIC_PAGE) и главная. Тот же вид, что у
 * STATIC_PAGE.exec: [полное, адрес страницы, '/__data.json' или undefined].
 * @param {string} pathname
 */
export function staticPage(pathname) {
	const home = HOME.exec(pathname);
	if (home) return [pathname, '/', home[1] ? '/__data.json' : undefined];
	return STATIC_PAGE.exec(pathname);
}

/**
 * Карточки разделов: их десятки и сотни тысяч, поэтому на диске они по папкам из первых двух
 * символов slug (staticFiles). Премии, списки и главная — плоско. Все — только в .br (brOnly).
 */
const SHARDED =
	/^\/(films|series|books|games|paintings|studios|people|tags|collections)\/([a-z0-9-]+)$/;

/**
 * «Похожие» подборки редакции: рядом с ней, в её папке —
 * /collections/dyuna/similar → collections/dy/dyuna/similar.html.br. Обсуждение — живое, не здесь.
 */
const COLLECTION_SUB = /^\/collections\/([a-z0-9-]+)\/(similar)$/;

/**
 * Файлы страницы на диске (без корня): HTML и данные. Адрес сайта не меняется — меняется только
 * раскладка: книги (их сотни тысяч) лежат по папкам из первых двух символов slug —
 * /films/interstellar → films/in/interstellar.html.br. Та же раскладка — в nginx (location карточек).
 * @param {string} path адрес страницы без __data.json
 */
export function staticFiles(path) {
	const card = SHARDED.exec(path);
	if (path === '/') return { html: '/index.html', data: '/__data.json' };
	const sub = COLLECTION_SUB.exec(path);
	if (sub) {
		const base = `/collections/${sub[1].slice(0, 2)}/${sub[1]}/${sub[2]}`;
		return { html: `${base}.html`, data: `${base}/__data.json` };
	}
	const base = card ? `/${card[1]}/${card[2].slice(0, 2)}/${card[2]}` : path;
	return { html: `${base}.html`, data: `${base}/__data.json` };
}

/**
 * Адрес страницы по файлу HTML на диске (обратное staticFiles): книги — без папки шарда.
 * @param {string} file путь от корня статики: /books/be/belaya-gvardiya.html(.br)
 */
export function pathOfFile(file) {
	const path = file.replace(/\.html(\.br)?$/, '');
	const card =
		/^\/(films|series|books|games|paintings|studios|people|tags|collections)\/[a-z0-9-]{1,2}\/([a-z0-9-]+)$/.exec(
			path
		);
	if (card) return `/${card[1]}/${card[2]}`;
	const sub = /^\/collections\/[a-z0-9-]{1,2}\/([a-z0-9-]+)\/(similar)$/.exec(path);
	return sub ? `/collections/${sub[1]}/${sub[2]}` : path;
}

/**
 * Страница хранится только сжатой (`.br`): все статические страницы — карточки разделов, премии,
 * списки, главная. Карточек сотни тысяч, а brotli понимают все
 * современные браузеры (~97%) — nginx отдаёт им `.br` как есть. Остальным (старые браузеры,
 * роботы превью, curl) `.br` распаковывает Node (server/index.js) — тоже с диска, без API.
 * Несжатого файла и `.gz` нет: место на диске в разы меньше, inode — вдвое.
 * @param {string} _path адрес страницы
 */
// eslint-disable-next-line @typescript-eslint/no-unused-vars
export const brOnly = (_path) => true;

/**
 * Клиент принимает brotli: `br` в Accept-Encoding, и не с `q=0`.
 * @param {string | string[] | undefined} header
 */
export function acceptsBrotli(header) {
	return String(header ?? '')
		.split(',')
		.some((part) => {
			const [name, ...params] = part.split(';').map((s) => s.trim().toLowerCase());
			if (name !== 'br') return false;
			const q = params.find((p) => p.startsWith('q='));
			return !q || Number(q.slice(2)) > 0;
		});
}

/**
 * Элементы, где пробелы и переносы — часть текста (Tailwind `whitespace-pre-line` и т.п.:
 * абзацы описания книги). Минификатор их не трогает — иначе «Абзац 1.\n\nАбзац 2.» склеился бы.
 */
const KEEP_WHITESPACE =
	/<([a-z][a-z0-9]*)\b[^>]*\bwhitespace-(?:pre|pre-line|pre-wrap|break-spaces)\b[^>]*>[\s\S]*?<\/\1>/;

/**
 * Минификация HTML без риска для гидрации: комментарии Svelte (`<!--[-->`, `<!---->`) — метки,
 * по которым он оживляет страницу, их не трогаем; пробелы сжимаем до одного, но не убираем;
 * текст с значимыми переносами (KEEP_WHITESPACE, <pre>, <textarea>) — как есть.
 * @param {string} html
 */
export function minifyHtml(html) {
	return minify(html, {
		ignoreCustomFragments: [KEEP_WHITESPACE],
		collapseWhitespace: true,
		conservativeCollapse: true,
		removeComments: false,
		minifyCSS: false,
		minifyJS: false,
		keepClosingSlash: true
	});
}

/** Раздел в адресе по типу сущности — как KINDS в src/lib/catalog/kinds.ts. */
const SECTION = {
	movie: 'films',
	series: 'series',
	book: 'books',
	game: 'games',
	painting: 'paintings'
};
/**
 * Что можно пересобрать отдельно (kind в POST /_isr/revalidate {"all": true, "kind": …}, кнопка в
 * админке). dir — каталог на диске (что там уже лежит, тоже перерисовывается: удалённое так уходит
 * из статики); у разделов произведений адреса ещё и из API каталога, у людей, тегов и премий —
 * из их списков. Студий списком в API нет — только диск. Без kind — всё сразу и главная.
 */
const GROUPS = {
	...Object.fromEntries(Object.entries(SECTION).map(([kind, dir]) => [kind, { dir }])),
	person: { dir: 'people' },
	tag: { dir: 'tags' },
	studio: { dir: 'studios' },
	award: { dir: 'awards' },
	collection: { dir: 'collections' },
	home: { dir: null }
};
/** Каталоги статики на диске (обход рекурсивный: шарды, годы церемоний). */
const STATIC_DIRS = Object.values(GROUPS).flatMap((g) => (g.dir ? [g.dir] : []));
/** Сколько страниц рисовать одновременно при пересборке всего: не забить CPU и бэкенд. */
const ALL_CONCURRENCY = Number(process.env.ISR_CONCURRENCY ?? 8);

/**
 * @param {{
 *   server: import('@sveltejs/kit').Server,
 *   root: string,
 *   origin: string,
 *   backend: string
 * }} options root — каталог пререндера (build/prerendered), origin — публичный адрес сайта,
 *   backend — API для списка каталога (BACKEND_URL)
 */
export function createIsr({ server, root, origin, backend }) {
	/** Перерисовки в работе: промах и сигнал бэкенда на одну страницу — одна перерисовка. */
	const running = new Map();

	/** @param {string} pathname */
	const render = (pathname) =>
		server.respond(new Request(new URL(pathname, origin)), {
			// Рендер как для гостя: без cookie и токена, адрес — локальный.
			getClientAddress: () => '127.0.0.1',
			platform: {}
		});

	/**
	 * Перерисовать страницу. 200 — файлы заменены; 404 и редиректы (удалили, сменили раздел) —
	 * файлы удалены, адрес обслуживает сервер; 5xx (бэкенд лежит) — старые файлы остаются.
	 * @param {string} path адрес страницы без __data.json
	 * @returns {Promise<{ path: string, status: number, html?: string, data?: string }>}
	 */
	function regenerate(path) {
		let job = running.get(path);
		if (!job) {
			job = regenerateNow(path).finally(() => running.delete(path));
			running.set(path, job);
		}
		return job;
	}

	/** @param {string} path */
	async function regenerateNow(path) {
		const rel = staticFiles(path);
		const files = [join(root, rel.html), join(root, rel.data)];
		// Сначала страница: несуществующий slug не стоит второго рендера.
		const page = await render(path);
		const html = await page.text();
		if (page.status >= 300 && page.status < 500) {
			await Promise.all(files.flatMap((file) => [file, `${file}.br`, `${file}.gz`].map(remove)));
		}
		if (page.status !== 200) return { path, status: page.status };

		// Главная: её данные — /__data.json; «//__data.json» SvelteKit отдавал HTML главной, и он
		// ложился на диск вместо данных (переход на главную по ссылке получал HTML).
		const data = await render(path === '/' ? '/__data.json' : `${path}/__data.json`);
		if (!(data.headers.get('content-type') ?? '').includes('json')) return { path, status: 500 };
		const json = await data.text();
		if (data.status !== 200) return { path, status: data.status };

		const small = await minifyHtml(html);
		const publishAs = brOnly(path) ? publishBrotli : publish;
		const [a, b] = await Promise.all([publishAs(files[0], small), publishAs(files[1], json)]);
		return { path, status: 200, html: small, data: json, changed: a || b };
	}

	/** @type {Promise<void> | null} */
	let all = null;

	/**
	 * Ход последней пересборки — для админки (GET /_isr/status). Живёт в памяти процесса.
	 * @type {{ kind: string | null, total: number, done: number, changed: number,
	 *   failed: { path: string, status: number }[], started_at: string, finished_at: string | null,
	 *   error: string | null } | null}
	 */
	let progress = null;

	/**
	 * Пересобрать статику в фоне. Без kind — весь каталог из API и всё, что уже лежит на диске
	 * (удалённые с тех пор сущности так уходят из статики, студии перерисовываются); с kind
	 * (`book`, `movie`, …) — только этот раздел. Уже идёт — false, второй не запускается.
	 * @param {string | null} [kind]
	 */
	function regenerateAll(kind = null) {
		if (all) return false;
		if (kind && !(kind in GROUPS)) throw new Error(`kind: ${kind}`);
		progress = {
			kind,
			total: 0,
			done: 0,
			changed: 0,
			failed: [],
			started_at: new Date().toISOString(),
			finished_at: null,
			error: null
		};
		const run = progress;
		all = regenerateAllNow(run)
			.catch((error) => {
				run.error = String(error);
				console.error('ISR all: прервано', error);
			})
			.finally(() => {
				run.finished_at = new Date().toISOString();
				all = null;
			});
		return true;
	}

	/** @param {NonNullable<typeof progress>} run */
	async function regenerateAllNow(run) {
		const started = Date.now();
		const group = run.kind
			? /** @type {Record<string, { dir: string | null }>} */ (GROUPS)[run.kind]
			: null;
		const paths = new Set([
			// Главная — в полной пересборке и отдельно (home): её данные берутся из всех разделов.
			...(!run.kind || run.kind === 'home' ? ['/'] : []),
			...(await listedPaths(run.kind)),
			...(await diskPaths(group ? (group.dir ? [group.dir] : []) : STATIC_DIRS))
		]);
		run.total = paths.size;
		console.log(`ISR all${run.kind ? ` (${run.kind})` : ''}: ${paths.size} страниц`);

		const queue = [...paths];
		const worker = async () => {
			for (let path = queue.shift(); path; path = queue.shift()) {
				/** @type {{ status: number, changed?: boolean }} */
				const result = await regenerate(path).catch(() => ({ path, status: 500 }));
				if (result.status >= 500) run.failed.push({ path, status: result.status });
				if (result.changed) run.changed++;
				if (++run.done % 1000 === 0) console.log(`ISR all: ${run.done} из ${paths.size}`);
			}
		};
		await Promise.all(Array.from({ length: ALL_CONCURRENCY }, worker));

		const seconds = Math.round((Date.now() - started) / 1000);
		console.log(
			`ISR all: готово за ${seconds} с, изменено ${run.changed}, ошибок ${run.failed.length}`
		);
		for (const { path, status } of run.failed.slice(0, 20))
			console.error(`ISR all: ${path} — ${status}`);
		// В статусе — первые 100 ошибок: тысячи строк админке не нужны.
		run.failed = run.failed.slice(0, 100);
	}

	/** Ход последней пересборки (или null, если её не было с запуска). */
	const status = () => progress && { ...progress, running: all !== null };

	/**
	 * Адреса из API: карточки каталога, люди, теги, премии. Без kind — всё это сразу.
	 * @param {string | null} kind
	 */
	async function listedPaths(kind) {
		const lists = [];
		if (!kind || kind in SECTION) {
			// Сам раздел (/films без фильтров) — тоже статика.
			const sections = kind ? [`/${SECTION[kind]}`] : Object.values(SECTION).map((d) => `/${d}`);
			lists.push(cataloguePaths(kind).then((p) => [...sections, ...p]));
		}
		if (!kind || kind === 'person')
			lists.push(pagedPaths('people', (p) => `/people/${p.slug}`).then((p) => ['/people', ...p]));
		if (!kind || kind === 'award')
			lists.push(pagedPaths('awards', (a) => `/awards/${a.slug}`).then((p) => ['/awards', ...p]));
		if (!kind || kind === 'tag') lists.push(tagPaths());
		if (!kind || kind === 'collection') lists.push(collectionPaths());
		return (await Promise.all(lists)).flat();
	}

	/** @param {string} url */
	async function getJson(url) {
		const response = await fetch(`${backend}${url}`);
		if (!response.ok) throw new Error(`${url}: ${response.status}`);
		return response.json();
	}

	/**
	 * Все страницы списка API с offset-пагинацией по 100 ({items, total}).
	 * @param {string} list people | awards
	 * @param {(item: { slug: string }) => string} path
	 */
	async function pagedPaths(list, path) {
		const paths = [];
		for (let offset = 0, total = Infinity; offset < total; offset += 100) {
			const page = await getJson(`/api/v1/catalog/${list}?limit=100&offset=${offset}`);
			total = page.total;
			if (!page.items.length) break;
			paths.push(...page.items.map(path));
		}
		return paths;
	}

	/**
	 * Подборки редакции (особые коллекции со slug), их список /collections и лента коллекций
	 * пользователей /collections/all. Коллекции
	 * пользователей (/collections/{uuid}) — живые, в статику не попадают.
	 */
	async function collectionPaths() {
		/** @type {{ slug?: string | null }[]} */
		const featured = await getJson('/api/v1/social/collections/featured');
		const slugs = featured.flatMap((c) =>
			c.slug ? [`/collections/${c.slug}`, `/collections/${c.slug}/similar`] : []
		);
		return ['/collections', '/collections/all', ...slugs];
	}

	/** Теги и жанры: список одним ответом; без работ страницы нет — пропускаем. */
	async function tagPaths() {
		/** @type {{ slug: string, entities_count: number }[]} */
		const tags = await getJson('/api/v1/catalog/tags');
		// Сами справочники /tags и /genres — тоже статика той же группы.
		return [
			'/tags',
			'/genres',
			...tags.filter((t) => t.entities_count > 0).map((t) => `/tags/${t.slug}`)
		];
	}

	/** Адреса всех карточек каталога (offset-страницы API по 100). */
	/** @param {string | null} kind */
	async function cataloguePaths(kind) {
		const paths = [];
		const only = kind ? `&kind=${kind}` : '';
		for (let offset = 0, total = Infinity; offset < total; offset += 100) {
			const page = await getJson(`/api/v1/catalog/entities?limit=100&offset=${offset}${only}`);
			total = page.total;
			if (!page.items.length) break;
			for (const e of page.items) {
				// Фильтр и здесь: если API не знает kind, лишнего не перерисуем.
				if (!kind || e.kind === kind) paths.push(`/${SECTION[e.kind]}/${e.slug}`);
			}
		}
		return paths;
	}

	/** Адреса страниц (карточек, студий, премий и церемоний), у которых есть HTML на диске. */
	/** @param {readonly string[]} dirs */
	async function diskPaths(dirs) {
		const paths = [];
		for (const dir of dirs) {
			const files = await readdir(join(root, dir), { recursive: true, withFileTypes: true }).catch(
				() => []
			);
			for (const file of files) {
				if (!file.isFile() || !/\.html(\.br)?$/.test(file.name)) continue;
				// У страницы обычно и .html, и .html.br — адрес один раз (Set в regenerateAllNow).
				// parentPath — каталог файла: у церемонии это build/prerendered/awards/oscar.
				const inside = join(file.parentPath, file.name).slice(join(root, dir).length);
				const path = pathOfFile(`/${dir}${inside}`);
				if (staticPage(path)) paths.push(path);
			}
		}
		return paths;
	}

	return { regenerate, regenerateAll, status };
}

/** Brotli на максимум: страницу сжимаем один раз, а отдаём тысячи раз. */
const brotli = (body) =>
	br(body, {
		params: {
			[constants.BROTLI_PARAM_QUALITY]: 11,
			[constants.BROTLI_PARAM_MODE]: constants.BROTLI_MODE_TEXT,
			[constants.BROTLI_PARAM_SIZE_HINT]: body.length
		}
	});

/**
 * Записать файл и сжатые варианты (.br, .gz): во временный файл рядом и rename — nginx никогда
 * не увидит недописанный файл. Сжатые пишутся первыми: иначе после замены HTML nginx какое-то
 * время отдавал бы по gzip_static старый .gz. Содержимое не изменилось — ничего не трогаем:
 * время изменения и ETag остаются прежними, браузер и прокси получают 304, диск не пишется.
 * @param {string} file
 * @param {string} content
 * @returns {Promise<boolean>} файл изменился
 */
export async function publish(file, content) {
	const body = Buffer.from(content);
	const old = await readFile(file).catch(() => null);
	if (old && old.equals(body)) return false;
	await mkdir(dirname(file), { recursive: true });
	await Promise.all([
		brotli(body).then((b) => atomicWrite(`${file}.br`, b)),
		gz(body, { level: 9 }).then((g) => atomicWrite(`${file}.gz`, g))
	]);
	await atomicWrite(file, body);
	return true;
}

/**
 * Записать только сжатый `${file}.br` (книги, brOnly). Сравнение — с распакованным старым:
 * не изменилось — файл не трогаем. Старые несжатые варианты (раскладка до brOnly) удаляем.
 * @param {string} file путь несжатого файла; на диске будет `${file}.br`
 * @param {string} content
 * @returns {Promise<boolean>} файл изменился
 */
export async function publishBrotli(file, content) {
	const body = Buffer.from(content);
	const old = await readFile(`${file}.br`)
		.then((b) => unbr(b))
		.catch(() => null);
	if (old && old.equals(body)) return false;
	await mkdir(dirname(file), { recursive: true });
	await atomicWrite(`${file}.br`, await brotli(body));
	await Promise.all([remove(file), remove(`${file}.gz`)]);
	return true;
}

/**
 * @param {string} file
 * @param {Buffer} content
 */
async function atomicWrite(file, content) {
	const tmp = `${file}.${randomBytes(6).toString('hex')}.tmp`;
	await writeFile(tmp, content);
	await rename(tmp, file);
}

/** @param {string} file */
const remove = (file) => rm(file, { force: true });
