import type { Action } from 'svelte/action';

/**
 * Вызывает `run`, когда элемент подходит к экрану (за 600px до него). Для «Показать ещё», которое
 * срабатывает само при прокрутке. Параметры меняются — наблюдение начинается заново: если после
 * подгрузки элемент всё ещё на виду, `run` вызовется снова. `off` (идёт загрузка, ошибка) — пауза.
 */
export const whenVisible: Action<HTMLElement, { run: () => void; off?: boolean }> = (node, opts) => {
	let observer: IntersectionObserver | undefined;
	const start = (o: { run: () => void; off?: boolean }) => {
		observer?.disconnect();
		if (o.off || typeof IntersectionObserver === 'undefined') return;
		observer = new IntersectionObserver(
			(entries) => {
				if (entries.some((e) => e.isIntersecting)) o.run();
			},
			{ rootMargin: '0px 0px 600px 0px' }
		);
		observer.observe(node);
	};
	start(opts);
	return { update: start, destroy: () => observer?.disconnect() };
};
