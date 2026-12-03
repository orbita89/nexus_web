<script lang="ts">
	import { onMount } from 'svelte';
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

	// Видео трейлера на фоне шапки (CardHero) и его кнопки: пауза, звук с громкостью, полный экран,
	// в полном экране — перемотка. Отдельный компонент, чтобы весь этот код (и общение с плеером)
	// грузился только когда трейлер запускают: на телефоне — по кнопке «Трейлер», на десктопе —
	// после загрузки страницы. Монтируется = трейлер запущен.
	let {
		sources,
		title,
		root,
		fullscreen,
		timeoutMs = 8000,
		failed = $bindable(false)
	}: {
		sources: TrailerSource[];
		title: string;
		/** Шапка целиком: на весь экран разворачивается она, а не iframe. */
		root: HTMLElement;
		fullscreen: boolean;
		/** Сколько ждать начала воспроизведения, прежде чем перейти к следующему источнику. */
		timeoutMs?: number;
		/** Ни один источник не заиграл — шапка остаётся с обложкой. */
		failed?: boolean;
	} = $props();

	const player = new TrailerPlayer(
		() => sources,
		() => timeoutMs,
		{ background: true }
	);
	$effect(() => {
		failed = player.failed;
	});

	let frame = $state<HTMLIFrameElement>();
	/** Адрес, который заиграл: iframe проявляется, когда это текущий источник. */
	let playingSrc = $state('');
	let muted = $state(true);
	/** На паузе по воле зрителя. На паузе видео гаснет до размытой обложки: иначе посреди кадра —
	 *  значок паузы и «Другие видео» плеера, которые на фоне не нажать и параметрами не убрать. */
	let held = $state(false);

	const src = $derived(player.failed ? '' : backgroundUrl(player.current, location.origin));

	/** Плеер YouTube на каждую команду «играть / пауза» рисует посреди кадра значок паузы (гаснет
	 *  за ~1 с), и убрать его параметрами нельзя. Пока он виден — видео прячем под обложку. */
	let veil = $state(false);
	let veilTimer: ReturnType<typeof setTimeout> | undefined;
	function hideBezel() {
		veil = true;
		clearTimeout(veilTimer);
		veilTimer = setTimeout(() => (veil = false), 1200);
	}

	// После любой команды (играть, пауза, звук) Rutube снова показывает свои кнопки «назад / пауза /
	// вперёд» — каждый раз прячем интерфейс: управление — только нашими кнопками.
	const command = (c: PlayerCommand) => {
		if (c === 'play' || c === 'pause' || c === 'restart') hideBezel();
		sendCommand(frame, player.current.provider, c);
		if (c !== 'bare') sendCommand(frame, player.current.provider, 'bare');
	};

	let unsubscribe = () => {};

	onMount(() => {
		player.start();
		// Как у стримингов: играет, пока виден хоть край шапки; ушла с экрана целиком — пауза (не
		// тратим трафик и батарею), вернулась — продолжаем. Пауза за кадром не гасит видео: значок
		// паузы всё равно не виден; гасим только на продолжение, пока он не погас.
		const observer = new IntersectionObserver(([entry]) => {
			if (!entry.isIntersecting) sendCommand(frame, player.current.provider, 'pause');
			else if (!held) command('play');
		});
		observer.observe(root);
		return () => {
			clearTimeout(veilTimer);
			player.stop();
			unsubscribe();
			observer.disconnect();
		};
	});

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
</script>

<svelte:window onmessage={onMessage} />

{#if src}
	<!-- Видео — под той же маской, что обложка (низ кадра растворяется в странице). -->
	<div
		class={[
			'pointer-events-none absolute inset-0',
			!fullscreen &&
				'[mask-image:linear-gradient(to_bottom,#000_62%,transparent_100%)] [-webkit-mask-image:linear-gradient(to_bottom,#000_62%,transparent_100%)]'
		]}
	>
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
	</div>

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
{/if}
