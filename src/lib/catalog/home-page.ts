import type { SchemaEntityKind } from '#lib/api/generated/catalog.ts';
import type { TagEntry } from './tags.ts';

// Данные главной для статики. Раньше в HTML уходили ответы API целиком: у работы — IMDb,
// оригинальное название, статус; у человека — десяток «лучших работ» с постерами; у подборки —
// обои, владелец, лайки; у тега — описание и id. Из ~88 КБ данных на экране было меньше трети.
// Здесь — только поля, которые главная рисует, и столько штук, сколько она показывает.

/** Работа на главной: афиша, плитки разделов, «Актуальное». rating — средняя Кассандры. */
export interface HomeWork {
	id: string;
	slug: string;
	kind: SchemaEntityKind;
	title: string;
	cover_url: string | null;
	release_date?: string | null;
	rating?: number;
}

type Work = Omit<HomeWork, 'rating' | 'release_date' | 'cover_url'> & {
	cover_url?: string | null;
	release_date?: string | null;
	nexus_rating?: { average?: number | null } | null;
};

export const homeWork = (e: Work): HomeWork => ({
	id: e.id,
	slug: e.slug,
	kind: e.kind,
	title: e.title,
	cover_url: e.cover_url ?? null,
	...(e.release_date && { release_date: e.release_date }),
	...(e.nexus_rating?.average && { rating: e.nexus_rating.average })
});

/** Люди: сначала с фото — карточка с инициалами рядом с портретами выглядит дырой. */
export function homeFaces<
	P extends { id: string; slug: string; full_name: string; photo_url?: string | null }
>(people: readonly P[], limit: number) {
	return [...people.filter((p) => p.photo_url), ...people.filter((p) => !p.photo_url)]
		.slice(0, limit)
		.map((p) => ({
			id: p.id,
			slug: p.slug,
			full_name: p.full_name,
			photo_url: p.photo_url ?? null
		}));
}

type Collection = {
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
			id: c.id,
			slug: c.slug ?? null,
			is_featured: c.is_featured,
			title: c.title,
			description: c.description ?? null,
			preview: (c.preview ?? []).slice(0, 3).map((e) => ({
				kind: e.kind,
				title: e.title,
				cover_url: e.cover_url ?? null
			}))
		}));
}

/** Тег: имя, ссылка и числа по разделам (счётчик плитки жанра); описание и id не нужны. */
export const homeTag = (t: TagEntry): TagEntry =>
	({
		slug: t.slug,
		name: t.name,
		kind: t.kind,
		entities_count: t.entities_count,
		...(t.by_kind && { by_kind: t.by_kind })
	}) as TagEntry;

/** Канал: название, участники и живость (activityLabel). */
export const homeRoom = (r: {
	id: string;
	slug: string;
	title: string;
	members_count: number;
	messages_24h?: number | null;
	last_message_at?: string | null;
}) => ({
	id: r.id,
	slug: r.slug,
	title: r.title,
	members_count: r.members_count,
	messages_24h: r.messages_24h ?? null,
	last_message_at: r.last_message_at ?? null
});
