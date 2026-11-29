// «Блок почти на экране»: запрос нижнего блока страницы уходит, только если до него долистали.
// Использование: `const near = new Near();` → `<section bind:this={near.el}>`; `near.ready` —
// подошёл к экрану (за `margin`). Без IntersectionObserver (старые браузеры) — сразу готов.
export class Near {
	el = $state<HTMLElement>();
	ready = $state(false);

	constructor(margin = '400px 0px') {
		$effect(() => {
			const el = this.el;
			if (!el || this.ready) return;
			if (typeof IntersectionObserver === 'undefined') {
				this.ready = true;
				return;
			}
			const observer = new IntersectionObserver(
				(entries) => {
					if (entries.some((e) => e.isIntersecting)) this.ready = true;
				},
				{ rootMargin: margin }
			);
			observer.observe(el);
			return () => observer.disconnect();
		});
	}
}
