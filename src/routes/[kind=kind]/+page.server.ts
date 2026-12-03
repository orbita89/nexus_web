import { error } from '@sveltejs/kit';
import { publicApi } from '#lib/api/client.ts';
import { safeBanners } from '#lib/catalog/banners.ts';
import { loadSection } from '#lib/catalog/section.ts';
import { slim } from '#lib/catalog/person-page.ts';
import type { PageServerLoad } from './$types';

// Раздел без фильтров (/films, /series, …) — статика: первые карточки «Рекомендуемых» с
// оценками, теги для фильтра и размер архива. HTML и __data.json на диске (server/isr.js), отдаёт
// nginx; Node перерисовывает раз в ISR_SECTIONS_REFRESH_SEC (10 минут) и из админки.
//
// Адрес (query) не читаем: nginx отдаёт файл без его учёта, а смена фильтра тогда не
// перезапрашивает __data.json. Фильтры, порядок, поиск — в браузере (+page.svelte).
export const prerender = 'auto';

export const load: PageServerLoad = async ({ fetch, url, params, untrack }) => {
	// untrack: от адреса берём только домен — смена фильтра (query) не перезапрашивает __data.json.
	const origin = untrack(() => url.origin);
	const section = new URL(`/${params.kind}`, origin);
	// Баннеры — только здесь, на страницах разделов каталога (docs/banners.md): у карточек,
	// людей, главной и прочих страниц их нет, и запрос к API за ними там не делается.
	const [data, banners] = await Promise.all([
		loadSection(fetch, section, params.kind),
		safeBanners(publicApi(fetch, section), section.pathname)
	]);
	// Сбой поиска не должен попасть в статику: ни ошибкой на странице, ни пустой выдачей (раздел
	// без фильтров пустым не бывает — пусто значит, что индекс поиска ещё не готов).
	if (data.list.error) error(503, data.list.error);
	if (!data.list.data?.items.length) error(503, 'Каталог временно недоступен.');
	// В статику — только поля плитки (без IMDb, оригинального названия, статуса): оценки и так
	// отдельно (ratings), «Показать ещё» догружает следующие страницы из браузера.
	const list = { ...data.list, data: { ...data.list.data, items: data.list.data.items.map(slim) } };
	return { ...data, list, banners };
};
