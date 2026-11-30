<script lang="ts">
	import { onMount, tick } from 'svelte';
	import { errorMessage } from '#lib/api/errors.ts';
	import { api, authedFetch } from '#lib/auth/session.svelte.ts';
	import Markdown from '#lib/components/social/Markdown.svelte';
	import {
		NoProviderError,
		ask,
		createThread,
		deleteThread,
		getThread,
		listThreads,
		type TutorTarget,
		type AiMessage,
		type AiThread
	} from '#lib/tutor/api.ts';

	// Чат с ИИ-преподавателем по книге: список своих обсуждений книги, сообщения, вопрос — ответ
	// потоком. Вопрос из читалки приходит с выделенным фрагментом (quote) и главой. Всё — по API
	// на своём ключе пользователя; нет ключа — ведём в настройки.
	let {
		slug,
		target = 'book',
		threadId = null,
		quote = null,
		chapter = null,
		fraction = null,
		onquoteclear
	}: {
		slug: string;
		/** Книга или человек каталога. */
		target?: TutorTarget;
		/** Открыть это обсуждение (из профиля); иначе — последнее или новое. */
		threadId?: string | null;
		/** Фрагмент из читалки: к нему относится следующий вопрос. */
		quote?: string | null;
		chapter?: string | null;
		/** Докуда дочитал читатель — чтобы ИИ не спойлерил. */
		fraction?: number | null;
		onquoteclear?: () => void;
	} = $props();

	/** Подсказки, приглашение и поле ввода — по тому, что обсуждаем. */
	const COPY: Record<TutorTarget, { suggestions: string[]; intro: string; placeholder: string }> = {
		book: {
			suggestions: [
				'В чём главный смысл книги?',
				'Чем закончилась книга? (спойлер)',
				'Какие ключевые темы и символы?',
				'Расскажи о контексте эпохи'
			],
			intro: 'Спросите о книге: смысл, герои, эпоха, непонятное место.',
			placeholder: 'Ваш вопрос о книге'
		},
		entity: {
			suggestions: [
				'О чём это на самом деле?',
				'Чем закончилось? (спойлер)',
				'Что посмотреть похожего?',
				'Интересные факты о создании'
			],
			intro: 'Спросите о произведении: смысл, сюжет, создатели, похожие работы.',
			placeholder: 'Ваш вопрос о произведении'
		},
		person: {
			suggestions: [
				'С каких работ начать знакомство?',
				'Чем узнаваем его стиль?',
				'Как начинался его путь?',
				'Интересные факты'
			],
			intro: 'Спросите о человеке: путь, работы, стиль, с чего начать знакомство.',
			placeholder: 'Ваш вопрос о человеке'
		},
		tag: {
			suggestions: [
				'Откуда пошёл этот жанр?',
				'С чего начать знакомство?',
				'Главные работы и авторы',
				'Чем отличается от похожих?'
			],
			intro: 'Спросите о жанре или теме: истоки, главные работы, с чего начать.',
			placeholder: 'Ваш вопрос о жанре или теме'
		},
		studio: {
			suggestions: [
				'Чем известна студия?',
				'Лучшие работы студии',
				'Как начиналась её история?',
				'Кто стоит за студией?'
			],
			intro: 'Спросите о студии: история, известные работы, люди, почерк.',
			placeholder: 'Ваш вопрос о студии'
		}
	};
	const SUGGESTIONS = $derived(COPY[target].suggestions);

	let threads = $state<AiThread[]>([]);
	let current = $state<string | null>(null);
	let messages = $state<AiMessage[]>([]);
	let text = $state('');
	let streaming = $state('');
	let busy = $state(false);
	let error = $state('');
	let noProvider = $state(false);
	let loading = $state(true);
	let list = $state<HTMLDivElement>();
	let controller: AbortController | null = null;

	const thread = $derived(threads.find((t) => t.id === current));

	async function scrollDown() {
		await tick();
		list?.scrollTo({ top: list.scrollHeight });
	}

	async function open(id: string | null) {
		current = id;
		messages = [];
		error = '';
		if (!id) return;
		try {
			const detail = await getThread(api, id);
			if (current !== id) return;
			messages = detail.messages;
			await scrollDown();
		} catch (e) {
			error = errorMessage(e);
		}
	}

	onMount(() => {
		(async () => {
			try {
				threads = await listThreads(api, target, slug);
				// Вопрос по фрагменту — новое обсуждение; иначе — указанное или последнее.
				const start = quote ? null : (threadId ?? threads[0]?.id ?? null);
				await open(start);
			} catch (e) {
				error = errorMessage(e);
			} finally {
				loading = false;
			}
		})();
		return () => controller?.abort();
	});

	async function send(question = text) {
		const q = question.trim();
		if (!q || busy) return;
		busy = true;
		error = '';
		noProvider = false;
		try {
			let id = current;
			if (!id) {
				const created = await createThread(api, target, slug);
				threads = [created, ...threads];
				id = current = created.id;
			}
			const usedQuote = quote;
			messages = [
				...messages,
				{
					id: `local-${Date.now()}`,
					role: 'user',
					content: q,
					quote: usedQuote,
					chapter,
					created_at: new Date().toISOString()
				}
			];
			text = '';
			streaming = '';
			await scrollDown();
			controller = new AbortController();
			const answerId = await ask(
				authedFetch,
				id,
				{ text: q, quote: usedQuote, chapter, fraction },
				(delta) => {
					streaming += delta;
					void scrollDown();
				},
				controller.signal
			);
			messages = [
				...messages,
				{
					id: answerId,
					role: 'assistant',
					content: streaming,
					quote: null,
					chapter: null,
					created_at: new Date().toISOString()
				}
			];
			streaming = '';
			if (usedQuote) onquoteclear?.();
			// Название и счётчики обновились на сервере.
			threads = await listThreads(api, target, slug).catch(() => threads);
		} catch (e) {
			if (e instanceof NoProviderError) noProvider = true;
			else if (!(e instanceof DOMException && e.name === 'AbortError')) error = errorMessage(e);
			streaming = '';
		} finally {
			busy = false;
			controller = null;
		}
	}

	async function remove() {
		if (!current) return;
		const id = current;
		try {
			await deleteThread(api, id);
			threads = threads.filter((t) => t.id !== id);
			await open(threads[0]?.id ?? null);
		} catch (e) {
			error = errorMessage(e);
		}
	}

	function onKeydown(e: KeyboardEvent) {
		if (e.key === 'Enter' && !e.shiftKey) {
			e.preventDefault();
			void send();
		}
	}
	/** Открыт ли список обсуждений в шапке. */
	let menu = $state(false);
</script>

<svelte:window
	onclick={(e) => {
		if (menu && !(e.target as Element).closest('[data-threads]')) menu = false;
	}}
	onkeydown={(e) => e.key === 'Escape' && (menu = false)}
/>
<div class="flex h-full min-h-0 flex-col">
	<!-- Шапка чата: слева — какое обсуждение открыто (нажать — список), справа два понятных значка:
	     «+» начать новое и «×» удалить это. Список — свой, а не системный: родной выпадающий
	     список браузера выбивается из оформления и не оставляет места подсказкам. -->
	{#if threads.length || current}
	<div class="flex items-center gap-1 border-b border-base-300 px-3 py-1">
		<div class="relative flex min-w-0 flex-1 items-center gap-2" data-threads>
			<button
				type="button"
				class={[
					'flex size-8 shrink-0 items-center justify-center rounded-full transition focus-visible:ring-2 focus-visible:ring-base-content/40 focus-visible:outline-none disabled:opacity-40',
					menu
						? 'bg-base-content/10 text-base-content'
						: 'text-base-content/60 hover:bg-base-200 hover:text-base-content'
				]}
				aria-haspopup="listbox"
				aria-expanded={menu}
				disabled={busy || loading}
				title="Мои обсуждения"
				aria-label="Мои обсуждения"
				onclick={() => (menu = !menu)}
			>
				<svg
					class="size-[1.1rem]"
					viewBox="0 0 24 24"
					fill="none"
					stroke="currentColor"
					stroke-width="2"
					stroke-linecap="round"
					stroke-linejoin="round"
					aria-hidden="true"
					><path d="M3 12a9 9 0 1 0 3-6.7L3 8" /><path d="M3 3v5h5" /><path
						d="M12 7v5l3 2"
					/></svg
				>
			</button>
			<span class="min-w-0 flex-1 truncate text-sm">
				{#if current}<span class="font-semibold">{threads.find((t) => t.id === current)?.title}</span
					>{:else}<span class="text-base-content/50">История обсуждений</span>{/if}
			</span>
			{#if menu}
				<ul
					class="absolute top-full left-0 z-20 mt-2 max-h-72 w-[min(20rem,calc(100vw-2rem))] overflow-y-auto rounded-box border border-base-300 bg-base-200 p-1 shadow-2xl"
					role="listbox"
					aria-label="Обсуждения"
				>
					{#each [{ id: '', title: 'Новое обсуждение' }, ...threads] as t (t.id)}
						{@const active = (current ?? '') === t.id}
						<li role="option" aria-selected={active}>
							<button
								type="button"
								class={[
									'flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-sm transition hover:bg-base-content/10',
									active && 'bg-base-content/10'
								]}
								onclick={() => {
									menu = false;
									open(t.id || null);
								}}
							>
								<span class="min-w-0 flex-1 truncate">{t.title}</span>
								{#if active}<span class="size-1.5 shrink-0 rounded-full bg-base-content/70"></span>{/if}
							</button>
						</li>
					{/each}
				</ul>
			{/if}
		</div>
		{#if current}
			<button
				type="button"
				class="flex size-8 shrink-0 items-center justify-center rounded-full text-base-content/60 transition hover:bg-base-200 hover:text-base-content disabled:opacity-40"
				disabled={busy}
				title="Новое обсуждение"
				aria-label="Новое обсуждение"
				onclick={() => open(null)}
			>
				<svg
					class="size-4"
					viewBox="0 0 24 24"
					fill="none"
					stroke="currentColor"
					stroke-width="2"
					stroke-linecap="round"
					aria-hidden="true"><path d="M12 5v14M5 12h14" /></svg
				>
			</button>
			<button
				type="button"
				class="flex size-8 shrink-0 items-center justify-center rounded-full text-base-content/60 transition hover:bg-error/15 hover:text-error disabled:opacity-40"
				disabled={busy}
				title="Удалить это обсуждение"
				aria-label="Удалить это обсуждение"
				onclick={remove}
			>
				<svg
					class="size-4"
					viewBox="0 0 24 24"
					fill="none"
					stroke="currentColor"
					stroke-width="2"
					stroke-linecap="round"
					aria-hidden="true"><path d="M6 6l12 12M18 6 6 18" /></svg
				>
			</button>
		{/if}
	</div>
	{/if}

	<div bind:this={list} class="min-h-0 flex-1 overflow-y-auto p-3" aria-live="polite">
		{#if loading}
			<div class="flex justify-center py-10"><span class="loading loading-spinner"></span></div>
		{:else if !messages.length && !streaming}
			{#if !quote}
				<div class="flex flex-wrap gap-2">
					{#each SUGGESTIONS as s (s)}
						<button
							type="button"
							class="rounded-full border border-base-content/15 px-3.5 py-1.5 text-sm transition hover:border-base-content/40 hover:bg-base-content/5 disabled:opacity-50"
							disabled={busy}
							onclick={() => send(s)}
							>{s}</button
						>
					{/each}
				</div>
			{/if}
		{/if}
		<ul class="flex flex-col gap-4">
			{#each messages as m (m.id)}
				<li class={['flex', m.role === 'user' ? 'justify-end' : 'justify-start']}>
					<div
						class={[
							'max-w-[88%] rounded-2xl px-4 py-2.5 text-sm leading-relaxed',
							m.role === 'user'
								? 'rounded-br-md bg-base-content/10 ring-1 ring-base-content/10'
								: 'rounded-bl-md bg-base-200/80 ring-1 ring-base-content/5'
						]}
					>
						{#if m.quote}
							<blockquote
								class="mb-1 border-l-2 border-primary/60 pl-2 text-xs text-base-content/60"
							>
								{#if m.chapter}<span class="block font-semibold">{m.chapter}</span>{/if}
								<span class="line-clamp-4">«{m.quote}»</span>
							</blockquote>
						{/if}
						{#if m.role === 'assistant'}
							<Markdown text={m.content} />
						{:else}
							<p class="whitespace-pre-line">{m.content}</p>
						{/if}
					</div>
				</li>
			{/each}
			{#if busy}
				<li class="flex justify-start">
					<div
						class="max-w-[88%] rounded-2xl rounded-bl-md bg-base-200/80 px-4 py-2.5 text-sm leading-relaxed ring-1 ring-base-content/5"
					>
						{#if streaming}<Markdown text={streaming} />{:else}<span
								class="loading loading-xs loading-dots"
							></span>{/if}
					</div>
				</li>
			{/if}
		</ul>
	</div>

	{#if noProvider}
		<div role="alert" class="m-2 alert alert-soft text-sm alert-warning">
			<span
				>Чтобы обсуждать с ИИ, добавьте свой ключ (OpenAI, DeepSeek, Claude и другие) в настройках.</span
			>
			<a href="/settings/ai" class="btn btn-sm">Добавить ключ</a>
		</div>
	{/if}
	{#if error}
		<p role="alert" class="mx-2 mb-1 text-sm text-error">{error}</p>
	{/if}

	<form
		class="flex flex-col gap-2 border-t border-base-300 p-3"
		onsubmit={(e) => {
			e.preventDefault();
			void send();
		}}
	>
		{#if quote}
			<div class="flex items-start gap-2 rounded-box bg-base-200 p-2 text-xs">
				<span class="line-clamp-3 flex-1 text-base-content/70"
					>{chapter ? `${chapter}: ` : ''}«{quote}»</span
				>
				{#if onquoteclear}
					<button
						type="button"
						class="btn btn-ghost btn-xs"
						aria-label="Убрать фрагмент"
						onclick={onquoteclear}>✕</button
					>
				{/if}
			</div>
		{/if}
		<!-- Поле и отправка — одна капсула: кнопка внутри поля, справа, круглая. Стоп на её месте. -->
		<div
			class="flex items-end gap-2 rounded-3xl bg-base-200/70 p-1.5 pl-4 ring-1 ring-base-content/10 transition focus-within:ring-base-content/30"
		>
			<textarea
				class="max-h-40 min-h-10 flex-1 resize-none self-center border-0 bg-transparent py-2 text-sm outline-none placeholder:text-base-content/40"
				rows="1"
				maxlength="2000"
				placeholder={quote ? 'Что непонятно в этом фрагменте?' : COPY[target].placeholder}
				bind:value={text}
				onkeydown={onKeydown}
				disabled={loading}></textarea>
			{#if busy}
				<button
					type="button"
					class="flex size-10 shrink-0 items-center justify-center rounded-full bg-base-content/15 transition hover:bg-base-content/25"
					aria-label="Остановить"
					onclick={() => controller?.abort()}
				>
					<span class="size-3 rounded-[3px] bg-base-content"></span>
				</button>
			{:else}
				<button
					class="flex size-10 shrink-0 items-center justify-center rounded-full bg-base-content text-base-100 transition hover:bg-base-content/85 disabled:bg-base-content/10 disabled:text-base-content/30"
					disabled={!text.trim() || loading}
					aria-label="Спросить"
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
			{/if}
		</div>
		<p class="text-right text-[0.7rem] text-base-content/40">
			{#if thread}
				токенов: {thread.tokens_in.toLocaleString('ru')} вход · {thread.tokens_out.toLocaleString(
					'ru'
				)} ответ
			{:else}
				Ответы по вашему ключу ИИ — видны только вам
			{/if}
		</p>
	</form>
</div>
