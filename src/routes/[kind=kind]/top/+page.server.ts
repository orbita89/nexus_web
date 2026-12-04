import { error } from '@sveltejs/kit';
import { publicApi } from '#lib/api/client.ts';
import { kindBySlug } from '#lib/catalog/kinds.ts';
import {
	ANIME_KINDS,
	ANIME_TAG,
	ANIME_TOP_SIZE,
	TOP_SIZE,
	hasTop,
	topList
} from '#lib/catalog/top.ts';
import type { PageServerLoad } from './$types';

// Топ раздела (/films/top) — статика, как сам раздел: HTML и __data.json на диске
// (server/isr.js), nginx отдаёт файл; перерисовка — таймером вместе с разделами. В данных —
// только поля плиток и оценки (src/lib/catalog/top.ts).
export const prerender = 'auto';

export const load: PageServerLoad = async ({ fetch, url, params }) => {
	const section = kindBySlug(params.kind);
	if (!section || !hasTop(section.kind)) error(404, 'У этого раздела нет топа.');
	const api = publicApi(fetch, url);
	const [top, anime] = await Promise.all([
		topList(api, section.kind, TOP_SIZE),
		ANIME_KINDS.includes(section.kind)
			? topList(api, section.kind, ANIME_TOP_SIZE, ANIME_TAG).catch(() => null)
			: null
	]);
	// Пустой топ — индекс поиска не готов: в статику такое не пишем (503 — старый файл остаётся).
	if (!top.items.length) error(503, 'Каталог временно недоступен.');
	return {
		section: { slug: section.slug, kind: section.kind, title: section.title },
		top: top.items,
		anime: anime?.items.length ? anime.items : null,
		ratings: { ...anime?.ratings, ...top.ratings }
	};
};
