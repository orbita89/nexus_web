<script lang="ts">
	// Кнопки листания ленты — одни и те же у полосы постеров и у ленты серий. Кнопка не лежит на
	// карточке: у края лента гаснет в фон, кнопка стоит в этом затухании и наполовину вынесена за
	// ленту. Затухание — только там, где есть куда листать.
	//
	// По вертикали кнопка встаёт в середину картинки, а не всей карточки: подписи под постером
	// или под названием серии не должны сдвигать её вниз.
	let {
		track,
		label = 'Листать',
		/** Картинка карточки: по ней считается середина, на которой стоят кнопки. */
		mediaSelector = 'li a > div',
		/** Сколько карточек листаем за один клик — чем больше, тем чувствительнее скролл. */
		step = 2,
		/** Гасить край ленты в фон. Выключают там, где фон не однотонный: сплошная заливка даёт тёмную щель. */
		fade = true
	}: {
		track?: HTMLElement;
		label?: string;
		mediaSelector?: string;
		step?: number;
		fade?: boolean;
	} = $props();

	let box = $state<HTMLDivElement>();
	let atStart = $state(true);
	let atEnd = $state(false);
	/** Лента шире экрана — только тогда кнопки вообще нужны. */
	let scrollable = $state(false);
	/** Центр картинки от верха полосы. */
	let centerY = $state(0);

	function scroll(direction: -1 | 1) {
		if (!track) return;
		const first = track.querySelector('li') as HTMLElement | null;
		const cardStep = first
			? first.offsetWidth + (parseFloat(getComputedStyle(track).columnGap) || 0)
			: track.clientWidth / step;
		// Не больше, чем карточек видно целиком: иначе на узком экране (одна карточка) клик
		// перескакивает через одну.
		const visible = Math.max(1, Math.floor((track.clientWidth + 1) / cardStep));
		track.scrollBy({ left: direction * Math.min(step, visible) * cardStep, behavior: 'smooth' });
	}

	/** Края ленты, нужны ли кнопки и куда их ставить по вертикали. */
	$effect(() => {
		const el = track;
		if (!el) return;
		const update = () => {
			atStart = el.scrollLeft <= 8;
			atEnd = el.scrollLeft + el.clientWidth >= el.scrollWidth - 8;
			scrollable = el.scrollWidth > el.clientWidth + 2;
			if (fade) {
				// Затухание — маской самой ленты, а не заливкой поверх: маска прозрачна, и край
				// растворяется в любой фон, без шва и без видимых границ у подсветки карточек.
				const l = scrollable && !atStart ? 'transparent 0, #000 6rem' : '#000 0, #000 0';
				const r =
					scrollable && !atEnd ? '#000 calc(100% - 6rem), transparent 100%' : '#000 100%, #000 100%';
				el.style.maskImage = el.style.webkitMaskImage = `linear-gradient(to right, ${l}, ${r})`;
			}
			const media = el.querySelector(mediaSelector) as HTMLElement | null;
			if (media && box) {
				const card = media.getBoundingClientRect();
				centerY = card.top - box.getBoundingClientRect().top + card.height / 2;
			}
		};
		el.addEventListener('scroll', update, { passive: true });
		const observer = new ResizeObserver(update);
		observer.observe(el);
		update();
		return () => {
			el.removeEventListener('scroll', update);
			observer.disconnect();
		};
	});
</script>

<!-- Пустой слой поверх ленты: сама лента лежит в том же relative-контейнере, что и этот блок. -->
<div bind:this={box} class="pointer-events-none absolute inset-0">
	{#if scrollable && !atStart}
		<button
			type="button"
			class="pointer-events-auto absolute -left-2 z-20 flex size-10 -translate-y-1/2 items-center justify-center rounded-full bg-base-100/90 text-lg shadow-lg ring-1 ring-base-content/10 transition hover:bg-base-100 hover:text-primary hover:ring-primary/50"
			style="top: {centerY}px"
			aria-label="{label}: назад"
			onclick={() => scroll(-1)}>&lt;</button
		>
	{/if}
	{#if scrollable && !atEnd}
		<button
			type="button"
			class="pointer-events-auto absolute -right-2 z-20 flex size-10 -translate-y-1/2 items-center justify-center rounded-full bg-base-100/90 text-lg shadow-lg ring-1 ring-base-content/10 transition hover:bg-base-100 hover:text-primary hover:ring-primary/50"
			style="top: {centerY}px"
			aria-label="{label}: вперёд"
			onclick={() => scroll(1)}>&gt;</button
		>
	{/if}
</div>
