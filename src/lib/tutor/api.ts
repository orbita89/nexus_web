// ИИ-преподаватель: обсуждения книги с ИИ на своём ключе пользователя (бэкенд: catalog::tutor).
// Всё — только вошедшему и только своё; страница книги статическая, поэтому всё по API в браузере.
import type { Api } from '#lib/api/client.ts';
import { ApiError, unwrap } from '#lib/api/errors.ts';
import type {
	SchemaAiThread,
	SchemaAiThreadDetail,
	SchemaUserAiProvider
} from '#lib/api/generated/catalog.ts';
import { entityHref } from '#lib/catalog/kinds.ts';
import type { SchemaEntityKind } from '#lib/api/generated/catalog.ts';
import { SseParser } from './sse.ts';

export type AiThread = SchemaAiThread;
export type AiThreadDetail = SchemaAiThreadDetail;
export type AiMessage = AiThreadDetail['messages'][number];
export type UserAiProvider = SchemaUserAiProvider;

/**
 * Что обсуждаем: книгу (старый путь, с читалкой), произведение любого вида, человека, тег или
 * жанр, студию.
 */
export type TutorTarget = 'book' | 'entity' | 'person' | 'tag' | 'studio';

export const listThreads = (api: Api, target: TutorTarget, slug: string) => {
	const params = { path: { slug } };
	const c = api.catalog;
	return unwrap(
		target === 'person'
			? c.GET('/api/v1/catalog/people/{slug}/tutor', { params })
			: target === 'tag'
				? c.GET('/api/v1/catalog/tags/{slug}/tutor', { params })
				: target === 'studio'
					? c.GET('/api/v1/catalog/studios/{slug}/tutor', { params })
					: target === 'entity'
						? c.GET('/api/v1/catalog/entities/{slug}/tutor', { params })
						: c.GET('/api/v1/catalog/books/{slug}/tutor', { params })
	);
};

export const createThread = (api: Api, target: TutorTarget, slug: string) => {
	const params = { path: { slug } };
	const c = api.catalog;
	return unwrap(
		target === 'person'
			? c.POST('/api/v1/catalog/people/{slug}/tutor', { params, body: {} })
			: target === 'tag'
				? c.POST('/api/v1/catalog/tags/{slug}/tutor', { params, body: {} })
				: target === 'studio'
					? c.POST('/api/v1/catalog/studios/{slug}/tutor', { params, body: {} })
					: target === 'entity'
						? c.POST('/api/v1/catalog/entities/{slug}/tutor', { params, body: {} })
						: c.POST('/api/v1/catalog/books/{slug}/tutor', { params, body: {} })
	);
};

/** Цель обсуждения из ответа API: ссылка и подпись (заполнено одно из полей). */
export function threadTarget(t: {
	entity?: { slug: string; title: string; kind: string } | null;
	person?: { slug: string; full_name: string } | null;
	tag?: { slug: string; name: string } | null;
	studio?: { slug: string; name: string } | null;
}): { target: TutorTarget; slug: string; title: string; href: string } | null {
	if (t.entity) {
		const book = t.entity.kind === 'book';
		return {
			target: book ? 'book' : 'entity',
			slug: t.entity.slug,
			title: t.entity.title,
			href: entityHref({ kind: t.entity.kind as SchemaEntityKind, slug: t.entity.slug })
		};
	}
	if (t.person)
		return {
			target: 'person',
			slug: t.person.slug,
			title: t.person.full_name,
			href: `/people/${t.person.slug}`
		};
	if (t.tag)
		return { target: 'tag', slug: t.tag.slug, title: t.tag.name, href: `/tags/${t.tag.slug}` };
	if (t.studio)
		return {
			target: 'studio',
			slug: t.studio.slug,
			title: t.studio.name,
			href: `/studios/${t.studio.slug}`
		};
	return null;
}

/** Подпись цели: книги и произведения — в кавычках, остальное — как есть. */
export const targetLabel = (target: TutorTarget, title: string) =>
	target === 'book' || target === 'entity' ? `«${title}»` : title;

export const getThread = (api: Api, id: string) =>
	unwrap(api.catalog.GET('/api/v1/catalog/tutor/{id}', { params: { path: { id } } }));

export const deleteThread = (api: Api, id: string) =>
	unwrap(api.catalog.DELETE('/api/v1/catalog/tutor/{id}', { params: { path: { id } } }));

export const listMyThreads = (api: Api, query: { limit?: number; offset?: number } = {}) =>
	unwrap(api.catalog.GET('/api/v1/catalog/me/tutor', { params: { query } }));

export const listProviders = (api: Api) =>
	unwrap(api.catalog.GET('/api/v1/catalog/me/ai-providers'));

/** Вопрос из читалки: выделенный фрагмент, глава, докуда дочитал. */
export interface Question {
	text: string;
	quote?: string | null;
	chapter?: string | null;
	fraction?: number | null;
}

/** Нет своего ключа ИИ — ответ 409 с кодом no_ai_provider: зовём в настройки. */
export class NoProviderError extends Error {}

/**
 * Задать вопрос; ответ приходит потоком — onDelta на каждый кусок. Возвращает id сохранённого
 * ответа. fetch — с токеном (authedFetch): EventSource не умеет POST и заголовки.
 */
export async function ask(
	fetch: (request: Request) => Promise<Response>,
	threadId: string,
	question: Question,
	onDelta: (text: string) => void,
	signal?: AbortSignal
): Promise<string> {
	const response = await fetch(
		new Request(`/api/v1/catalog/tutor/${encodeURIComponent(threadId)}/messages`, {
			method: 'POST',
			headers: { 'content-type': 'application/json', accept: 'text/event-stream' },
			body: JSON.stringify(question),
			signal
		})
	);
	if (!response.ok) {
		const body = await response.text().catch(() => '');
		if (response.status === 409 && body.includes('no_ai_provider')) throw new NoProviderError();
		let message = '';
		try {
			message = JSON.parse(body).error ?? '';
		} catch {
			// не JSON
		}
		throw new ApiError(response.status, message || null);
	}
	if (!response.body) throw new Error('пустой ответ');
	const reader = response.body.pipeThrough(new TextDecoderStream()).getReader();
	const parser = new SseParser();
	for (;;) {
		const { done, value } = await reader.read();
		if (done) break;
		for (const e of parser.push(value)) {
			const data = JSON.parse(e.data);
			if (e.event === 'delta') onDelta(data.text);
			else if (e.event === 'done') return data.id as string;
			else if (e.event === 'error') throw new Error(data.message || 'модель не ответила');
		}
	}
	throw new Error('ответ оборвался');
}
