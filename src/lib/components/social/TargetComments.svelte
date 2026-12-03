<script lang="ts">
	import { tick } from 'svelte';
	import { page } from '$app/state';
	import { errorMessage, unwrap } from '#lib/api/errors.ts';
	import type { SchemaTargetComment } from '#lib/api/generated/social.ts';
	import { api, session } from '#lib/auth/session.svelte.ts';
	import { browserApi } from '#lib/social/card-live.svelte.ts';
	import {
		COMMENT_BODY_LIMIT,
		commentTarget,
		threadComments,
		type CommentTargetKind
	} from '#lib/social/comments.ts';
	import { displayName } from '#lib/social/reviews.ts';
	import { loginUrl } from '#lib/utils/redirect.ts';
	import Avatar from '#lib/components/Avatar.svelte';
	import ModerateButton from './ModerateButton.svelte';
	import TimeAgo from './TimeAgo.svelte';

	// Комментарии к произведению, человеку или студии. Список публичный (без токена), отправка
	// и удаление — от имени вошедшего. Ветка одного уровня: ответ на ответ бэкенд привязывает
	// к корню сам, поэтому «Ответить» есть и у ответа, но parent_id мы шлём всегда корневой.
	let {
		kind,
		slug
	}: {
		kind: CommentTargetKind;
		slug: string;
	} = $props();

	const PAGE = 20;
	const target = $derived(commentTarget(kind, slug));

	let items = $state<SchemaTargetComment[]>([]);
	let total = $state<number | null>(null);
	/** Смещение первого загруженного: бэкенд отдаёт старые первыми, а нам нужны новые — грузим с хвоста. */
	let start = $state(0);
	/** Подставленное при «Ответить» имя адресата. */
	let lastMention = '';
	let loading = $state(false);
	let loadError = $state('');
	let draft = $state('');
	let replyTo = $state<SchemaTargetComment | null>(null);
	let busy = $state(false);
	let error = $state('');
	let attempt = $state(0);
	// Комментарии грузятся, только когда блок подъехал к экрану (запас 400px): большинство
	// посетителей до низа страницы не доходит, а запрос — поход в базу.
	let root = $state<HTMLElement>();
	let near = $state(false);

	$effect(() => {
		if (near || !root) return;
		if (typeof IntersectionObserver === 'undefined') return void (near = true);
		const observer = new IntersectionObserver(
			(entries) => entries.some((e) => e.isIntersecting) && (near = true),
			{ rootMargin: '400px 0px' }
		);
		observer.observe(root);
		return () => observer.disconnect();
	});

	function fetchPage(current: string, offset: number, limit: number) {
		return unwrap(
			browserApi().social.GET('/api/v1/social/comments', {
				params: { query: { target: current, limit, offset } }
			})
		);
	}

	// Сменилась цель (переход на другую карточку) или нажали «Повторить» — список заново.
	$effect(() => {
		void attempt;
		const current = target;
		if (!near) return;
		items = [];
		total = null;
		replyTo = null;
		loadError = '';
		loading = true;
		let stale = false;
		fetchPage(current, 0, PAGE)
			.then(async (result) => {
				let offset = 0;
				// Комментариев больше страницы — новые лежат в хвосте: берём его.
				if (result.total > PAGE) {
					offset = result.total - PAGE;
					result = await fetchPage(current, offset, PAGE);
				}
				if (stale) return;
				items = result.items;
				total = result.total;
				start = offset;
			})
			.catch((e) => !stale && (loadError = errorMessage(e)))
			.finally(() => !stale && (loading = false));
		return () => {
			stale = true;
		};
	});

	/** Ещё более ранние комментарии: страница левее уже загруженного. */
	async function more() {
		loading = true;
		loadError = '';
		try {
			const offset = Math.max(0, start - PAGE);
			const result = await fetchPage(target, offset, start - offset);
			const seen = new Set(items.map((c) => c.id));
			items = [...result.items.filter((c) => !seen.has(c.id)), ...items];
			total = result.total;
			start = offset;
		} catch (e) {
			loadError = errorMessage(e);
		} finally {
			loading = false;
		}
	}

	// Новые ветки сверху; ответы внутри ветки — по порядку, как в переписке.
	const threads = $derived(threadComments(items).toReversed());

	async function submit(event: SubmitEvent) {
		event.preventDefault();
		const body = draft.trim();
		if (!body) return;
		busy = true;
		error = '';
		try {
			const comment = await unwrap(
				api.social.POST('/api/v1/social/comments', {
					// Ответ на ответ привязываем к корню сами — так же, как это сделает бэкенд.
					body: { target, body, parent_id: replyTo?.parent_id ?? replyTo?.id }
				})
			);
			items = [...items, comment];
			total = (total ?? 0) + 1;
			draft = '';
			lastMention = '';
			replyTo = null;
		} catch (e) {
			error = errorMessage(e);
		} finally {
			busy = false;
		}
	}

	function removed(id: string) {
		// Удалили корень — его ответы станут корневыми сами (threadComments), ничего не теряем.
		items = items.filter((c) => c.id !== id);
		total = Math.max(0, (total ?? 1) - 1);
	}

	async function removeOwn(id: string) {
		error = '';
		try {
			await unwrap(api.social.DELETE('/api/v1/social/comments/{id}', { params: { path: { id } } }));
			removed(id);
		} catch (e) {
			error = errorMessage(e);
		}
	}

	/** Ответ начинается с имени адресата («Антон Гусев, привет!») — его подсвечиваем в тексте. */
	function addresseeOf(body: string): string | null {
		for (const c of items) {
			const name = displayName(c.author);
			if (body.startsWith(`${name},`)) return name;
		}
		return null;
	}

	function reply(comment: SchemaTargetComment) {
		replyTo = comment;
		error = '';
		// Имя адресата сразу в поле: в ветке видно, кому именно отвечают.
		const mention = `${displayName(comment.author)}, `;
		if (!draft.trim() || draft === lastMention) draft = mention;
		lastMention = mention;
		void tick().then(() => document.getElementById(`comment-field-${slug}`)?.focus());
	}

	function cancelReply() {
		if (draft === lastMention) draft = '';
		replyTo = null;
	}
</script>

{#snippet item(comment: SchemaTargetComment, isReply: boolean)}
	{@const own = session.user?.id === comment.author.id}
	{@const addressee = isReply ? addresseeOf(comment.body) : null}
	<div class="flex gap-2.5">
		<Avatar user={comment.author} size={isReply ? 'w-7' : 'w-9'} />
		<div class="min-w-0 flex-1 text-sm">
			<p class="flex items-baseline justify-between gap-x-3">
				<a
					href="/u/{comment.author.username}"
					class="min-w-0 truncate font-semibold hover:text-primary">{displayName(comment.author)}</a
				>
				<span class="shrink-0 text-xs text-base-content/40"
					><TimeAgo iso={comment.created_at} /></span
				>
			</p>
			<p class="mt-0.5 leading-relaxed break-words whitespace-pre-line text-base-content/85">
				{#if addressee}<span class="font-semibold text-base-content">{addressee}</span
					>{comment.body.slice(addressee.length)}{:else}{comment.body}{/if}
			</p>
			<p class="mt-1.5 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-base-content/45">
				{#if session.status === 'authed'}
					<button class="transition-colors hover:text-base-content" onclick={() => reply(comment)}
						>Ответить</button
					>
				{/if}
				{#if own}
					<button class="transition-colors hover:text-error" onclick={() => removeOwn(comment.id)}
						>Удалить</button
					>
				{:else if session.user?.role === 'admin'}
					<ModerateButton
						compact
						label="Удалить"
						question="Удалить комментарий?"
						action={async () => {
							await unwrap(
								api.social.DELETE('/api/v1/social/admin/comments/{id}', {
									params: { path: { id: comment.id } }
								})
							);
							removed(comment.id);
						}}
					/>
				{/if}
			</p>
		</div>
	</div>
{/snippet}

{#snippet composer()}
	<form class="flex flex-col gap-2" onsubmit={submit}>
		{#if replyTo}
			<p class="flex items-center gap-2 px-1 text-xs text-base-content/55">
				Ответ для <span class="font-semibold">{displayName(replyTo.author)}</span>
				<button
					type="button"
					class="transition-colors hover:text-base-content"
					aria-label="Отменить ответ"
					onclick={cancelReply}>✕</button
				>
			</p>
		{/if}
		<label class="sr-only" for="comment-field-{slug}">Ваш комментарий</label>
		<div
			class="flex items-end gap-2 rounded-3xl bg-base-200/70 p-1.5 pl-5 ring-1 ring-base-content/10 transition focus-within:ring-base-content/30"
		>
			<textarea
				id="comment-field-{slug}"
				class="max-h-48 min-h-10 flex-1 resize-none self-center border-0 bg-transparent py-2 text-sm outline-none placeholder:text-base-content/40"
				rows="1"
				placeholder={replyTo ? 'Ваш ответ…' : 'Напишите комментарий…'}
				maxlength={COMMENT_BODY_LIMIT}
				disabled={busy}
				bind:value={draft}
				onkeydown={(e) => {
					// Enter отправляет, Shift+Enter — новая строка.
					if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) {
						e.preventDefault();
						e.currentTarget.form?.requestSubmit();
					}
				}}></textarea>
			<button
				class="flex size-10 shrink-0 items-center justify-center rounded-full bg-base-content text-base-100 transition hover:bg-base-content/85 disabled:bg-base-content/10 disabled:text-base-content/30"
				disabled={busy || !draft.trim()}
				aria-label="Отправить"
			>
				<svg
					class="size-5"
					viewBox="0 0 24 24"
					fill="none"
					stroke="currentColor"
					stroke-width="2.2"
					stroke-linecap="round"
					stroke-linejoin="round"
					aria-hidden="true"><path d="M12 19V5M5 12l7-7 7 7" /></svg
				>
			</button>
		</div>
		{#if error}<p role="alert" class="px-1 text-xs text-error">{error}</p>{/if}
	</form>
{/snippet}

<div bind:this={root} class="flex flex-col gap-4">
	<!-- Поле — сверху: под длинным списком его пришлось бы искать внизу. Пока отвечаете, оно
	     открывается в самой ветке. -->
	{#if session.status === 'guest'}
		<a
			href={loginUrl(page.url)}
			class="block rounded-2xl bg-base-200/60 px-5 py-4 text-sm text-base-content/60 ring-1 ring-base-content/5 transition hover:text-base-content"
			>Войдите, чтобы комментировать →</a
		>
	{:else if session.status === 'authed' && !replyTo}
		{@render composer()}
	{/if}

	{#if threads.length}
		<ul class="flex flex-col gap-2" aria-label="Комментарии">
			{#each threads as thread (thread.root.id)}
				<li class="rounded-2xl bg-base-200/50 p-3 ring-1 ring-base-content/5 sm:p-4">
					{@render item(thread.root, false)}
					{#if thread.replies.length}
						<ul class="mt-3 ml-4 flex flex-col gap-3 border-l border-base-content/10 pl-4 sm:ml-5">
							{#each thread.replies as child (child.id)}
								<li>{@render item(child, true)}</li>
							{/each}
						</ul>
					{/if}
					{#if session.status === 'authed' && replyTo && (replyTo.id === thread.root.id || replyTo.parent_id === thread.root.id)}
						<div class="mt-3 ml-4 border-l border-base-content/10 pl-4 sm:ml-5">
							{@render composer()}
						</div>
					{/if}
				</li>
			{/each}
		</ul>
		{#if start > 0}
			<button
				class="mx-auto block rounded-full px-5 py-2 text-sm text-base-content/60 ring-1 ring-base-content/10 transition hover:bg-base-content/5 hover:text-base-content disabled:opacity-50"
				disabled={loading}
				onclick={more}>Показать ещё</button
			>
		{/if}
	{:else if loading || !near}
		<div class="h-24 skeleton rounded-2xl" role="status" aria-label="Загрузка комментариев"></div>
	{:else if total === 0}
		<p class="rounded-2xl bg-base-200/40 px-5 py-8 text-center text-sm text-base-content/70">
			Комментариев пока нет — напишите первым.
		</p>
	{/if}

	{#if loadError}
		<p role="alert" class="text-sm text-error">
			{loadError}
			<button class="link" onclick={() => attempt++}>Повторить</button>
		</p>
	{/if}
</div>
