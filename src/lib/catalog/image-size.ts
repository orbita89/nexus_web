import { md5 } from '#lib/utils/md5.ts';

/**
 * Картинки — внешние ссылки (TMDB, Wikimedia, YouTube). Сами по себе они часто огромные (постер
 * w780, картина 1280 px — сотни КБ), а на экране — плитка в 150–400 px. У этих сервисов размер
 * задаётся в адресе: подставляем нужный, браузер по srcset выбирает под экран и плотность.
 * Незнакомый адрес возвращаем как есть.
 */

/** Размеры, которые отдаёт TMDB (одни и те же для постеров, кадров и фото). */
const TMDB = [92, 185, 342, 500, 780, 1280];
/** Стандартные размеры превью Wikimedia (другие она не кеширует и может не отдать). */
const WIKI = [120, 250, 330, 500, 960, 1280, 1920];
/** Превью YouTube: mq — 320, hq — 480, sd — 640, maxres — 1280. */
const YT: [number, string][] = [
	[320, 'mqdefault'],
	[480, 'hqdefault'],
	[640, 'sddefault'],
	[1280, 'maxresdefault']
];

const TMDB_RE = /^(https:\/\/image\.tmdb\.org\/t\/p\/)(?:w\d+|h\d+|original)\//;
const WIKI_RE =
	/^(https:\/\/(?:upload|thumb)\.wikimedia\.org\/.+\/thumb\/.+\/)(\d+)px-([^/?#]+)(?:\?.*)?$/;
/**
 * Оригинал Wikimedia (без thumb) — превращаем в адрес превью через свой шлюз. Не только Commons:
 * обложки игр лежат в английской Википедии (/wikipedia/en/), их оригиналы шли напрямую — полный
 * размер (PNG до 150 КБ) и сторонние cookie WMF.
 */
const WIKI_ORIG_RE =
	/^https:\/\/upload\.wikimedia\.org\/wikipedia\/([a-z-]+)\/([0-9a-f]\/[0-9a-f]{2}\/)([^/]+\.(?:jpe?g|png|webp))$/i;
/** Несвободные обложки в разделах Википедии маленькие (~250–300 px): превью шире оригинала не
 *  бывает (ошибка), поэтому для них не больше 250. */
const LOCAL_WIKI_MAX = 250;
/** Обложки OpenLibrary через наш прокси (/covers/ol/…): -S ~45 px, -M ~180 px, -L ~500 px. */
const OL_RE = /^(.*\/covers\/ol\/[a-z]+\/[a-z]+\/[^/]+?)-[SML](\.jpg)$/;
/** Обложки с нашего же сервера в деве приходят абсолютными http://localhost/covers/… — на
 *  https-странице это «небезопасные запросы» (Best Practices). Делаем адрес относительным. */
const LOCAL_RE = /^https?:\/\/localhost(?::\d+)?(?=\/covers\/)/;
/**
 * Commons «Special:FilePath/<файл>?width=N» — так в базе адреса всех картин. Каждый такой адрес —
 * два перенаправления (302 → 301) и ширина N, какой бы ни была плитка. Путь превью вычисляем сами:
 * upload.wikimedia.org/…/thumb/<md5[0]>/<md5[0..2]>/<файл>/<W>px-<файл>.
 */
const FILEPATH_RE =
	/^https?:\/\/commons\.wikimedia\.org\/wiki\/Special:FilePath\/([^?#]+\.(?:jpe?g|png|webp))(?:[?#].*)?$/i;

/**
 * Превью Wikimedia — через наш шлюз (nginx: /covers/wiki/… → upload.wikimedia.org): со своего
 * домена, без сторонних cookie, из своего кэша.
 */
const WIKI_PROXY = '/covers/wiki/';

function commonsThumb(file: string, width: number): string {
	let name: string;
	try {
		name = decodeURIComponent(file);
	} catch {
		name = file;
	}
	name = name.replace(/ /g, '_');
	name = name.charAt(0).toUpperCase() + name.slice(1);
	const hash = md5(name);
	// Как пишет сама Wikimedia: знаки , ; : @ & = + $ — без кодирования (иначе ещё один 301).
	const enc = encodeURIComponent(name).replace(/%(2C|3B|3A|40|26|3D|2B|24)/g, (_, h: string) =>
		String.fromCharCode(parseInt(h, 16))
	);
	const w = WIKI.find((s) => s >= width) ?? WIKI[WIKI.length - 1];
	return `${WIKI_PROXY}wikipedia/commons/thumb/${hash[0]}/${hash.slice(0, 2)}/${enc}/${w}px-${enc}`;
}

const YT_RE = /^(https:\/\/i\.ytimg\.com\/vi(?:_webp)?\/[\w-]+\/)(\w+)(\.\w+)$/;

/** Адрес той же картинки шириной не меньше width (если сервис такое умеет), иначе — исходный. */
export function imageAt(url: string, width: number): string {
	url = url.replace(LOCAL_RE, '');
	const fp = FILEPATH_RE.exec(url);
	if (fp) return commonsThumb(fp[1], width);
	const ol = OL_RE.exec(url);
	if (ol) return `${ol[1]}-${width <= 200 ? 'M' : 'L'}${ol[2]}`;
	if (TMDB_RE.test(url)) {
		const w = TMDB.find((s) => s >= width) ?? 1280;
		return url.replace(TMDB_RE, `$1w${w}/`);
	}
	const wiki = WIKI_RE.exec(url);
	if (wiki) {
		const max = Number(wiki[2]);
		const w = Math.min(WIKI.find((s) => s >= width) ?? max, max);
		return `${wiki[1].replace(/^https:\/\/(?:upload|thumb)\.wikimedia\.org\//, WIKI_PROXY)}${w}px-${wiki[3]}`;
	}
	const orig = WIKI_ORIG_RE.exec(url);
	if (orig) {
		const [, project, dir, file] = orig;
		const w = WIKI.find((s) => s >= width) ?? 1280;
		return `${WIKI_PROXY}wikipedia/${project}/thumb/${dir}${file}/${project === 'commons' ? w : Math.min(w, LOCAL_WIKI_MAX)}px-${file}`;
	}
	const yt = YT_RE.exec(url);
	if (yt) {
		const name = (YT.find(([s]) => s >= width) ?? YT[YT.length - 1])[1];
		return `${yt[1]}${name}${yt[3]}`;
	}
	return url;
}

/** Умеем ли менять размер этой картинки. */
export const resizable = (url: string) =>
	TMDB_RE.test(url) ||
	WIKI_RE.test(url) ||
	WIKI_ORIG_RE.test(url) ||
	YT_RE.test(url) ||
	OL_RE.test(url) ||
	FILEPATH_RE.test(url);

/**
 * src и srcset для картинки шириной около width CSS-пикселей: 1x и 2x (телефоны). sizes — сколько
 * она занимает на экране, если ширина зависит от экрана (баннер, плитка сетки).
 */
export function responsive(
	url: string | null | undefined,
	width: number
): { src: string | undefined; srcset: string | undefined } {
	if (!url) return { src: undefined, srcset: undefined };
	if (!resizable(url)) return { src: url, srcset: undefined };
	const one = imageAt(url, width);
	const two = imageAt(url, width * 2);
	return { src: one, srcset: one === two ? undefined : `${one} 1x, ${two} 2x` };
}

/** srcset с шириной (w) для картинок, ширина которых зависит от экрана; к нему — атрибут sizes. */
export function widthSet(url: string | null | undefined, widths: number[]): string | undefined {
	if (!url || !resizable(url)) return undefined;
	const seen = new Set<string>();
	return widths
		.map((w) => [imageAt(url, w), w] as const)
		.filter(([u]) => !seen.has(u) && !!seen.add(u))
		.map(([u, w]) => `${u} ${w}w`)
		.join(', ');
}

/**
 * Обложки, которые не показываем: Google Books (через наш прокси /covers/google/…) — решили от
 * них отказаться. В базе адреса пока лежат (551 книга); здесь они — как «нет обложки», плашка с
 * названием, и сайт к Google не ходит.
 */
const DROPPED_RE = /\/covers\/google\//;

/** Адрес обложки, если её показываем; иначе null. */
export const shownCover = (url: string | null | undefined): string | null =>
	url && !DROPPED_RE.test(url) ? url : null;
