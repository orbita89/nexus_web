<script lang="ts">
	import type { Snippet } from 'svelte';
	import { session } from '#lib/auth/session.svelte.ts';
	import { readingList, type ReadingBook } from '#lib/reader/reading.ts';
	import Poster from './Poster.svelte';

	// «Читаю» на главной: книги, начатые в читалке, с долей прочитанного — продолжить в один клик.
	// Главная — общий статический файл, поэтому блок рисуется только в браузере из списка на
	// устройстве (reading.ts): ни байта в HTML, ни запроса к серверу. У гостя и у того, кто ещё
	// ничего не открывал, блока нет.
	let {
		head
	}: { head: Snippet<[id: string, title: string, href?: string, more?: string, n?: string]> } =
		$props();

	let books = $state<ReadingBook[]>([]);
	$effect(() => {
		const user = session.status === 'authed' ? session.user?.username : null;
		books = user ? readingList(user) : [];
	});
	const pct = (b: ReadingBook) => Math.max(1, Math.round(b.fraction * 100));
</script>

{#if books.length}
	<section class="reading-gap" aria-labelledby="v2-reading">
		{@render head('v2-reading', 'Читаю')}
		<ul class="reading" aria-label="Книги, которые вы читаете">
			{#each books as book (book.slug)}
				<li>
					<a href="/books/{book.slug}/read" class="book group" data-sveltekit-preload-data="off">
						<span class="cover"
							><Poster
								title={book.title}
								kind="book"
								coverUrl={book.cover_url}
								sizes="3.5rem"
								small
							/></span
						>
						<span class="min-w-0 flex-1">
							<span class="title">{book.title}</span>
							<span class="meta">Прочитано {pct(book)}%</span>
							<span class="bar" aria-hidden="true"><i style="width:{pct(book)}%"></i></span>
							<span class="go">Продолжить <span aria-hidden="true">→</span></span>
						</span>
					</a>
				</li>
			{/each}
		</ul>
	</section>
{/if}

<style>
	.reading-gap {
		margin-bottom: clamp(2.75rem, 6vw, 6rem);
	}
	.reading {
		display: grid;
		grid-template-columns: minmax(0, 1fr);
		gap: 0.75rem;
	}
	@media (min-width: 48rem) {
		.reading {
			grid-template-columns: repeat(2, minmax(0, 1fr));
		}
	}
	@media (min-width: 80rem) {
		.reading {
			grid-template-columns: repeat(3, minmax(0, 1fr));
		}
	}
	.book {
		display: flex;
		align-items: center;
		gap: 1rem;
		border-radius: 1rem;
		padding: 0.75rem;
		background: color-mix(in oklch, var(--color-base-200) 60%, transparent);
		border: 1px solid rgb(255 255 255 / 0.06);
		transition: background-color 0.2s;
	}
	.book:hover {
		background: var(--color-base-200);
	}
	.cover {
		width: 3.5rem;
		flex-shrink: 0;
		overflow: hidden;
		border-radius: 0.5rem;
	}
	.title {
		display: block;
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
		font-weight: 600;
	}
	.book:hover .title,
	.book:hover .go {
		color: var(--color-primary);
	}
	.meta,
	.go {
		display: block;
		font-size: 0.8125rem;
		color: color-mix(in oklch, var(--color-base-content) 70%, transparent);
	}
	.bar {
		display: block;
		height: 0.25rem;
		margin: 0.375rem 0;
		border-radius: 999px;
		overflow: hidden;
		background: rgb(255 255 255 / 0.08);
	}
	.bar i {
		display: block;
		height: 100%;
		border-radius: inherit;
		background: var(--color-primary);
	}
</style>
