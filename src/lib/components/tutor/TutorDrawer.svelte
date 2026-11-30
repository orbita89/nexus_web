<script lang="ts">
	import { targetLabel, type TutorTarget } from '#lib/tutor/api.ts';
	import TutorChat from './TutorChat.svelte';
	import { chat } from '#lib/chat/chat.svelte.ts';

	// Панель ИИ-преподавателя справа поверх страницы (на телефоне — на весь экран). Закрывается
	// крестиком, щелчком мимо и Esc. Чат внутри создаётся заново при каждом открытии.
	/**
	 * Переносит узел в <body>. Шапка фильма с трейлером растянута через transform, а у такого
	 * родителя `position: fixed` считается от него, а не от окна: панель оказывалась урезана
	 * размером шапки. В <body> она снова на весь экран, как и везде.
	 */
	function portal(node: HTMLElement) {
		document.body.appendChild(node);
		return { destroy: () => node.remove() };
	}

	let {
		open = $bindable(false),
		slug,
		target = 'book',
		title,
		quote = $bindable(null),
		chapter = null,
		fraction = null
	}: {
		open?: boolean;
		slug: string;
		target?: TutorTarget;
		title: string;
		quote?: string | null;
		chapter?: string | null;
		fraction?: number | null;
	} = $props();
</script>

<svelte:window onkeydown={(e) => open && e.key === 'Escape' && (open = false)} />

{#if open}
	<div
		use:portal
		class={[
			'fixed inset-x-0 top-16 bottom-0 z-[80] flex justify-end',
			// Панель чата лежит вне слоя страницы и рисуется поверх: без отступа она закрывала правый
			// край ИИ-панели вместе с кнопками. Отступ — ширина панели чата (свёрнутой или нет).
			chat.collapsed ? 'lg:pr-16' : 'lg:pr-80'
		]}
		role="dialog"
		aria-modal="true"
		aria-label="ИИ-преподаватель"
	>
		<button
			type="button"
			class="absolute inset-0 bg-black/40"
			aria-label="Закрыть"
			onclick={() => (open = false)}
		></button>
		<div
			class="relative flex h-full w-full max-w-lg flex-col bg-base-100 text-base-content shadow-2xl"
		>
			<header class="flex items-center gap-2 border-b border-base-300 px-3 py-2">
				<div class="min-w-0 flex-1">
					<p class="text-sm font-semibold">
						{target === 'book' ? 'ИИ-преподаватель' : 'Обсуждение с ИИ'}
					</p>
					<p class="truncate text-xs text-base-content/50">
						{targetLabel(target, title)}
					</p>
				</div>
				<button
					type="button"
					class="btn btn-circle btn-ghost btn-sm"
					aria-label="Закрыть"
					onclick={() => (open = false)}>✕</button
				>
			</header>
			<div class="min-h-0 flex-1">
				<TutorChat
					{slug}
					{target}
					{quote}
					{chapter}
					{fraction}
					onquoteclear={() => (quote = null)}
				/>
			</div>
		</div>
	</div>
{/if}
