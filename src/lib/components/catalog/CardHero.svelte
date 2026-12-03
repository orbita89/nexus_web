<script lang="ts">
	import { imageAt } from '#lib/catalog/image-size.ts';
	import { onMount, type Snippet } from 'svelte';
	import type { SchemaEntityKind } from '#lib/api/generated/catalog.ts';
	import type { TrailerSource } from '#lib/catalog/trailer.ts';

	// Шапка карточки как у Okko: трейлер — не плеер, а фон страницы. Сам запускается без звука,
	// идёт по кругу; звук, пауза и полный экран — нашими кнопками. Поверх — информация (children):
	// на десктопе слева на затемнении, на телефоне — под видео. Нет трейлера, он не запустился или
	// включено «уменьшить движение» — фон из размытой обложки, без постера.
	//
	// Здесь — только обложка и кнопка «Трейлер». Видео, общение с плеером и его кнопки —
	// в TrailerStage: его код грузится, только когда трейлер запускают (не в первые секунды).
	let {
		sources,
		title,
		kind,
		coverUrl,
		children
	}: {
		sources: TrailerSource[];
		title: string;
		kind: SchemaEntityKind;
		coverUrl?: string | null;
		children: Snippet;
	} = $props();

	let root = $state<HTMLElement>();
	/** Трейлер запущен (сам или кнопкой) — монтируем TrailerStage. */
	let started = $state(false);
	/** Ни один источник не заиграл — остаётся обложка, кнопки «Трейлер» больше нет. */
	let failed = $state(false);
	let fullscreen = $state(false);

	// Сам трейлер стартует, только когда это не мешает. Кнопка «Трейлер» — для остальных случаев
	// и когда автозапуск заблокирован браузером.
	function startTrailer() {
		if (!sources.length) return;
		started = true;
	}

	onMount(() => {
		const onFullscreen = () => (fullscreen = document.fullscreenElement === root);
		document.addEventListener('fullscreenchange', onFullscreen);
		const stop = () => document.removeEventListener('fullscreenchange', onFullscreen);
		if (!sources.length) return stop;
		// Не на телефоне (сенсор — экономим трафик и батарею), без «меньше движения» и «экономии
		// трафика», не на медленной сети. Плеер (~1 МБ скриптов YouTube) и наш код к нему грузим,
		// когда браузер освободился после загрузки страницы, а не в первые секунды.
		const net = (
			navigator as Navigator & { connection?: { saveData?: boolean; effectiveType?: string } }
		).connection;
		const autoplay =
			!matchMedia('(prefers-reduced-motion: reduce)').matches &&
			!matchMedia('(pointer: coarse)').matches &&
			!net?.saveData &&
			!/(^|-)2g$|^3g$/.test(net?.effectiveType ?? '');
		if (!autoplay) return stop;
		let idle: number | undefined;
		const later = () =>
			(idle =
				'requestIdleCallback' in window
					? requestIdleCallback(startTrailer, { timeout: 3000 })
					: (setTimeout(startTrailer, 1500) as unknown as number));
		if (document.readyState === 'complete') later();
		else addEventListener('load', later, { once: true });
		return () => {
			removeEventListener('load', later);
			if (idle !== undefined) {
				if ('cancelIdleCallback' in window) cancelIdleCallback(idle);
				else clearTimeout(idle);
			}
			stop();
		};
	});

	const fade =
		'[mask-image:linear-gradient(to_bottom,#000_62%,transparent_100%)] [-webkit-mask-image:linear-gradient(to_bottom,#000_62%,transparent_100%)]';
</script>

<section
	bind:this={root}
	class={[
		// Своего фона у шапки нет: под растворяющимся низом кадра должен просвечивать фон
		// страницы со свечением, иначе маска упирается в плоский base-100 и стык остаётся виден.
		'relative',
		fullscreen && 'bg-base-100',
		// Во всю ширину страницы из контейнера — сдвигом на половину. Ширина — 100cqw (контейнер
		// страницы в +layout.svelte), а не 100vw: справа закреплена панель чата, и по 100vw шапка
		// уезжала бы влево на половину её ширины, обрезая название и кнопки. В полном экране сдвиг
		// снимаем: иначе браузер ставит элемент в 0,0, а translate уводит половину плеера за край.
		fullscreen ? 'h-screen w-screen' : 'left-1/2 -mt-6 mb-8 w-[100cqw] -translate-x-1/2'
	]}
	aria-label="Шапка: {title}"
>
	<!-- Фон: видео или размытая обложка. На телефоне — полоса 16:9, на десктопе — под текстом. -->
	<div
		class={[
			'relative w-full overflow-hidden',
			// В полном экране — весь экран и на телефоне. С трейлером — кадр 16:9 (на десктопе до
			// 82vh), без него — невысокая полоса фона.
			fullscreen
				? 'h-screen'
				: sources.length
					? 'aspect-video md:aspect-auto md:h-[min(56.25vw,82vh)] md:min-h-[30rem]'
					: 'h-40 md:h-[26rem]'
		]}
	>
		<!-- Под маской — только изображение: низ кадра растворяется в странице, а не гаснет в плоский
		     base-100 (иначе на стыке со свечением фона видна прямая линия). Кнопки — снаружи. -->
		<div class={['absolute inset-0 bg-black', !fullscreen && fade]}>
			{#if coverUrl}
				<!-- Размыто в 3xl (64 px) — детали не видны, хватает самой маленькой версии (TMDB w92,
				     ~3 КБ). Это первая картинка экрана (LCP на телефоне): чем меньше, тем раньше. -->
				<img
					src={imageAt(coverUrl, 92)}
					alt=""
					class="absolute inset-0 h-full w-full scale-125 object-cover opacity-50 blur-3xl"
				/>
			{:else}
				<div
					class={[
						'absolute inset-0 bg-linear-to-br via-base-200 to-base-100',
						{
							'from-primary/30': kind === 'movie',
							'from-secondary/30': kind === 'series',
							'from-accent/25': kind === 'book',
							'from-info/25': kind === 'game'
						}
					]}
				></div>
			{/if}
		</div>

		{#if started && root}
			{#await import('./TrailerStage.svelte') then { default: TrailerStage }}
				<TrailerStage {sources} {title} {root} {fullscreen} bind:failed />
			{/await}
		{/if}

		<!-- Затемнение к фону страницы: снизу и слева — под текст. В полном экране — только видео.
		     Поверх видео, под кнопками (у них z-20). -->
		{#if !fullscreen}
			<div class={['pointer-events-none absolute inset-0', fade]} aria-hidden="true">
				<div
					class="absolute inset-0 bg-linear-to-t from-base-100/80 via-base-100/0 via-45% to-transparent"
				></div>
				<div
					class="absolute inset-0 hidden bg-linear-to-r from-base-100/95 via-base-100/50 via-35% to-transparent to-70% md:block"
				></div>
			</div>
		{/if}

		{#if !started && sources.length && !failed}
			<!-- Сам не пошёл (телефон, меньше движения, автозапуск заблокирован) — запустить вручную.
			     На телефоне — посреди кадра, как у видео: внизу кадра название и кнопки карточки. -->
			<div
				class="absolute top-[38%] left-1/2 z-20 -translate-x-1/2 -translate-y-1/2 md:top-auto md:right-8 md:bottom-10 md:left-auto md:translate-x-0 md:translate-y-0"
			>
				<button
					class="btn gap-2 rounded-full border-base-content/10 bg-base-100/50 backdrop-blur hover:bg-base-100/80"
					aria-label="Смотреть трейлер: {title}"
					onclick={startTrailer}
				>
					<svg class="size-5" viewBox="0 0 24 24" aria-hidden="true"
						><path d="M8 5v14l11-7z" fill="currentColor" /></svg
					>
					Трейлер
				</button>
			</div>
		{/if}
	</div>

	<!-- Информация: на десктопе поверх фона слева снизу, на телефоне — под видео. В полном экране
	     скрыта (hidden — не {#if}: кнопки внутри живут своей жизнью, не перемонтируем). -->
	<div
		class="relative z-10 mx-auto -mt-10 max-w-[150rem] px-4 md:absolute md:inset-x-0 md:bottom-10 md:mt-0 lg:px-8 2xl:px-12"
		hidden={fullscreen}
	>
		<div class="max-w-2xl">{@render children()}</div>
	</div>
</section>
