import type { SchemaEntitySummary } from '#lib/api/generated/catalog.ts';
import { filmography, WORKS_SHOWN } from './labels.ts';

// Данные страницы человека для статики. Людей сотни тысяч, а у известных — по 100–200 работ:
// раньше в HTML уходили все работы со всеми полями (у Сэмюэла Л. Джексона — 23 из 28 КБ), хотя
// на экране по WORKS_SHOWN в вкладке. Теперь сервер отдаёт по WORKS_SHOWN работ на роль, у каждой —
// только поля плитки, и общее число; «Показать всех» догружает остальное (fullFilmography).

/** Поля плитки (как CardEntity в EntityCard.svelte; тип здесь — модуль читается и вне Svelte). */
export type CardEntity = Pick<
	SchemaEntitySummary,
	'id' | 'slug' | 'kind' | 'title' | 'cover_url' | 'release_date'
> & {
	cover_width?: number | null;
	cover_height?: number | null;
	authors?: { slug: string; name: string }[];
};

/** Работа человека в своей роли: плитка и подпись (персонаж). */
export interface PersonWork {
	entity: CardEntity;
	caption?: string;
}

export interface PersonRole {
	role: string;
	title: string;
	/** Сколько всего работ в роли (в works — первые WORKS_SHOWN). */
	total: number;
	works: PersonWork[];
}

type Entity = CardEntity & Record<string, unknown>;
type Credit = { entity: Entity; role: string; character_name?: string | null };

/** Только поля, которые нужны плитке (EntityCard): остальное в HTML не тащим. */
export const slim = (e: Entity): CardEntity => ({
	id: e.id,
	slug: e.slug,
	kind: e.kind,
	title: e.title,
	cover_url: e.cover_url,
	release_date: e.release_date,
	cover_width: e.cover_width ?? null,
	cover_height: e.cover_height ?? null,
	// Авторы книги — плитка подписывает ими книгу (есть в рядах книг, у людей — нет).
	...(Array.isArray(e.authors) && { authors: e.authors as { slug: string; name: string }[] })
});

/** Абзац биографии «🎬Главные проекты🎬: «…» (год), …». */
export const isBioHead = (p: string, head: string) =>
	new RegExp(`^\\s*\\p{Extended_Pictographic}*\\s*${head}`, 'u').test(p);

/** «Главные проекты» из биографии — работы человека, найденные по названию и году. */
export function topWorksOf(bio: string | null | undefined, credits: Credit[]): CardEntity[] {
	const para = (bio ?? '').split(/\n\s*\n/).find((p) => isBioHead(p, 'Главные проекты'));
	if (!para) return [];
	const all = [...new Map(credits.map((c) => [c.entity.id, c.entity])).values()];
	const found: Entity[] = [];
	for (const m of para.matchAll(/«([^»]+)»(?:\s*\((\d{4})\))?/g)) {
		const title = m[1].trim().toLowerCase();
		const hit = all.find(
			(e) =>
				e.title.toLowerCase() === title &&
				(!m[2] || !e.release_date || e.release_date.startsWith(m[2]))
		);
		if (hit && !found.includes(hit)) found.push(hit);
	}
	return found.map(slim);
}

/** Все работы по ролям — для «Показать всех» (из полного ответа API). */
export function fullFilmography(credits: Credit[]): PersonRole[] {
	return filmography(credits).map((r) => ({
		role: r.role,
		title: r.title,
		total: r.works.length,
		works: r.works.map((w) => ({ entity: slim(w.entity), caption: w.caption }))
	}));
}

/**
 * Облегчённые данные страницы: роли по WORKS_SHOWN работ, «Главные проекты», оценки — только
 * показанных работ; полный список credits из человека убран.
 */
export function personPage<
	P extends {
		bio?: string | null;
		credits: Credit[];
		entity_ratings: Record<string, unknown>;
	}
>(person: P) {
	const roles = fullFilmography(person.credits).map((r) => ({
		...r,
		works: r.works.slice(0, WORKS_SHOWN)
	}));
	const topWorks = topWorksOf(person.bio, person.credits);
	const shown = new Set([
		...roles.flatMap((r) => r.works.map((w) => w.entity.slug)),
		...topWorks.map((e) => e.slug)
	]);
	const entity_ratings = Object.fromEntries(
		Object.entries(person.entity_ratings).filter(([slug]) => shown.has(slug))
	) as P['entity_ratings'];
	return { person: { ...person, credits: [], entity_ratings }, roles, topWorks };
}
