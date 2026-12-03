// Предзагрузка страницы при наведении — осторожно. Карточки и разделы — готовые файлы (nginx,
// HTML и __data.json с диска), поэтому заранее скачать страницу, на которую человек вот-вот
// нажмёт, дёшево и делает переход почти мгновенным. Но если водить мышью по сетке из сотни
// обложек, «наивная» предзагрузка выстрелит сотню запросов. Поэтому:
// - только после задержки курсора на ссылке (DWELL_MS): пробег по обложкам ничего не грузит;
// - не больше LIMIT предзагрузок за WINDOW_MS; превысили — выключено на COOLDOWN_MS;
// - одновременно — одна; уже загруженное — не повторяем;
// - не на сенсорных экранах (там нет наведения, а по касанию SvelteKit грузит сам — tap),
//   не при «экономии трафика» и на медленной сети;
// - только свои страницы: не внешние ссылки, не /admin, не скачивание, не data-sveltekit-preload-data="off".

export const DWELL_MS = 150;
export const LIMIT = 5;
export const WINDOW_MS = 10_000;
export const COOLDOWN_MS = 30_000;

/**
 * Счётчик «можно ли ещё предзагрузить» (чистая логика, без DOM — её проверяют тесты).
 * take(now) — true, если предзагрузка разрешена (и она засчитана).
 */
export class PreloadBudget {
	#times: number[] = [];
	#pausedUntil = 0;

	#limit: number;
	#windowMs: number;
	#cooldownMs: number;

	constructor(limit = LIMIT, windowMs = WINDOW_MS, cooldownMs = COOLDOWN_MS) {
		this.#limit = limit;
		this.#windowMs = windowMs;
		this.#cooldownMs = cooldownMs;
	}

	take(now: number): boolean {
		if (now < this.#pausedUntil) return false;
		this.#times = this.#times.filter((t) => now - t < this.#windowMs);
		if (this.#times.length >= this.#limit) {
			// Лимит исчерпан — человек явно «водит» по сетке: пауза, счёт заново после неё.
			this.#pausedUntil = now + this.#cooldownMs;
			this.#times = [];
			return false;
		}
		this.#times.push(now);
		return true;
	}
}

/** Ссылка подходит для предзагрузки: своя страница, не админка, не файл, не отключено. */
export function preloadableHref(
	a: {
		href: string;
		target?: string;
		hasAttribute(name: string): boolean;
		closest(s: string): unknown;
	},
	origin: string,
	current: string
): string | null {
	if (a.target && a.target !== '_self') return null;
	if (a.hasAttribute('download')) return null;
	if (a.closest('[data-sveltekit-preload-data="off"], [data-sveltekit-reload]')) return null;
	let url: URL;
	try {
		url = new URL(a.href);
	} catch {
		return null;
	}
	if (url.origin !== origin) return null;
	if (url.pathname === '/admin' || url.pathname.startsWith('/admin/')) return null;
	// Тот же адрес (якорь на этой же странице) — грузить нечего.
	if (url.pathname + url.search === current) return null;
	return url.pathname + url.search;
}

/** Разрешено ли вообще на этом устройстве и сети. */
export function preloadAllowed(): boolean {
	if (typeof matchMedia === 'undefined') return false;
	if (!matchMedia('(hover: hover) and (pointer: fine)').matches) return false;
	const net = (
		navigator as Navigator & { connection?: { saveData?: boolean; effectiveType?: string } }
	).connection;
	if (net?.saveData) return false;
	if (/(^|-)2g$|^3g$/.test(net?.effectiveType ?? '')) return false;
	return true;
}

/**
 * Включить на странице. preload — preloadData из $app/navigation. Возвращает отписку.
 */
export function startHoverPreload(preload: (href: string) => Promise<unknown>): () => void {
	if (!preloadAllowed()) return () => {};
	const budget = new PreloadBudget();
	const done = new Set<string>();
	let busy = false;
	let timer: ReturnType<typeof setTimeout> | undefined;
	let pending: Element | null = null;

	const cancel = () => {
		clearTimeout(timer);
		pending = null;
	};

	const onOver = (event: MouseEvent) => {
		const a = (event.target as Element | null)?.closest?.('a[href]') as HTMLAnchorElement | null;
		if (!a || a === pending) return;
		cancel();
		const href = preloadableHref(a, location.origin, location.pathname + location.search);
		if (!href || done.has(href)) return;
		pending = a;
		timer = setTimeout(() => {
			pending = null;
			if (busy || done.has(href) || !budget.take(Date.now())) return;
			busy = true;
			done.add(href);
			preload(href)
				.catch(() => done.delete(href))
				.finally(() => (busy = false));
		}, DWELL_MS);
	};

	const onOut = (event: MouseEvent) => {
		if (!pending) return;
		const to = event.relatedTarget as Node | null;
		if (to && pending.contains(to)) return;
		cancel();
	};

	document.addEventListener('mouseover', onOver, { passive: true });
	document.addEventListener('mouseout', onOut, { passive: true });
	return () => {
		cancel();
		document.removeEventListener('mouseover', onOver);
		document.removeEventListener('mouseout', onOut);
	};
}
