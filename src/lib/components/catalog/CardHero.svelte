<script lang="ts">
	import { imageAt } from '#lib/catalog/image-size.ts';
	import { onMount, type Snippet } from 'svelte';
	import type { SchemaEntityKind } from '#lib/api/generated/catalog.ts';
	import { TrailerPlayer } from '#lib/catalog/trailer-player.svelte.ts';
	import {
		backgroundUrl,
		PLAYER_ORIGIN,
		playerTime,
		seekMessages,
		sendCommand,
		subscribe,
		volumeMessages,
		type PlayerCommand,
		type TrailerSource
	} from '#lib/catalog/trailer.ts';

	// Шапка карточки как у Okko: трейлер — не плеер, а фон страницы. Сам запускается без звука,
	// идёт по кругу; звук, пауза и полный экран — нашими кнопками. Поверх — информация (children):
	// на десктопе слева на затемнении, на телефоне — под видео. Нет трейлера, он не запустился или
	// включено «уменьшить движение» — фон из размытой обложки, без постера.
	let {
		sources,
		title,
		kind,
		coverUrl,
		timeoutMs = 8000,
		children
	}: {
		sources: TrailerSource[];
		title: string;
		kind: SchemaEntityKind;
		coverUrl?: string | null;
		/** Сколько ждать начала воспроизведения, прежде чем перейти к следующему источнику. */
		timeoutMs?: number;
		children: Snippet;
	} = $props();

	const bgSources = $derived(sources);

	const player = new TrailerPlayer(
		() => bgSources,
		() => timeoutMs,
		{ background: true }
	);

	let root: HTMLElement;
	let frame = $state<HTMLIFrameElement>();
	/** Видео можно показывать: браузер, есть источники, нет «уменьшить движение». */
	let enabled = $state(false);
	/** Адрес, который заиграл: iframe проявляется, когда это текущий источник. */
	let playingSrc = $state('');
	let muted = $state(true);
	/** На паузе по воле зрителя (или пока открыта модалка «Трейлер»). На паузе видео гаснет до
	 *  размытой обложки: иначе посреди кадра — значок паузы и «Другие видео» плеера, которые на фоне
	 *  не нажать (клики проходят мимо) и которые убрать параметрами плеера нельзя. */
	let held = $state(false);
	let fullscreen = $state(false);
	/** Шапка ушла с экрана — видео на паузе. */
	let away = $state(false);

	const showVideo = $derived(enabled && !player.failed);
	const src = $derived(showVideo ? backgroundUrl(player.current, location.origin) : '');

	// После любой команды (играть, пауза, звук) Rutube снова показывает свои кнопки «назад / пауза /
	// вперёд» — каждый раз прячем интерфейс: управление — только нашими кнопками.
	/** Плеер YouTube на каждую команду «играть / пауза» рисует посреди кадра значок паузы (гаснет
	 *  за ~1 с), и убрать его параметрами нельзя. Пока он виден — видео прячем под обложку. */
	let veil = $state(false);
	let veilTimer: ReturnType<typeof setTimeout> | undefined;
	function hideBezel() {
		veil = true;
		clearTimeout(veilTimer);
		veilTimer = setTimeout(() => (veil = false), 1200);
	}

	const command = (c: PlayerCommand) => {
		if (c === 'play' || c === 'pause' || c === 'restart') hideBezel();
		sendCommand(frame, player.current.provider, c);
		if (c !== 'bare') sendCommand(frame, player.current.provider, 'bare');
	};

	// Трейлер стартует сам при открытии (фоном, без звука). Кнопка «Трейлер» остаётся на случай,
	// когда сам он не пошёл: «меньше движения» в системе или автозапуск заблокирован браузером.
	function startTrailer() {
		if (enabled || !bgSources.length) return;
		enabled = true;
		held = false;
		player.start();
	}

	onMount(() => {
		if (!bgSources.length) return;
		// Сам трейлер стартует, только когда это не мешает: не на телефоне (сенсор — экономим трафик
		// и батарею), без «меньше движения» и «экономии трафика», не на медленной сети. Иначе —
		// обложка и кнопка «Трейлер». Плеер (~1 МБ скриптов YouTube) грузим, когда браузер
		// освободился после загрузки страницы, а не в первые секунды.
		const net = (
			navigator as Navigator & { connection?: { saveData?: boolean; effectiveType?: string } }
		).connection;
		const autoplay =
			!matchMedia('(prefers-reduced-motion: reduce)').matches &&
			!matchMedia('(pointer: coarse)').matches &&
			!net?.saveData &&
			!/(^|-)2g$|^3g$/.test(net?.effectiveType ?? '');
		let idle: number | undefined;
		if (autoplay) {
			const later = () =>
				(idle =
					'requestIdleCallback' in window
						? requestIdleCallback(startTrailer, { timeout: 3000 })
						: (setTimeout(startTrailer, 1500) as unknown as number));
			if (document.readyState === 'complete') later();
			else addEventListener('load', later, { once: true });
		}
		// Как у стримингов: играет, пока виден хоть край шапки; ушла с экрана целиком — пауза (не
		// тратим трафик и батарею), вернулась — продолжаем. Пауза за кадром не гасит видео: значок
		// паузы всё равно не виден; гасим только на продолжение, пока он не погас.
		const observer = new IntersectionObserver(([entry]) => {
			away = !entry.isIntersecting;
			if (away) sendCommand(frame, player.current.provider, 'pause');
			else if (!held) command('play');
		});
		observer.observe(root);
		const onFullscreen = () => (fullscreen = document.fullscreenElement === root);
		document.addEventListener('fullscreenchange', onFullscreen);
		return () => {
			if (idle !== undefined) {
				if ('cancelIdleCallback' in window) cancelIdleCallback(idle);
				else clearTimeout(idle);
			}
			player.stop();
			unsubscribe();
			observer.disconnect();
			document.removeEventListener('fullscreenchange', onFullscreen);
		};
	});

	let unsubscribe = () => {};

	function onMessage(event: MessageEvent) {
		const signal = player.handle(event, frame);
		if (event.source === frame?.contentWindow) {
			const t = playerTime(player.current.provider, event.origin, event.data);
			if (t?.time !== undefined) time = t.time;
			if (t?.duration) duration = t.duration;
		}
		// Любое событие плеера (смена состояния, буферизация) может вернуть его кнопки — прячем снова.
		if (signal && event.source === frame?.contentWindow) command('bare');
		// Rutube не понимает mute=1 в адресе и со звуком сам не стартует: даём команды явно.
		if (signal === 'loaded') {
			command('bare');
			command(muted ? 'mute' : 'unmute');
			if (!held) command('play');
		}
		if (signal === 'playing' && playingSrc !== src) {
			// На старте Rutube показывает свои кнопки, пока не примет «голый» режим: держим видео
			// скрытым ещё немного и повторяем команду, потом проявляем уже чистый кадр.
			const startSrc = src;
			for (const ms of [0, 300, 700, 1100]) setTimeout(() => command('bare'), ms);
			setTimeout(() => {
				if (src === startSrc) playingSrc = startSrc;
			}, 1500);
		}
		// По кругу — сами: доиграло, начинаем сначала (loop у YouTube вернул бы кнопки плейлиста).
		if (signal === 'ended') command('restart');
	}

	// load у Rutube приходит позже начала воспроизведения — здесь только рукопожатие YouTube.
	function onFrameLoad() {
		unsubscribe();
		unsubscribe = subscribe(frame, player.current.provider);
	}

	// Время и громкость: перемотка — в полном экране, громкость — когда звук включён.
	let time = $state(0);
	let duration = $state(0);
	let volume = $state(100);

	const post = (messages: string[]) => {
		for (const m of messages)
			frame?.contentWindow?.postMessage(m, PLAYER_ORIGIN[player.current.provider]);
	};

	function seek(event: Event) {
		time = Number((event.currentTarget as HTMLInputElement).value);
		post(seekMessages(player.current.provider, time));
	}

	function changeVolume(event: Event) {
		volume = Number((event.currentTarget as HTMLInputElement).value);
		post(volumeMessages(player.current.provider, volume));
	}

	const clock = (s: number) => {
		const t = Math.max(0, Math.floor(s));
		return `${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}`;
	};

	function toggleMute() {
		muted = !muted;
		command(muted ? 'mute' : 'unmute');
		if (!muted) post(volumeMessages(player.current.provider, volume));
	}

	function togglePause() {
		held = !held;
		command(held ? 'pause' : 'play');
	}

	function toggleFullscreen() {
		if (document.fullscreenElement) void document.exitFullscreen();
		else void root.requestFullscreen?.();
	}

	/** Модалка «Трейлер» открылась — фон на паузу и без звука; закрылась — продолжаем. */
	export function pause() {
		command('pause');
	}
	export function resume() {
		if (!held) command('play');
	}
</script>

<svelte:window onmessage={onMessage} />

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
				: bgSources.length
					? 'aspect-video md:aspect-auto md:h-[min(56.25vw,82vh)] md:min-h-[30rem]'
					: 'h-40 md:h-[26rem]'
		]}
	>
		<!-- Под маской — только само изображение: низ кадра растворяется в странице, а не гаснет
		     в плоский base-100 (иначе на стыке со свечением фона видна прямая линия). Кнопки
		     плеера остались снаружи: маска делает слой наложения, и внутри неё они и блёкли,
		     и уходили под блок с названием. -->
		<div
			class={[
				'absolute inset-0 bg-black',
				!fullscreen &&
					'[mask-image:linear-gradient(to_bottom,#000_62%,transparent_100%)] [-webkit-mask-image:linear-gradient(to_bottom,#000_62%,transparent_100%)]'
			]}
		>
			{#if coverUrl}
				<!-- Размыто в 3xl — хватает крошечной версии (TMDB w185, ~10 КБ вместо сотен). -->
				<img
					src={imageAt(coverUrl, 185)}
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

			{#if showVideo}
				{#key src}
					<!-- Чуть крупнее кадра: срезает края плеера с подписями. Клики проходят мимо: это фон. -->
					<iframe
						bind:this={frame}
						{src}
						title="Трейлер: {title}"
						tabindex="-1"
						class={[
							'pointer-events-none absolute top-1/2 left-0 aspect-video w-full -translate-y-1/2 scale-[1.35] transition-opacity duration-700',
							playingSrc === src && !held && !veil ? 'opacity-100' : 'opacity-0'
						]}
						allow="autoplay; encrypted-media; picture-in-picture"
						referrerpolicy="strict-origin-when-cross-origin"
						onload={onFrameLoad}
					></iframe>
				{/key}
			{/if}

			<!-- Затемнение к фону страницы: снизу и слева — под текст. В полном экране — только видео. -->
			{#if !fullscreen}
				<div
					class="pointer-events-none absolute inset-0 bg-linear-to-t from-base-100/80 via-base-100/0 via-45% to-transparent"
					aria-hidden="true"
				></div>
				<div
					class="pointer-events-none absolute inset-0 hidden bg-linear-to-r from-base-100/95 via-base-100/50 via-35% to-transparent to-70% md:block"
					aria-hidden="true"
				></div>
			{/if}
		</div>

		{#if showVideo}
			<div
				class={[
					'absolute right-4 bottom-4 z-20 flex items-center gap-2 md:right-8 md:bottom-10',
					fullscreen && 'left-4 md:left-8'
				]}
			>
				{#if fullscreen && duration}
					<!-- Перемотка: только в полном экране, на фоне карточки она ни к чему. -->
					<div
						class="order-2 flex min-w-0 flex-1 items-center gap-3 rounded-full bg-base-100/50 px-4 py-2 text-sm tabular-nums backdrop-blur"
					>
						<span>{clock(time)}</span>
						<input
							type="range"
							class="range flex-1 range-xs"
							min="0"
							max={duration}
							step="0.1"
							value={time}
							oninput={seek}
							aria-label="Перемотка"
						/>
						<span>{clock(duration)}</span>
					</div>
				{/if}
				{#each [{ label: held ? 'Продолжить фон' : 'Пауза', onclick: togglePause, icon: held ? 'play' : 'pause' }, { label: muted ? 'Включить звук' : 'Выключить звук', onclick: toggleMute, icon: muted ? 'muted' : 'sound' }, { label: fullscreen ? 'Выйти из полноэкранного режима' : 'На весь экран', onclick: toggleFullscreen, icon: fullscreen ? 'exit' : 'full' }] as b (b.icon)}
					<div
						class="group relative shrink-0"
						style:order={b.icon === 'play' || b.icon === 'pause'
							? 1
							: b.icon === 'muted' || b.icon === 'sound'
								? 3
								: 5}
					>
						<button
							class="btn btn-circle shrink-0 border-base-content/10 bg-base-100/50 backdrop-blur btn-md hover:bg-base-100/80"
							aria-label={b.label}
							onclick={b.onclick}
						>
							<svg
								class="size-5"
								viewBox="0 0 24 24"
								fill="none"
								stroke="currentColor"
								stroke-width="2"
								stroke-linecap="round"
								stroke-linejoin="round"
								aria-hidden="true"
							>
								{#if b.icon === 'play'}
									<path d="M8 5v14l11-7z" fill="currentColor" />
								{:else if b.icon === 'pause'}
									<path d="M7 5v14M17 5v14" />
								{:else if b.icon === 'muted'}
									<path d="M11 5 6 9H3v6h3l5 4z" /><path d="m16 9 5 6M21 9l-5 6" />
								{:else if b.icon === 'sound'}
									<path d="M11 5 6 9H3v6h3l5 4z" /><path
										d="M15.5 8.5a5 5 0 0 1 0 7M18.5 5.5a9 9 0 0 1 0 13"
									/>
								{:else if b.icon === 'full'}
									<path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5" />
								{:else}
									<path d="M9 4v5H4M15 4v5h5M9 20v-5H4M15 20v-5h5" />
								{/if}
							</svg>
						</button>
						{#if b.icon === 'sound'}
							<!-- Громкость — вертикальный ползунок над кнопкой звука, по наведению/фокусу. -->
							<div
								class="invisible absolute bottom-full left-1/2 -translate-x-1/2 pb-2 opacity-0 transition group-focus-within:visible group-focus-within:opacity-100 group-hover:visible group-hover:opacity-100"
							>
								<div class="rounded-full bg-base-100/50 px-2 py-3 backdrop-blur">
									<input
										type="range"
										class="range h-28 w-4 [direction:rtl] [writing-mode:vertical-lr] range-xs"
										min="0"
										max="100"
										value={volume}
										oninput={changeVolume}
										aria-label="Громкость"
										aria-orientation="vertical"
									/>
								</div>
							</div>
						{/if}
					</div>
				{/each}
			</div>
		{:else if bgSources.length && !player.failed}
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
