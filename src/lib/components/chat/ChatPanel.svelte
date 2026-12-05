<script lang="ts">
	import { onMount } from 'svelte';
	import { afterNavigate } from '$app/navigation';
	import { session } from '#lib/auth/session.svelte.ts';
	import { chat } from '#lib/chat/chat.svelte.ts';
	import { authorName, isSystemRoom, roomMeta, TOPICS, unreadLabel } from '#lib/chat/rooms.ts';
	import type { Tab } from '#lib/chat/chat.svelte.ts';
	import {
		realtimeState,
		retryRealtime,
		syncRealtimeAuth,
		useRealtime,
		useRealtimeReplies
	} from '#lib/realtime/realtime.svelte.ts';
	import ChatList from './ChatList.svelte';
	import ChatRoom from './ChatRoom.svelte';
	import PeopleSearch from './PeopleSearch.svelte';
	import RoomIcon from './RoomIcon.svelte';

	// Правая панель чата на всех страницах. Десктоп (lg) — закреплена справа, сворачивается в
	// полосу с иконками; уже — выезжающий лист (открывается иконкой в шапке, chat.sheet).
	onMount(() => chat.restore());
	// Реалтайм-соединение входит и выходит вместе с сессией. Здесь, а не в корневом layout:
	// соединение нужно только чату — остальные страницы код реалтайма не грузят.
	syncRealtimeAuth();

	// Список — у вошедшего; вход, выход — перечитать.
	$effect(() => {
		void session.status;
		if (chat.wantsChats) void chat.loadChats();
	});

	// WebSocket — только вошедшему и только пока панель на экране: закрыли чат — через 4 с сокет
	// закрывается (один на браузер, см. realtime/tabs.ts). Гость читает чат по REST, без сокета.
	// Почему так — docs/realtime.md.
	const live = $derived(session.status === 'authed' && chat.visible);

	// Все события соединения (интересы и комнаты сервер подписывает сам).
	useRealtime(
		() => (live ? null : []),
		(event) => chat.onEvent(event),
		() => chat.resync()
	);
	// Панель показали — догрузить открытую комнату (скрытая ничего не грузит, chat.wake).
	$effect(() => {
		if (chat.visible) chat.wake();
	});

	// Канал общего списка комнат: новая комната появляется в «Обсуждается» без перезагрузки.
	useRealtime(
		() => (live ? ['rooms'] : []),
		(event) => chat.onEvent(event)
	);
	// Открытая комната не из интересов — подписать её канал. События приходят в подписку «на всё»
	// выше, здесь только канал на сервере.
	useRealtime(
		() => (live && chat.current && !chat.member ? [chat.current.room] : []),
		() => {}
	);
	useRealtimeReplies((reply) => chat.onReply(reply));

	// Мобильный лист закрывается переходом по ссылке (на карточку из шапки комнаты).
	afterNavigate(() => (chat.sheet = false));

	/** На широком экране панель сворачивается в полосу, на узком — просто закрывается шторка. */
	function collapse() {
		if (window.matchMedia('(min-width: 1024px)').matches) chat.toggleCollapsed();
		else chat.sheet = false;
	}

	// Свёрнутая полоса — все чаты подряд: общие сверху (их так отдаёт бэкенд), дальше свои.
	// Без ограничения по числу: полоса прокручивается, и обрезать её — терять чаты из виду.
	const strip = $derived(chat.chats ?? []);

	/** Поиск людей открывается поверх вкладок: из него уходят в профиль или в переписку. */
	let people = $state(false);

	// Общий чат открывается вкладкой, строки в списке у него нет — заглушить и убрать
	// его можно отсюда.
	const systemRoom = $derived(
		chat.current && isSystemRoom(chat.current.room) ? chat.current.room : null
	);

	const tabs: { tab: Tab; title: string }[] = [
		{ tab: 'catalog', title: 'Каталог' },
		{ tab: 'channels', title: 'Каналы' },
		{ tab: 'dm', title: 'Чаты' }
	];
</script>

<svelte:window onkeydown={(e) => e.key === 'Escape' && chat.sheet && (chat.sheet = false)} />

<!-- Затемнение под листом (мобильная ширина). -->
{#if chat.sheet}
	<button
		class="fixed inset-0 z-40 bg-black/50 lg:hidden"
		aria-label="Закрыть чат"
		onclick={() => (chat.sheet = false)}
	></button>
{/if}

<aside
	aria-label="Чат"
	class={[
		'fixed right-0 z-50 flex flex-col border-l border-white/[0.06] bg-[#0f0d16]/95 backdrop-blur-xl transition-transform duration-200',
		'inset-y-0 w-full pt-[env(safe-area-inset-top)] pb-[env(safe-area-inset-bottom)]',
		chat.sheet ? 'translate-x-0 shadow-2xl' : 'translate-x-full',
		'lg:top-16 lg:z-10 lg:max-w-none lg:translate-x-0 lg:pt-0 lg:shadow-none',
		chat.collapsed ? 'lg:w-16' : 'lg:w-96'
	]}
>
	{#if chat.collapsed}
		<!-- Свёрнута (только десктоп): последние комнаты. Развернуть — кнопкой чата в шапке. -->
		<div class="hidden flex-1 flex-col items-center gap-2 overflow-y-auto py-3 lg:flex">
			{#each strip as c (c.room)}
				{@const meta = roomMeta(c)}
				<button
					class="indicator rounded-full transition hover:scale-105"
					title={meta.title}
					aria-label={meta.title}
					onclick={() => chat.open(meta)}
				>
					{#if c.unread && !c.muted}<span class="indicator-item badge badge-xs badge-primary"
							>{unreadLabel(c.unread)}</span
						>{/if}
					<RoomIcon {meta} />
				</button>
			{/each}
		</div>
	{/if}

	<div class={['min-h-0 flex-1 flex-col', chat.collapsed ? 'flex lg:hidden' : 'flex']}>
		{#if live && realtimeState.status === 'offline'}
			<div role="alert" class="m-2 alert py-2 text-sm alert-warning">
				<span>Нет связи с чатом.</span>
				<button class="btn btn-xs" onclick={retryRealtime}>Повторить</button>
			</div>
		{:else if live && realtimeState.status === 'replaced'}
			<div role="status" class="m-2 alert py-2 text-sm">
				<span>Чат открыт в другом окне или на другом устройстве.</span>
				<button class="btn btn-xs" onclick={retryRealtime}>Подключиться здесь</button>
			</div>
		{/if}
		<div class="flex items-center justify-end gap-0 px-2 py-1.5">
			<!-- Одна строка вместо двух: вкладки слева, кнопки справа — комнате больше места. -->
			{#if people}
				<p class="mr-auto pl-1 text-sm font-bold">Найти человека</p>
			{:else}
				<div
					class="mr-auto flex min-w-0 rounded-lg bg-white/[0.04] p-0.5"
					role="tablist"
					aria-label="Разделы чата"
				>
					{#each tabs as t (t.tab)}
						{@const unread = chat.unreadByTab[t.tab]}
						<button
							role="tab"
							aria-selected={chat.tab === t.tab && !chat.adhoc}
							class={[
								'flex items-center gap-1 rounded-md px-2 py-1 text-xs font-semibold transition',
								chat.tab === t.tab && !chat.adhoc
									? 'bg-white/10 text-base-content'
									: 'text-base-content/50 hover:text-base-content'
							]}
							onclick={() => chat.setTab(t.tab)}
							>{t.title}{#if unread}<span
									class="badge badge-xs badge-primary"
									aria-label="Непрочитанных: {unread}">{unreadLabel(unread)}</span
								>{/if}</button
						>
					{/each}
				</div>
			{/if}
			<button
				class={[
					'btn btn-square rounded-xl btn-ghost text-base-content/60 btn-sm hover:text-base-content',
					{ 'text-primary': people }
				]}
				title="Найти человека"
				aria-label="Найти человека"
				aria-pressed={people}
				onclick={() => (people = !people)}
			>
				<svg
					class="size-4"
					viewBox="0 0 24 24"
					fill="none"
					stroke="currentColor"
					stroke-width="2"
					aria-hidden="true"
					><path
						d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8M22 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75"
					/></svg
				>
			</button>
			{#if systemRoom && !people}
				<button
					class={[
						'btn btn-square rounded-xl btn-ghost text-base-content/60 btn-sm hover:text-base-content',
						{ 'text-base-content/40': chat.muted(systemRoom) }
					]}
					title={chat.muted(systemRoom) ? 'Вернуть уведомления' : 'Заглушить'}
					aria-label={chat.muted(systemRoom) ? 'Вернуть уведомления' : 'Заглушить'}
					aria-pressed={chat.muted(systemRoom)}
					onclick={() => chat.toggleMute(systemRoom)}
				>
					<svg
						class="size-4"
						viewBox="0 0 24 24"
						fill="none"
						stroke="currentColor"
						stroke-width="2"
						aria-hidden="true"
					>
						{#if chat.muted(systemRoom)}
							<path
								d="M13.7 21a2 2 0 0 1-3.4 0M18.6 13A17 17 0 0 1 18 8M6.3 6.3A6 6 0 0 0 6 8c0 7-3 9-3 9h14M2 2l20 20M18 8a6 6 0 0 0-9.3-5"
							/>
						{:else}
							<path d="M6 8a6 6 0 1 1 12 0c0 7 3 9 3 9H3s3-2 3-9M10.3 21a1.94 1.94 0 0 0 3.4 0" />
						{/if}
					</svg>
				</button>
				{#if !chat.currentHidden}
					<button
						class="btn btn-square rounded-xl btn-ghost text-base-content/60 btn-sm hover:text-base-content"
						title="Убрать из «Моих чатов»"
						aria-label="Убрать из списка"
						onclick={() => chat.setHidden(systemRoom, true)}>✕</button
					>
				{/if}
			{/if}
			{#if chat.current && !people}
				<button
					class={[
						'btn btn-square rounded-xl btn-ghost text-base-content/60 btn-sm hover:text-base-content',
						{ 'text-primary': chat.roomSearch }
					]}
					title="Поиск по чату"
					aria-label="Поиск по чату"
					aria-pressed={chat.roomSearch}
					onclick={() => {
						chat.roomSearch = !chat.roomSearch;
						if (!chat.roomSearch) chat.clearSearch();
					}}
				>
					<svg
						class="size-4"
						viewBox="0 0 24 24"
						fill="none"
						stroke="currentColor"
						stroke-width="2"
						aria-hidden="true"><circle cx="11" cy="11" r="7" /><path d="m20 20-3.5-3.5" /></svg
					>
				</button>
			{/if}
			{#if chat.unread}
				<!-- Непрочитанное копится в общих чатах, которые человек не открывал. -->
				<button
					class="btn btn-square rounded-xl btn-ghost text-base-content/60 btn-sm hover:text-base-content"
					title="Прочитать всё"
					aria-label="Прочитать всё"
					onclick={() => chat.readAll()}
				>
					<svg
						class="size-4"
						viewBox="0 0 24 24"
						fill="none"
						stroke="currentColor"
						stroke-width="2"
						aria-hidden="true"><path d="m1 13 4 4L13 7M11 15l2 2L23 7" /></svg
					>
				</button>
			{/if}
			<a
				href="/chat"
				class="btn btn-square rounded-xl btn-ghost text-base-content/60 btn-sm hover:text-base-content"
				title="Каталог комнат"
				aria-label="Каталог комнат"
			>
				<svg
					class="size-4"
					viewBox="0 0 24 24"
					fill="none"
					stroke="currentColor"
					stroke-width="2"
					aria-hidden="true"><path d="M3 3h7v7H3zM14 3h7v7h-7zM14 14h7v7h-7zM3 14h7v7H3z" /></svg
				>
			</a>
			<!-- Одна кнопка на оба размера: на широком экране сворачивает панель, на узком — закрывает шторку. -->
			<button
				class="btn btn-square rounded-xl btn-ghost text-base-content/60 btn-sm hover:text-base-content"
				title="Свернуть"
				aria-label="Свернуть чат"
				onclick={collapse}
			>
				<svg
					class="size-4"
					viewBox="0 0 24 24"
					fill="none"
					stroke="currentColor"
					stroke-width="2"
					aria-hidden="true"><path d="m9 6 6 6-6 6" /></svg
				>
			</button>
		</div>
		<!-- «Каталог» — сам чат, чипы переключают общие ленты; «Каналы» и «Чаты» — списки. -->
		<div class={['px-3 pb-2', { hidden: people || chat.tab !== 'catalog' || chat.adhoc }]}>
			{#if chat.tab === 'catalog' && !chat.adhoc}
				<div class="flex flex-wrap gap-1" role="group" aria-label="Раздел каталога">
					{#each TOPICS as t (t.slug)}
						{@const unread = chat.unreadOf(`room:${t.slug}`)}
						<button
							class={[
								'rounded-full px-2.5 py-0.5 text-xs font-medium transition',
								chat.topic === t.slug
									? 'bg-primary text-primary-content'
									: 'bg-white/[0.05] text-base-content/70 hover:bg-white/10'
							]}
							aria-pressed={chat.topic === t.slug}
							onclick={() => chat.setTopic(t.slug)}
							>{t.title}{#if unread}&nbsp;<span
									class={['font-bold', chat.topic === t.slug ? '' : 'text-primary']}
									aria-label="Непрочитанных: {unread}">{unreadLabel(unread)}</span
								>{/if}</button
						>
					{/each}
				</div>
			{/if}
		</div>

		{#if people}
			<PeopleSearch onclose={() => (people = false)} />
		{:else if chat.current}
			<ChatRoom meta={chat.current} />
		{:else}
			<ChatList />
		{/if}
	</div>
</aside>

<!-- Уведомления о новых сообщениях не в открытой комнате. -->
{#if chat.toasts.length}
	<div class="toast toast-start z-50">
		{#each chat.toasts as t (t.id)}
			<div class="alert max-w-xs bg-base-200 shadow-lg">
				<button class="flex min-w-0 items-center gap-3 text-left" onclick={() => chat.open(t.meta)}>
					<RoomIcon meta={t.meta} size="size-8" />
					<span class="min-w-0">
						<span class="flex items-center gap-1">
							{#if t.mention}
								<span class="badge shrink-0 badge-xs badge-primary">вас упомянули</span>
							{/if}
							<span class="truncate text-xs font-bold">{t.meta.title}</span>
						</span>
						<span class="block truncate text-xs text-base-content/70"
							>{t.message.author ? `${authorName(t.message.author)}: ` : ''}{t.message.body}</span
						>
					</span>
				</button>
				<button class="btn btn-ghost btn-xs" aria-label="Скрыть" onclick={() => chat.dismiss(t.id)}
					>✕</button
				>
			</div>
		{/each}
	</div>
{/if}
