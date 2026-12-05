<script lang="ts">
	import './layout.css';
	import favicon from '#lib/assets/favicon.svg';
	import Navbar from '#lib/components/Navbar.svelte';
	import type { Component } from 'svelte';
	import { chat } from '#lib/chat/chat.svelte.ts';
	import { session } from '#lib/auth/session.svelte.ts';
	import { me } from '#lib/social/me.svelte.ts';
	import { dropLegacyStorage } from '#lib/utils/legacy-storage.ts';
	import { onMount } from 'svelte';
	import { preloadData } from '$app/navigation';
	import { startHoverPreload } from '#lib/utils/hover-preload.ts';
	import { KINDS } from '#lib/catalog/kinds.ts';
	import { page } from '$app/state';
	import type { LayoutProps } from './$types';

	let { children }: LayoutProps = $props();

	// Снимок «моего» (me.svelte.ts): вход, выход, смена пользователя; при возврате на вкладку —
	// перечитать, если устарел (запрос с If-None-Match, обычно 304).
	$effect(() => {
		if (session.status === 'loading') return;
		me.sync(session.status === 'authed' ? (session.user?.username ?? null) : null);
	});
	// Панель чата (~70 КБ кода) — не в первую загрузку. На десктопе (lg) она видна сразу —
	// подгружаем, когда страница загрузилась и браузер свободен; место справа зарезервировано
	// отступом, вёрстка не прыгает. Уже lg панель — выезжающий лист за краем экрана: грузим её
	// (и её запросы к API) только когда лист впервые открыли иконкой в шапке.
	// Предзагрузка страницы при задержке курсора на ссылке — с лимитом (hover-preload.ts):
	// не больше 5 за 10 с, затем пауза 30 с; не на сенсорных экранах и не при экономии трафика.
	onMount(() => startHoverPreload(preloadData));

	// Чат — только у вошедших: гостю не нужны ни панель, ни место под неё, ни её код.
	const chatOn = $derived(session.status === 'authed');
	let ChatPanel = $state<Component>();
	let chatWanted = $state(false);
	const loadChat = () =>
		void import('#lib/components/chat/ChatPanel.svelte').then((m) => (ChatPanel = m.default));
	$effect(() => {
		if (chatOn && chat.sheet && !chatWanted) {
			chatWanted = true;
			loadChat();
		}
	});
	onMount(() => {
		const wide = matchMedia('(min-width: 64rem)');
		const later = () =>
			'requestIdleCallback' in window
				? requestIdleCallback(loadChat, { timeout: 2000 })
				: setTimeout(loadChat, 500);
		const start = () => {
			if (chatWanted) return;
			chatWanted = true;
			if (document.readyState === 'complete') later();
			else addEventListener('load', later, { once: true });
		};
		// Код панели — когда вход подтвердился (сессия известна только в браузере).
		const stop = $effect.root(() => {
			$effect(() => {
				if (chatOn && wide.matches) start();
			});
		});
		// Окно расширили до десктопа — панель должна появиться.
		const onWide = () => chatOn && wide.matches && start();
		wide.addEventListener('change', onWide);
		return () => {
			stop();
			wide.removeEventListener('change', onWide);
		};
	});

	onMount(() => {
		const onVisible = () => document.visibilityState === 'visible' && void me.refresh();
		document.addEventListener('visibilitychange', onVisible);
		return () => document.removeEventListener('visibilitychange', onVisible);
	});
	onMount(() => {
		try {
			dropLegacyStorage(localStorage);
		} catch {
			// localStorage недоступен (приватный режим) — чистить нечего
		}
	});
	// Страница особой коллекции — спецпроект на всю страницу: подвал сайта не показываем.
	const hideFooter = $derived(
		(page.data as { collection?: { is_featured?: boolean } | null }).collection?.is_featured ===
			true
	);
	// Читалка — на весь экран: без шапки, чата и подвала (она сама рисует свою шапку).
	const reading = $derived(page.route.id === '/[kind=kind]/[slug]/read');
</script>

<svelte:head>
	<link rel="icon" href={favicon} />
	<title>Кассандра</title>
</svelte:head>

<!-- Шапка — во всю ширину окна, над панелью чата: кнопка чата и профиль в самом углу. -->
{#if !reading}<Navbar />{/if}
<!-- Справа закреплена панель чата: на десктопе контент сдвигается на её ширину. -->
<div
	class={[
		// @container: от него считают ширину шапки карточки (100cqw) — чтобы она занимала страницу
		// без панели чата, а не всё окно.
		'@container relative isolate flex min-h-screen flex-col overflow-x-clip',
		!reading && chatOn && (chat.collapsed ? 'lg:pr-16' : 'lg:pr-96')
	]}
>
	<!-- Фиолетовый отсвет от «Кассандры» держится на фоне всей страницы, куда бы её ни пролистали. -->
	<div
		class="pointer-events-none fixed inset-0 -z-10 bg-[radial-gradient(70%_55%_at_75%_12%,rgba(139,92,246,0.18),transparent_72%),radial-gradient(60%_50%_at_8%_75%,rgba(109,76,235,0.13),transparent_72%)]"
		aria-hidden="true"
	></div>
	<!-- Болотно-зелёный отсвет — тот же оттенок, что в волосах «Кассандры»; слабее фиолетового. -->
	<div
		class="pointer-events-none fixed inset-0 -z-10 bg-[radial-gradient(50%_40%_at_35%_30%,rgba(40,130,100,0.2),transparent_72%),radial-gradient(45%_38%_at_65%_80%,rgba(36,120,92,0.16),transparent_72%)]"
		aria-hidden="true"
	></div>
	<!-- Красные пятна — отдельным слоем: еле заметные, «мухоморные», и очень медленно дышат
	     (полминуты на цикл), чтобы фон переливался, а не мигал. Движение — только opacity и
	     transform, они не вызывают перерисовку страницы. -->
	<div
		class="embers pointer-events-none fixed inset-0 -z-10 bg-[radial-gradient(34%_26%_at_88%_34%,rgba(200,38,48,0.1),transparent_70%),radial-gradient(28%_22%_at_16%_58%,rgba(186,32,46,0.07),transparent_70%)]"
		aria-hidden="true"
	></div>
	<main class="mx-auto w-full max-w-[150rem] flex-1 px-4 py-6 lg:px-8 2xl:px-12">
		{@render children()}
	</main>
	{#if !hideFooter && !reading}
		<!-- Футер — последний экран страницы, а не строка ссылок: три колонки по смыслу
		     (каталог, сообщество, о проекте) и копирайт отдельной строкой. -->
		<footer class="mt-10 border-t border-base-300 bg-base-200/40">
			<div class="mx-auto w-full max-w-[150rem] px-4 py-10 lg:px-8 2xl:px-12">
				<div class="flex flex-col gap-8 sm:flex-row sm:justify-between">
					<div class="max-w-xs">
						<a
							href="/about"
							class="font-black tracking-widest text-base-content uppercase hover:text-primary"
							>Кассандра</a
						>
						<p class="mt-2 text-sm text-base-content/70">
							Фильмы, сериалы, книги, игры и картины: оценки, рецензии и обсуждения — от книги до её
							экранизации.
						</p>
					</div>
					<div class="flex flex-wrap gap-x-12 gap-y-8 text-sm">
						<nav aria-label="Каталог">
							<h2 class="mb-2 text-xs font-semibold tracking-widest text-base-content/70 uppercase">
								Каталог
							</h2>
							<ul class="flex flex-col gap-1 text-base-content/60">
								{#each KINDS as k (k.slug)}
									<li><a href="/{k.slug}" class="link link-hover">{k.title}</a></li>
								{/each}
								<li><a href="/genres" class="link link-hover">Жанры</a></li>
								<li><a href="/tags" class="link link-hover">Теги</a></li>
							</ul>
						</nav>
						<nav aria-label="Сообщество">
							<h2 class="mb-2 text-xs font-semibold tracking-widest text-base-content/70 uppercase">
								Сообщество
							</h2>
							<ul class="flex flex-col gap-1 text-base-content/60">
								<li><a href="/people" class="link link-hover">Люди</a></li>
								<li><a href="/collections" class="link link-hover">Коллекции</a></li>
								<li><a href="/chat" class="link link-hover">Каналы</a></li>
								<li><a href="/forum" class="link link-hover">Форум</a></li>
								<li><a href="/awards" class="link link-hover">Награды</a></li>
							</ul>
						</nav>
						<nav aria-label="О проекте">
							<h2 class="mb-2 text-xs font-semibold tracking-widest text-base-content/70 uppercase">
								О проекте
							</h2>
							<ul class="flex flex-col gap-1 text-base-content/60">
								<li><a href="/about" class="link link-hover">О приложении</a></li>
								<li>
									<a
										href="https://www.themoviedb.org/"
										class="link link-hover"
										rel="noopener external">Постеры: TMDB</a
									>
								</li>
							</ul>
						</nav>
					</div>
				</div>
				<p class="mt-8 border-t border-base-300 pt-4 text-xs text-base-content/60">
					© {new Date().getFullYear()} Кассандра
				</p>
			</div>
		</footer>
	{/if}
	<!-- Уведомления об ответах (ReplyToasts) временно отключены: без постоянного WebSocket. -->
</div>
{#if !reading && chatOn && ChatPanel}<ChatPanel />{/if}

<style>
	/* Красный отсвет переливается: пятна чуть расходятся и меняют силу. Полный цикл — 36 с,
	   поэтому движение замечаешь, только если задержаться на странице. */
	@keyframes embers {
		0% {
			opacity: 0.75;
			transform: scale(1) translate3d(0, 0, 0);
		}
		50% {
			opacity: 1;
			transform: scale(1.12) translate3d(-1.5%, 1%, 0);
		}
		100% {
			opacity: 0.75;
			transform: scale(1) translate3d(0, 0, 0);
		}
	}

	/* Начинает переливаться через 5 с: пока страница грузится и оживает, браузер не тратит кадры на
	   фон (цикл 36 с — задержку никто не заметит, первые секунды отсвет просто стоит). */
	.embers {
		animation: embers 36s ease-in-out 5s infinite;
		will-change: opacity, transform;
	}

	/* Кому движение мешает — ровный фон без анимации. */
	@media (prefers-reduced-motion: reduce) {
		.embers {
			animation: none;
		}
	}
</style>
