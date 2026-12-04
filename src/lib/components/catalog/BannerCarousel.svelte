<script lang="ts">
	import { imageAt, widthSet } from '#lib/catalog/image-size.ts';
	import type { Banner } from '#lib/catalog/banners.ts';
	import { isExternal } from '#lib/catalog/bannerHtml.ts';
	import { DEFAULT_THEME, FEATURED_THEMES } from '#lib/catalog/themes.ts';
	import BannerButtons from './BannerButtons.svelte';
	import BannerCustom from './BannerCustom.svelte';
	import BannerHtml from './BannerHtml.svelte';
	import BannerPosters from './BannerPosters.svelte';

	// Баннеры страницы (промо, новости) — карусель во всю ширину. Несколько — автопрокрутка
	// (пауза при наведении, фокусе и prefers-reduced-motion), точки и стрелки; один — без управления.
	// Пустой список — ничего не рисуем. Виды: image (только картинка со ссылкой, заголовок — в alt),
	// html (санитизированный content_html на фоне картинки или темы; устаревший slides — так же),
	// custom (готовая вёрстка в изолированном iframe). Кнопки — btn по style.
	let { banners }: { banners: Banner[] } = $props();

	const INTERVAL = 6000;
	/** Сколько копий слайдов с каждого края ленты: видны соседи центрального. */
	const CLONES = 2;
	const SWIPE = 40;

	let paused = $state(false);
	let reducedMotion = $state(false);

	const many = $derived(banners.length > 1);
	const n = $derived(banners.length);

	// Бесконечная лента: [копии хвоста, все баннеры, копии головы]. Лента едет transform-ом
	// (композитор, без перерисовки), а дойдя до копии, без анимации перескакивает на настоящий
	// слайд — поэтому с последнего на первый листается на один шаг, а не назад через все.
	const slides = $derived(
		many
			? [
					...Array.from({ length: CLONES }, (_, k) => banners[(n - CLONES + k + n * CLONES) % n]),
					...banners,
					...Array.from({ length: CLONES }, (_, k) => banners[k % n])
				]
			: banners
	);

	/** Позиция в ленте; настоящие слайды — CLONES … CLONES + n - 1. Старт со второго баннера. */
	let pos = $state(CLONES + 1);
	let animate = $state(true);
	let busy = false;
	let drag = $state(0);
	let dragFrom: number | null = null;

	const current = $derived((((pos - CLONES) % n) + n) % n);

	function step(delta: number) {
		if (busy || !many) return;
		busy = !reducedMotion;
		animate = !reducedMotion;
		pos += delta;
		if (reducedMotion) settle();
	}

	function go(index: number) {
		if (index !== current) step(index - current);
	}

	/** После анимации: стоим на копии — тихо переносимся на настоящий слайд. */
	function settle() {
		busy = false;
		if (pos >= CLONES && pos < CLONES + n) return;
		animate = false;
		pos = CLONES + current;
		requestAnimationFrame(() => requestAnimationFrame(() => (animate = true)));
	}

	function onTransitionEnd(e: TransitionEvent) {
		if (e.target === e.currentTarget && e.propertyName === 'transform') settle();
	}

	// Свайп и перетаскивание мышью по ленте.
	function onPointerDown(e: PointerEvent) {
		if (!many || busy) return;
		dragFrom = e.clientX;
	}
	function onPointerMove(e: PointerEvent) {
		if (dragFrom !== null) drag = e.clientX - dragFrom;
	}
	function onPointerUp() {
		if (dragFrom === null) return;
		const d = drag;
		dragFrom = null;
		drag = 0;
		if (Math.abs(d) > SWIPE) step(d < 0 ? 1 : -1);
		moved = Math.abs(d) >= 5;
	}
	/** Клик без перетаскивания — переход по ссылке центрального слайда. */
	let moved = false;
	function openCurrent() {
		if (moved) return void (moved = false);
		const href = banners[current]?.link_url;
		if (!href) return;
		if (isExternal(href)) window.open(href, '_blank', 'noopener');
		else location.assign(href);
	}

	$effect(() => {
		const media = window.matchMedia('(prefers-reduced-motion: reduce)');
		reducedMotion = media.matches;
		const update = () => (reducedMotion = media.matches);
		media.addEventListener('change', update);
		return () => media.removeEventListener('change', update);
	});

	$effect(() => {
		if (!many || paused || reducedMotion) return;
		const timer = setInterval(() => step(1), INTERVAL);
		return () => clearInterval(timer);
	});

	// Вертикальная картинка (постер) в широком баннере: обрезка оставляет «одни головы», а светлый
	// постер съедает текст. Такие рисуем постером целиком справа на размытом затемнённом фоне.
	// Узнаём по размеру после загрузки — у баннера размеров картинки нет.
	// Текст слайда: плашка-надзаголовок (subtitle) → крупный заголовок → описание → кнопка.
	let tall = $state<Record<string, boolean>>({});
	function measure(img: HTMLImageElement, id: string) {
		const check = () => {
			if (img.naturalWidth) tall[id] = img.naturalHeight > img.naturalWidth;
		};
		if (img.complete) check();
		else img.addEventListener('load', check, { once: true });
	}

	/** html-баннер с 3+ постерами в slides — витрина подборки (BannerPosters). */
	const wall = (b: Banner) => b.kind === 'html' && b.slides.filter((x) => x.image_url).length >= 3;

	// Тема баннера — те же пресеты, что у подборок (градиент и узор на токенах daisyUI).
	const themeOf = (b: Banner) => FEATURED_THEMES.find((t) => t.id === b.theme) ?? DEFAULT_THEME;
</script>

{#snippet linked(href: string | null | undefined, text: string)}
	{#if href && isExternal(href)}
		<a {href} target="_blank" rel="noopener" class="link link-hover">{text}</a>
	{:else if href}
		<a {href} class="link link-hover">{text}</a>
	{:else}
		{text}
	{/if}
{/snippet}

{#if banners.length}
	<section
		class={[
			'group relative mb-6',
			many
				? 'ml-[calc(50%-50vw)] w-screen [--w:88vw] sm:[--w:min(72vw,1100px)]'
				: 'overflow-hidden rounded-box ring-1 ring-base-300'
		]}
		aria-roledescription="carousel"
		aria-label="Баннеры"
		onmouseenter={() => (paused = true)}
		onmouseleave={() => (paused = false)}
		onfocusin={() => (paused = true)}
		onfocusout={() => (paused = false)}
	>
		<div class={many ? 'overflow-hidden py-1' : ''}>
			<!-- svelte-ignore a11y_no_static_element_interactions — свайп дублирует стрелки и точки -->
			<div
				class={[
					'flex',
					many && 'gap-4 will-change-transform select-none',
					many &&
						animate &&
						drag === 0 &&
						'transition-transform duration-700 ease-[cubic-bezier(.22,.8,.24,1)]',
					!many && 'w-full'
				]}
				style:transform={many
					? `translateX(calc((100vw - var(--w)) / 2 - ${pos} * (var(--w) + 1rem) + ${drag}px))`
					: undefined}
				ontransitionend={onTransitionEnd}
				onpointerdown={onPointerDown}
				onpointermove={onPointerMove}
				onpointerup={onPointerUp}
				onpointercancel={onPointerUp}
				onpointerleave={onPointerUp}
			>
				{#each slides as banner, k (`${k}:${banner.id}`)}
					{@const i = many ? (((k - CLONES) % n) + n) % n : k}
					{@const active = !many || k === pos}
					{@const theme = themeOf(banner)}
					<div
						class={[
							'relative shrink-0 overflow-hidden',
							many
								? 'w-(--w) rounded-[1.5rem] ring-1 ring-white/10 transition-[opacity,filter,scale] duration-700 ease-[cubic-bezier(.22,.8,.24,1)]'
								: 'w-full',
							// Соседние слайды — лишь намёк по краям: тише, чтобы не спорить с текущим и с шапкой раздела.
							many && !active && 'scale-[0.9] opacity-25 brightness-50 saturate-50',
							// Ниже, чем 16:9 на широком: баннер — витрина раздела, а не обложка страницы.
							many
								? 'aspect-[16/9] sm:aspect-[3/1]'
								: banner.kind === 'image' || banner.kind === 'custom'
									? 'aspect-[4/1]'
									: 'min-h-[8rem] sm:aspect-[4/1] sm:min-h-0'
						]}
						role="group"
						aria-roledescription="slide"
						aria-label="{i + 1} из {n}"
						aria-hidden={many && !active}
						inert={many && !active}
					>
						{#if many && (!active || banner.link_url)}
							<!-- Слой над слайдом: ловит свайп (iframe события не отдаёт); клик по соседу
							     листает к нему, по центральному — открывает ссылку баннера. -->
							<button
								type="button"
								class="absolute inset-0 z-10 cursor-pointer"
								aria-label={active ? banner.title : `Показать баннер ${i + 1}`}
								onclick={() => (moved ? (moved = false) : active ? openCurrent() : step(k - pos))}
							></button>
						{/if}
						{#if banner.kind === 'custom'}
							<BannerCustom html={banner.custom_html ?? ''} title={banner.title} eager={active} />
						{:else if wall(banner)}
							<BannerPosters {banner} {active} />
						{:else if banner.kind !== 'image'}
							<div
								class="relative h-full w-full bg-linear-to-br {banner.image_url
									? ''
									: theme.gradient}"
							>
								{#if banner.image_url}
									<img
										src={imageAt(banner.image_url, 780)}
										srcset={widthSet(banner.image_url, [500, 780, 1280])}
										sizes="(min-width: 40rem) min(72vw, 1100px), 92vw"
										fetchpriority={active ? 'high' : 'low'}
										alt=""
										class={[
											'absolute inset-0 h-full w-full object-cover',
											tall[banner.id] && 'scale-125 blur-3xl brightness-[0.45] saturate-150'
										]}
										loading={active ? 'eager' : 'lazy'}
										decoding="async"
										use:measure={banner.id}
									/>
									{#if tall[banner.id]}
										<img
											src={imageAt(banner.image_url, 500)}
											alt=""
											class="absolute top-1/2 right-4 aspect-2/3 h-[78%] -translate-y-1/2 rotate-2 rounded-xl object-cover shadow-[0_24px_60px_-12px_rgb(0_0_0/0.8)] ring-1 ring-white/20 max-sm:hidden sm:right-[7%]"
											loading="lazy"
											decoding="async"
										/>
									{/if}

									<div
										class="pointer-events-none absolute inset-0 bg-linear-to-r from-black/70 via-black/30 via-45% to-transparent to-70%"
									></div>
								{:else if theme.pattern}
									<div
										class="pointer-events-none absolute inset-0"
										style:background={theme.pattern}
									></div>
								{/if}
								<div
									class={[
										'relative flex h-full w-full flex-col justify-end px-5 pt-10 pb-5 sm:px-10 sm:pb-9',
										// Колонка текста не заходит на постер справа.
										tall[banner.id] && 'sm:pr-[34%]',
										// Тень — только под текстом: верх кадра чистый, раньше весь слайд тонул в чёрном.
										banner.image_url &&
											'bg-linear-to-t from-black/85 via-black/35 via-30% to-transparent to-60% text-white',
										banner.image_url && '[text-shadow:0_1px_3px_rgb(0_0_0/0.6)]'
									]}
								>
									{#if banner.subtitle}
										<p
											class="mb-2 w-fit rounded-md bg-white/15 px-2 py-0.5 text-[0.7rem] font-bold tracking-wider uppercase ring-1 ring-white/15 backdrop-blur-sm [text-shadow:none] sm:text-xs"
										>
											{banner.subtitle}
										</p>
									{/if}
									{#if banner.title}
										<h2
											class="text-2xl leading-[1.1] font-black tracking-tight text-balance sm:text-4xl"
										>
											{@render linked(banner.link_url, banner.title)}
										</h2>
									{/if}
									{#if banner.content_html}
										<BannerHtml
											html={banner.content_html}
											class="mt-2 line-clamp-2 max-w-xl text-sm opacity-85 sm:text-base"
										/>
									{/if}
									<BannerButtons buttons={banner.buttons} />
								</div>
							</div>
						{:else}
							{#snippet body()}
								{#if banner.image_url}
									<img
										src={imageAt(banner.image_url, 780)}
										srcset={widthSet(banner.image_url, [500, 780, 1280])}
										sizes="(min-width: 40rem) min(72vw, 1100px), 92vw"
										fetchpriority={active ? 'high' : 'low'}
										alt={banner.title}
										class="absolute inset-0 h-full w-full object-cover"
										loading={active ? 'eager' : 'lazy'}
										decoding="async"
									/>
								{:else}
									<div class="absolute inset-0 bg-linear-to-br {theme.gradient}"></div>
								{/if}
							{/snippet}
							{#if banner.buttons.length}
								<div class="relative h-full w-full">
									{@render body()}
									<div class="absolute right-0 bottom-0 px-5 pb-5 sm:px-8">
										<BannerButtons buttons={banner.buttons} />
									</div>
								</div>
							{:else if banner.link_url && isExternal(banner.link_url)}
								<a
									href={banner.link_url}
									target="_blank"
									rel="noopener"
									class="block h-full w-full"
								>
									{@render body()}
								</a>
							{:else if banner.link_url}
								<a href={banner.link_url} class="block h-full w-full">{@render body()}</a>
							{:else}
								{@render body()}
							{/if}
						{/if}
					</div>
				{/each}
			</div>
		</div>

		{#if many}
			<button
				type="button"
				class="absolute top-[calc(50%-0.625rem)] left-[calc((100vw-var(--w))/2-1.25rem)] z-10 grid size-10 -translate-y-1/2 place-items-center rounded-full bg-black/55 text-2xl leading-none text-white shadow-lg ring-1 ring-white/15 backdrop-blur-md transition group-hover:opacity-100 hover:scale-105 hover:bg-black/75 max-sm:hidden sm:opacity-0"
				aria-label="Предыдущий баннер"
				onclick={() => step(-1)}>‹</button
			>
			<button
				type="button"
				class="absolute top-[calc(50%-0.625rem)] right-[calc((100vw-var(--w))/2-1.25rem)] z-10 grid size-10 -translate-y-1/2 place-items-center rounded-full bg-black/55 text-2xl leading-none text-white shadow-lg ring-1 ring-white/15 backdrop-blur-md transition group-hover:opacity-100 hover:scale-105 hover:bg-black/75 max-sm:hidden sm:opacity-0"
				aria-label="Следующий баннер"
				onclick={() => step(1)}>›</button
			>
		{/if}
	</section>
{/if}
