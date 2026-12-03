import type { SchemaEntityKind } from '#lib/api/generated/catalog.ts';
import { buildFeaturedUrl } from '#lib/social/featured.ts';
import { tagCount, type TagEntry } from './tags.ts';

// Данные главной для статики. Раньше в HTML уходили ответы API целиком: у работы — IMDb,
// оригинальное название, статус; у человека — десяток «лучших работ» с постерами; у подборки —
// обои, владелец, лайки; у тега — описание и id. Из ~88 КБ данных на экране было меньше трети.
// Здесь — только поля, которые главная рисует, и столько штук, сколько она показывает.

/** Работа на главной: афиша, плитки разделов, «Актуальное». rating — средняя Кассандры. */
export interface HomeWork {
	slug: string;
	kind: SchemaEntityKind;
	title: string;
	cover_url: string | null;
	release_date?: string | null;
	rating?: number;
}

type Work = Omit<HomeWork, 'rating' | 'release_date' | 'cover_url'> & {
	id?: string;
	cover_url?: string | null;
	release_date?: string | null;
	nexus_rating?: { average?: number | null } | null;
};

export const homeWork = (e: Work): HomeWork => ({
	slug: e.slug,
	kind: e.kind,
	title: e.title,
	cover_url: e.cover_url ?? null,
	...(e.release_date && { release_date: e.release_date }),
	...(e.nexus_rating?.average && { rating: e.nexus_rating.average })
});

/** Люди: сначала с фото — карточка с инициалами рядом с портретами выглядит дырой. */
export function homeFaces<P extends { slug: string; full_name: string; photo_url?: string | null }>(
	people: readonly P[],
	limit: number
) {
	return [...people.filter((p) => p.photo_url), ...people.filter((p) => !p.photo_url)]
		.slice(0, limit)
		.map((p) => ({
			slug: p.slug,
			full_name: p.full_name,
			photo_url: p.photo_url ?? null
		}));
}

type Collection = Parameters<typeof buildFeaturedUrl>[0] & {
	id: string;
	slug?: string | null;
	is_featured: boolean;
	title: string;
	description?: string | null;
	preview?: { kind: string; title: string; cover_url?: string | null }[] | null;
};

/** Подборки: редакции, затем новые публичные (без повторов и пустых), у каждой — три обложки. */
export function homeCollections(lists: readonly (readonly Collection[])[], limit: number) {
	return [
		...new Map(
			lists
				.flat()
				.filter((c) => c.preview?.length)
				.map((c) => [c.id, c])
		).values()
	]
		.slice(0, limit)
		.map((c) => ({
			href: buildFeaturedUrl(c),
			title: c.title,
			description: c.description ?? null,
			preview: (c.preview ?? []).slice(0, 3).map((e) => ({
				kind: e.kind,
				title: e.title,
				cover_url: e.cover_url ?? null
			}))
		}));
}

/** Тег в чипах и бегущей строке: имя и ссылка (kind — жанр или тема). */
export const homeTag = (t: Pick<TagEntry, 'slug' | 'name' | 'kind'>) => ({
	slug: t.slug,
	name: t.name,
	kind: t.kind
});

/** Плитка жанра: тег, раздел и готовый счётчик («52 165 фильмов») — без чисел других разделов. */
export const homeGenre = ({ tag, kind }: { tag: TagEntry; kind: SchemaEntityKind }) => ({
	tag: homeTag(tag),
	kind,
	count: tagCount(tag, kind)
});

/** Кадров афиши на раздел: 3 фильма, 3 сериала, 3 книги… */
export const SPOTS_PER_KIND = 3;

/**
 * Работы раздела, которые главная правда покажет: кадры афиши (первые с обложкой), «Актуальное»
 * (первые три после них), обложки плитки и мозаика (шесть лучших по оценке). Порядок исходный —
 * выбор на странице (тот же код) даёт тот же результат, а лишние работы в HTML не идут.
 */
export function shownWorks(items: readonly HomeWork[]): HomeWork[] {
	const covered = items.filter((e) => e.cover_url);
	const spots = covered.slice(0, SPOTS_PER_KIND);
	const keep = new Set<HomeWork>([
		...spots,
		...items.filter((e) => !spots.includes(e)).slice(0, 3),
		...covered.slice(1, 4),
		...covered.toSorted((a, b) => (b.rating ?? 0) - (a.rating ?? 0)).slice(0, 6)
	]);
	return items.filter((e) => keep.has(e));
}

/** Канал: название, участники и живость (activityLabel). */
export const homeRoom = (r: {
	slug: string;
	title: string;
	members_count: number;
	messages_24h?: number | null;
	last_message_at?: string | null;
}) => ({
	slug: r.slug,
	title: r.title,
	members_count: r.members_count,
	messages_24h: r.messages_24h ?? null,
	last_message_at: r.last_message_at ?? null
});
