<script lang="ts">
	import { errorMessage } from '#lib/api/errors.ts';
	import { session } from '#lib/auth/session.svelte.ts';
	import MarkdownInline from '#lib/components/social/MarkdownInline.svelte';
	import { parseInline } from '#lib/social/markdown.ts';
	import { chat, type Item, type Message } from '#lib/chat/chat.svelte.ts';
	import {
		authorName,
		clockTime,
		entityLinks,
		MAX_BODY,
		parseBody,
		stripEntityLinks
	} from '#lib/chat/rooms.ts';
	import type { SchemaEntityKind } from '#lib/api/generated/catalog.ts';
	import { entityHref } from '#lib/catalog/kinds.ts';
	import Avatar from '#lib/components/Avatar.svelte';
	import MessageCard from './MessageCard.svelte';

	// Сообщение ленты: цитата ответа, «изменено», своё — правка и удаление, неотправленное —
	// «повторить». Админ может удалить любое.
	let { item, quoted }: { item: Item; quoted: Message | null | undefined } = $props();

	const mine = $derived(
		!!item.author &&
			(item.author.id === session.user?.id || item.author.username === session.user?.username)
	);
	const canDelete = $derived(
		!item.clientId && !item.deleted && (mine || session.user?.role === 'admin')
	);
	/** Карточки всех упомянутых сущностей; сами ссылки из текста убираем — их заменяет превью. */
	const cards = $derived(item.body && !item.deleted ? entityLinks(item.body) : []);
	const text = $derived(item.body && !item.deleted ? stripEntityLinks(item.body) : '');
	const parts = $derived(parseBody(text));
	/** Время висит в последней строке текста (как в телеграме), а под картинкой и карточкой — отдельно. */
	const inlineTime = $derived(!item.deleted && !!text && !item.attachment && !cards.length);
	/** Меню по клику на автора: профиль или личное сообщение. Закрывается кликом мимо и Esc. */
	let menu = $state(false);
	/** Действия на телефоне: наведения нет — пузырь открывает их касанием, второе касание или касание мимо закрывает. */
	let actions = $state(false);
	/** Удаление — в два касания: первое взводит, второе удаляет (диалоги confirm на телефоне грубые). */
	let arm = $state(false);
	const ICON = {
		reply: 'M9 14 4 9l5-5M4 9h10.5a5.5 5.5 0 0 1 0 11H11',
		edit: 'M12 20h9M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z',
		del: 'M3 6h18M8 6V4h8v2M19 6l-1 14H6L5 6M10 11v6M14 11v6'
	};
	function tapBubble(e: MouseEvent) {
		if (!matchMedia('(hover: none)').matches) return;
		if ((e.target as HTMLElement).closest('a,button,textarea,input')) return;
		actions = !actions;
		arm = false;
	}
	let row = $state<HTMLElement>();
	$effect(() => {
		if (!menu) return;
		const away = (e: MouseEvent) => {
			if (!row?.contains(e.target as Node)) menu = false;
		};
		const esc = (e: KeyboardEvent) => e.key === 'Escape' && (menu = false);
		// capture: закрыть до того, как клик куда-то уведёт.
		document.addEventListener('click', away, true);
		document.addEventListener('keydown', esc);
		return () => {
			document.removeEventListener('click', away, true);
			document.removeEventListener('keydown', esc);
		};
	});
	let writing = $state(false);
	const canWrite = $derived(!mine && session.status === 'authed');

	async function write() {
		if (!item.author) return;
		writing = true;
		try {
			await chat.openDm(item.author);
			menu = false;
		} catch (e) {
			error = errorMessage(e);
		} finally {
			writing = false;
		}
	}

	let editing = $state(false);
	let draft = $state('');
	/** Прикреплённые карточки правим постерами с крестиком, а не сырыми ссылками в тексте. */
	let editCards = $state<{ kind: SchemaEntityKind; slug: string }[]>([]);

	function startEdit() {
		draft = text;
		editCards = [...cards];
		editing = true;
	}
	let error = $state('');
	let busy = $state(false);

	// «Повторить» после «слишком часто» — когда сервер разрешит.
	let now = $state(Date.now());
	$effect(() => {
		if (!item.retryAt) return;
		const timer = setInterval(() => (now = Date.now()), 1000);
		return () => clearInterval(timer);
	});
	const wait = $derived(item.retryAt ? Math.ceil((item.retryAt - now) / 1000) : 0);

	async function save() {
		busy = true;
		error = '';
		try {
			const hrefs = editCards.map((link) => entityHref(link));
			await chat.edit(item.id, [draft.trim(), ...hrefs].filter(Boolean).join(' '));
			editing = false;
		} catch (e) {
			error = errorMessage(e);
		} finally {
			busy = false;
		}
	}

	async function remove() {
		error = '';
		try {
			await chat.remove(item.id);
		} catch (e) {
			error = errorMessage(e);
		}
	}
</script>

<svelte:window
	onclick={(e) => actions && !row?.contains(e.target as Node) && ((actions = false), (arm = false))}
/>

<article
	bind:this={row}
	class={[
		'group relative flex items-end gap-2 px-3 py-0.5',
		{ 'mb-12': actions },
		{ 'opacity-60': item.status === 'sending', 'flex-row-reverse': mine }
	]}
>
	{#if mine}
		<!-- Своё сообщение — без аватара и имени, как в телеграме. -->
	{:else if item.author && !item.clientId}
		<button
			class="shrink-0"
			aria-label="{authorName(item.author)} — профиль или написать"
			onclick={() => (menu = !menu)}
		>
			<Avatar user={item.author} />
		</button>
	{:else if item.author}
		<Avatar user={item.author} />
	{:else}
		<span class="size-8 shrink-0 rounded-full bg-base-300" aria-hidden="true"></span>
	{/if}
	<div
		class="bubble w-fit max-w-[85%] min-w-0 rounded-[18px] px-3 py-2 text-white"
		role="presentation"
		onclick={tapBubble}
		class:mine
		class:theirs={!mine}
	>
		{#if !mine}
			<p class="flex items-baseline gap-2 text-xs">
				{#if item.author && !item.clientId}
					<span class="relative min-w-0">
						<button class="truncate font-bold link-hover" onclick={() => (menu = !menu)}
							>{authorName(item.author)}</button
						>
						{#if menu}
							<!-- Клик по имени или аватару: в профиль или сразу написать лично. -->
							<span
								class="absolute top-full left-0 z-30 mt-1 flex w-44 flex-col rounded-box bg-base-100 p-1 shadow-xl ring-1 ring-base-300"
							>
								<a
									href="/u/{item.author.username}"
									class="rounded px-3 py-1.5 text-left text-sm hover:bg-base-300"
									onclick={() => (menu = false)}>Профиль</a
								>
								{#if canWrite}
									<button
										class="rounded px-3 py-1.5 text-left text-sm hover:bg-base-300 disabled:opacity-50"
										disabled={writing}
										onclick={write}>Написать</button
									>
								{/if}
							</span>
						{/if}
					</span>
				{:else}
					<span class="truncate font-bold">{item.author ? authorName(item.author) : 'Удалено'}</span
					>
				{/if}
			</p>
		{/if}

		{#if item.reply_to}
			<p class="mt-0.5 truncate border-l-2 border-white/40 pl-2 text-xs text-white/60">
				{#if quoted && !quoted.deleted}
					{#if quoted.author}
						<a href="/u/{quoted.author.username}" class="font-bold link-hover"
							>{authorName(quoted.author)}</a
						>
					{/if}
					{quoted.body}
				{:else if quoted}
					Сообщение удалено
				{:else}
					Ответ на сообщение
				{/if}
			</p>
		{/if}

		{#if item.deleted}
			<p class="text-sm text-base-content/40 italic">Сообщение удалено</p>
		{:else if editing}
			<form
				class="mt-1"
				onsubmit={(e) => {
					e.preventDefault();
					void save();
				}}
			>
				<textarea
					class="textarea w-full textarea-sm"
					rows="2"
					maxlength={MAX_BODY}
					bind:value={draft}
					aria-label="Текст сообщения"
					onkeydown={(e) => {
						if (e.key === 'Escape') editing = false;
						if (e.key === 'Enter' && !e.shiftKey) {
							e.preventDefault();
							void save();
						}
					}}></textarea>
				{#if editCards.length}
					<div class="mt-1 flex flex-wrap gap-2">
						{#each editCards as link, i (link.kind + link.slug)}
							<div class="relative inline-block">
								<MessageCard {link} compact />
								<button
									type="button"
									class="btn absolute -top-1 -right-1 btn-circle bg-base-100 btn-ghost btn-xs"
									aria-label="Убрать карточку"
									onclick={() => (editCards = editCards.filter((_, j) => j !== i))}>✕</button
								>
							</div>
						{/each}
					</div>
				{/if}
				<div class="mt-1 flex gap-2">
					<button
						class="btn btn-primary btn-xs"
						disabled={busy || (!draft.trim() && !editCards.length)}>Сохранить</button
					>
					<button type="button" class="btn btn-ghost btn-xs" onclick={() => (editing = false)}
						>Отмена</button
					>
				</div>
			</form>
		{:else}
			{#if text}
				<p class="text-[13px] break-words whitespace-pre-wrap">
					<!-- Упоминания разбирает чат, остальное — лёгкая разметка (**жирный**, `код`,
					     ссылки): в сообщениях ею пользуются чаще всего. -->
					{#each parts as part, i (i)}{#if part.t === 'mention'}<a
								href="/u/{part.v}"
								class={[
									'link link-primary',
									{ 'rounded bg-primary/15 px-0.5': part.v === session.user?.username }
								]}>@{part.v}</a
							>{:else}<MarkdownInline
								parts={parseInline(part.v)}
							/>{/if}{/each}{#if inlineTime}<span
							class="float-right mt-1 ml-2 inline-flex translate-y-0.5 items-center gap-1 text-[11px] whitespace-nowrap text-white/50"
						>
							{#if item.edited_at}<span>изм.</span>{/if}
							<time datetime={item.created_at}>{clockTime(item.created_at)}</time>
						</span>{/if}
				</p>
			{/if}
			{#if item.attachment}
				<!-- Место под картинку держим по размерам с сервера: лента не прыгает при загрузке. -->
				<a
					href={item.attachment.url}
					target="_blank"
					rel="noreferrer"
					class="mt-1 block w-fit overflow-hidden rounded-box bg-base-300/40"
					style="aspect-ratio: {item.attachment.width} / {item.attachment
						.height}; max-width: min(100%, {item.attachment.width}px)"
				>
					<img
						src={item.attachment.url}
						alt="Картинка в сообщении"
						width={item.attachment.width}
						height={item.attachment.height}
						loading="lazy"
						decoding="async"
						class="h-full w-full object-cover"
					/>
				</a>
			{/if}
			{#each cards as link (link.kind + link.slug)}
				<MessageCard {link} />
			{/each}
		{/if}

		{#if !inlineTime && !editing}
			<p class="flex items-center justify-end gap-1 text-[11px] text-white/50">
				{#if item.edited_at && !item.deleted}<span>изм.</span>{/if}
				<time datetime={item.created_at}>{clockTime(item.created_at)}</time>
			</p>
		{/if}

		{#if item.status === 'failed'}
			<p class="mt-1 flex flex-wrap items-center gap-2 text-xs text-error" role="alert">
				Не отправлено: {item.error}
				<button class="link" disabled={wait > 0} onclick={() => chat.retry(item.clientId!)}
					>{wait > 0 ? `повторить через ${wait} с` : 'повторить'}</button
				>
				<button class="link text-base-content/50" onclick={() => chat.discard(item.clientId!)}
					>убрать</button
				>
			</p>
		{/if}
		{#if error}<p class="mt-1 text-xs text-error" role="alert">{error}</p>{/if}
	</div>

	{#if !item.clientId && !item.deleted && !editing && session.status === 'authed'}
		<!-- Десктоп: плавающая панель иконок при наведении, поверх соседнего места, ширину у пузыря не берёт.
		     Телефон: касание пузыря открывает ту же панель с подписями — крупные цели под палец. -->
		{#snippet act(icon: string, label: string, onclick: () => void, danger = false)}
			<button
				type="button"
				class={[
					'flex items-center gap-1.5 rounded-lg transition',
					actions ? 'px-3 py-2 text-sm' : 'size-7 justify-center',
					danger
						? 'text-red-300 hover:bg-red-500/20 hover:text-red-200'
						: 'text-base-content/75 hover:bg-white/10 hover:text-base-content'
				]}
				title={label}
				aria-label={label}
				{onclick}
			>
				<svg
					class="size-4 shrink-0"
					viewBox="0 0 24 24"
					fill="none"
					stroke="currentColor"
					stroke-width="2"
					stroke-linecap="round"
					stroke-linejoin="round"
					aria-hidden="true"><path d={icon} /></svg
				>
				{#if actions}<span>{label}</span>{/if}
			</button>
		{/snippet}
		<div
			class={[
				'z-20 flex items-center gap-0.5 rounded-xl border border-white/10 bg-[#1b1726]/95 p-0.5 shadow-lg shadow-black/40 backdrop-blur transition',
				actions
					? 'absolute top-full mt-1 opacity-100'
					: 'pointer-events-none absolute -top-3 opacity-0 group-focus-within:pointer-events-auto group-focus-within:opacity-100 group-hover:pointer-events-auto group-hover:opacity-100',
				mine ? 'right-3' : actions ? 'left-13' : 'right-3'
			]}
		>
			{@render act(ICON.reply, 'Ответить', () => {
				chat.replyTo = item;
				actions = false;
			})}
			{#if mine}
				{@render act(ICON.edit, 'Изменить', () => {
					actions = false;
					startEdit();
				})}
			{/if}
			{#if canDelete}
				{@render act(
					ICON.del,
					arm ? 'Точно удалить?' : 'Удалить',
					() => {
						if (!arm) {
							arm = true;
							setTimeout(() => (arm = false), 3000);
							return;
						}
						actions = false;
						arm = false;
						void remove();
					},
					true
				)}
			{/if}
		</div>
	{/if}
</article>

<style>
	/* Пузыри в цветах сайта: свои — фиолетовый градиент «Кассандры», чужие — тёмное стекло. */
	.mine {
		background: linear-gradient(135deg, #7c3aed, #9333ea 60%, #a855f7);
		border-bottom-right-radius: 6px;
		box-shadow: 0 6px 18px -8px rgb(147 51 234 / 0.6);
	}
	.theirs {
		background: rgb(255 255 255 / 0.06);
		border: 1px solid rgb(255 255 255 / 0.06);
		border-bottom-left-radius: 6px;
	}
</style>
