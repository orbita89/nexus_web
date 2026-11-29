// Своя оценка и рецензия на карточке. Одно состояние на страницу: кнопка «Оценить» в шапке и
// форма рецензии в ленте пишут в одну рецензию (в API оценка и текст — одна запись). Только в
// браузере: на сервере сессии нет.
//
// Лениво: своя оценка для кнопки «Оценить» — из снимка «моего» (me.svelte.ts), сама рецензия
// (текст, спойлер) грузится, только когда нужна — дошли до ленты рецензий или открыли «Оценить»
// (want()), и перед записью (PUT заменяет запись целиком — текст не потеряем).
import { ApiError, errorMessage, unwrap } from '#lib/api/errors.ts';
import type { SchemaPutReview, SchemaReview } from '#lib/api/generated/social.ts';
import { api, session } from '#lib/auth/session.svelte.ts';
import { me } from '#lib/social/me.svelte.ts';

export class MyReviewState {
	review = $state<SchemaReview | null>(null);
	/** Знаем ли, есть ли своя рецензия (гостю — сразу «нет»). */
	loaded = $state(false);
	busy = $state(false);
	error = $state('');
	/** Открыта форма рецензии в ленте (её открывает и «Написать рецензию» у кнопки «Оценить»). */
	composing = $state(false);

	#slug: () => string;
	#onchange: () => void;
	/** Рецензию просили (want()): дошли до ленты или открыли «Оценить». */
	#wanted = $state(false);
	#loading: Promise<void> | null = null;

	/** Создавать при инициализации компонента. onchange — после любого изменения (сводка, лента). */
	constructor(slug: () => string, onchange: () => void) {
		this.#slug = slug;
		this.#onchange = onchange;
		$effect(() => {
			// Новая карточка или вход/выход — своя рецензия заново.
			void slug();
			this.review = null;
			this.error = '';
			this.composing = false;
			this.loaded = session.status === 'guest';
			this.#loading = null;
		});
		$effect(() => {
			if (this.#wanted && session.status === 'authed' && !this.loaded) void this.#load();
		});
	}

	/** Рецензия понадобится (лента на экране, открыли «Оценить») — загрузить, если ещё нет. */
	want() {
		this.#wanted = true;
	}

	#load(): Promise<void> {
		if (this.loaded || session.status !== 'authed') return Promise.resolve();
		const current = this.#slug();
		// Снимок «моего» знает, есть ли своя рецензия: нет — не спрашиваем (сервер ответил бы 404).
		if (me.ready && !me.entity(current).review) {
			this.review = null;
			this.loaded = true;
			return Promise.resolve();
		}
		return (this.#loading ??= unwrap(
			api.social.GET('/api/v1/social/entities/{slug}/review', {
				params: { path: { slug: current } }
			})
		)
			.then((review) => {
				if (current === this.#slug()) this.review = review;
			})
			.catch((e) => {
				if (current !== this.#slug()) return;
				if (!(e instanceof ApiError && e.status === 404)) this.error = errorMessage(e);
			})
			.finally(() => {
				if (current === this.#slug()) this.loaded = true;
				this.#loading = null;
			}));
	}

	/** Можно показывать свою оценку: рецензия загружена или есть снимок «моего». */
	get ready(): boolean {
		return this.loaded || (session.status === 'authed' && me.ready);
	}

	get rating(): number | null {
		if (this.loaded) return this.review?.rating ?? null;
		return me.entity(this.#slug()).rating ?? null;
	}

	/** Записать в снимок «моего» свою оценку после правки — кнопки и списки увидят сразу. */
	#remember() {
		me.patchEntity(this.#slug(), {
			rating: this.review?.rating ?? undefined,
			review: !!this.review
		});
	}

	async #run(action: () => Promise<void>): Promise<boolean> {
		this.busy = true;
		this.error = '';
		try {
			await action();
			this.#onchange();
			return true;
		} catch (e) {
			this.error = errorMessage(e);
			return false;
		} finally {
			this.busy = false;
		}
	}

	#put(body: SchemaPutReview) {
		return this.#run(async () => {
			this.review = await unwrap(
				api.social.PUT('/api/v1/social/entities/{slug}/review', {
					params: { path: { slug: this.#slug() } },
					body
				})
			);
			this.#remember();
		});
	}

	/** Поставить оценку; повторно ту же или null — снять. Текст рецензии не теряется. */
	async rate(n: number | null) {
		// PUT заменяет запись целиком: сначала узнать текст рецензии, если ещё не грузили.
		await this.#load();
		const rating = n === this.rating ? null : n;
		// Сняли оценку, а текста нет — рецензии не остаётся.
		if (rating === null && !this.review?.body) return this.remove();
		// PUT заменяет запись целиком: текст и галочку спойлера передаём как были.
		return this.#put({
			rating,
			body: this.review?.body ?? null,
			is_spoiler: this.review?.is_spoiler ?? false
		});
	}

	/** Сохранить текст рецензии, оценку (по умолчанию — текущую; null — без оценки) и спойлер. */
	write(
		body: string | null,
		rating: number | null = this.rating,
		isSpoiler = this.review?.is_spoiler ?? false
	) {
		if (!body && rating === null) {
			this.error = 'Поставьте оценку или напишите текст.';
			return Promise.resolve(false);
		}
		return this.#put({ rating, body, is_spoiler: !!body && isSpoiler });
	}

	remove() {
		return this.#run(async () => {
			await unwrap(
				api.social.DELETE('/api/v1/social/entities/{slug}/review', {
					params: { path: { slug: this.#slug() } }
				})
			);
			this.review = null;
			this.#remember();
		});
	}
}
