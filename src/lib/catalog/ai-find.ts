// Поиск по описанию силами ИИ: модель называет подходящие работы, каталог их находит.
// Отдельного запроса «описание → работы» на бэкенде нет, поэтому идём через чат с ИИ (тот же, что
// «Обсудить с ИИ», на ключе пользователя): временное обсуждение тега — вопрос — ответ — удаляем.
// Чего в каталоге не нашлось, показываем отдельно: «ИИ советует, но у нас этого пока нет».
import type { Api } from '#lib/api/client.ts';
import { unwrap } from '#lib/api/errors.ts';
import type { SchemaEntityKind } from '#lib/api/generated/catalog.ts';
import { ask, createThread, deleteThread } from '#lib/tutor/api.ts';

export type FindKind = Extract<SchemaEntityKind, 'movie' | 'series' | 'book' | 'game' | 'painting'>;
const FIND_KINDS: readonly FindKind[] = ['movie', 'series', 'book', 'game', 'painting'];

/** Что назвал ИИ. */
export interface Suggestion {
	title: string;
	original?: string;
	year?: number;
	kind?: FindKind;
	why?: string;
}

/** Сколько работ просим у модели. */
// Ответ модели на бэкенде ограничен 700 токенами (prompt::ANSWER_TOKENS), и «думающие» модели
// тратят их на рассуждения — тогда текст пуст («модель вернула пустой ответ»). Поэтому список
// короткий, а на пустой ответ — второй заход с тремя работами.
export const SUGGESTIONS = 5;
const RETRY_SUGGESTIONS = 3;

export function findPrompt(query: string, n = SUGGESTIONS): string {
	return [
		'Ты помогаешь найти произведения по описанию. Не обсуждай тему этой беседы — только подбор.',
		'Не рассуждай и не размышляй вслух — отвечай сразу, коротко.',
		`Запрос пользователя: «${query.trim()}».`,
		`Назови до ${n} реально существующих произведений, которые лучше всего подходят.`,
		'Ответь ТОЛЬКО JSON-массивом, без пояснений и без ```:',
		'[{"title":"название по-русски","original":"оригинальное название","year":1999,' +
			'"kind":"movie|series|book|game|painting","why":"до 6 слов, почему подходит"}]'
	].join('\n');
}

/** Достаёт массив из ответа модели: терпит ```json, текст вокруг и лишние поля. */
export function parseSuggestions(text: string): Suggestion[] {
	const start = text.indexOf('[');
	const end = text.lastIndexOf(']');
	if (start < 0 || end <= start) return [];
	let raw: unknown;
	try {
		raw = JSON.parse(text.slice(start, end + 1));
	} catch {
		return [];
	}
	if (!Array.isArray(raw)) return [];
	const out: Suggestion[] = [];
	for (const item of raw) {
		if (!item || typeof item !== 'object') continue;
		const r = item as Record<string, unknown>;
		const title = typeof r.title === 'string' ? r.title.trim() : '';
		if (!title) continue;
		const year = Number(r.year);
		out.push({
			title,
			original: typeof r.original === 'string' && r.original.trim() ? r.original.trim() : undefined,
			year: Number.isInteger(year) && year > 0 ? year : undefined,
			kind: FIND_KINDS.find((k) => k === r.kind),
			why: typeof r.why === 'string' && r.why.trim() ? r.why.trim() : undefined
		});
		if (out.length === 8) break;
	}
	return out;
}

const norm = (s: string) =>
	s
		.toLowerCase()
		.replace(/ё/g, 'е')
		.replace(/[^\p{L}\p{N}]+/gu, ' ')
		.trim();

/** Подходит ли строка выдачи к названной работе: то же название и год ±1 (если оба известны). */
export function sameWork(
	hit: { title: string; original_title?: string | null; release_date?: string | null },
	s: Suggestion
): boolean {
	const names = [s.title, s.original].filter(Boolean).map((n) => norm(n!));
	const titles = [hit.title, hit.original_title].filter(Boolean).map((n) => norm(n!));
	if (!titles.some((t) => names.includes(t))) return false;
	const y = Number(hit.release_date?.slice(0, 4));
	return !s.year || !y || Math.abs(y - s.year) <= 1;
}

/** Спросить ИИ: текст ответа целиком. Временное обсуждение удаляется в любом случае. */
export async function askForSuggestions(
	api: Api,
	fetch: (request: Request) => Promise<Response>,
	tagSlug: string,
	query: string,
	signal?: AbortSignal
): Promise<Suggestion[]> {
	const thread = await createThread(api, 'tag', tagSlug);
	try {
		for (const n of [SUGGESTIONS, RETRY_SUGGESTIONS]) {
			let text = '';
			try {
				await ask(fetch, thread.id, { text: findPrompt(query, n) }, (d) => (text += d), signal);
			} catch (e) {
				// Пустой ответ — модель ушла в рассуждения; со списком короче — ещё раз.
				if (n !== RETRY_SUGGESTIONS && e instanceof Error && /пуст/.test(e.message)) continue;
				throw e;
			}
			const list = parseSuggestions(text);
			if (list.length || n === RETRY_SUGGESTIONS) return list;
		}
		return [];
	} finally {
		deleteThread(api, thread.id).catch(() => {});
	}
}

/** Найти названную работу в каталоге: по русскому названию, затем по оригинальному. */
export async function findInCatalog(api: Api, s: Suggestion) {
	for (const q of [s.title, s.original].filter(Boolean) as string[]) {
		const page = await unwrap(
			api.catalog.GET('/api/v1/catalog/search', {
				params: { query: { q, kind: s.kind ? [s.kind] : undefined, limit: 5 } }
			})
		).catch(() => null);
		const hit = page?.items.find((h) => sameWork(h, s));
		if (hit) return hit;
	}
	return null;
}
