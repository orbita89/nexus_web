// «Читаю»: книги, которые человек открывал в читалке, с долей прочитанного — для главной.
// Хранится на устройстве (как и место чтения, open.ts), по имени пользователя: главная — общий
// статический файл, и личный блок не должен стоить ни байта HTML, ни запроса к серверу.

export interface ReadingBook {
	slug: string;
	title: string;
	cover_url: string | null;
	/** Доля прочитанного, 0…1. */
	fraction: number;
	/** Когда читали последний раз (мс). */
	at: number;
}

/** Сколько книг помним: больше на главной всё равно не показать. */
export const READING_MAX = 12;
/** С этой доли книга считается дочитанной и из «Читаю» уходит. */
export const READ_DONE = 0.98;

const KEY = (user: string) => `nexus.reading.${user}`;

function parse(raw: string | null): ReadingBook[] {
	try {
		const list = JSON.parse(raw ?? '[]');
		return Array.isArray(list)
			? list.filter((b) => typeof b?.slug === 'string' && typeof b.fraction === 'number')
			: [];
	} catch {
		return [];
	}
}

/** Книги «Читаю», последние сверху; дочитанные не входят. */
export function readingList(user: string): ReadingBook[] {
	let raw: string | null;
	try {
		raw = localStorage.getItem(KEY(user));
	} catch {
		return [];
	}
	return parse(raw)
		.filter((b) => b.fraction < READ_DONE)
		.toSorted((a, b) => b.at - a.at);
}

/** Новый список после чтения книги: она — наверх, лишние — прочь. Чистая — под тесты. */
export function withBook(list: readonly ReadingBook[], book: ReadingBook): ReadingBook[] {
	return [book, ...list.filter((b) => b.slug !== book.slug)]
		.toSorted((a, b) => b.at - a.at)
		.slice(0, READING_MAX);
}

/** Запомнить, где человек в книге (зовёт читалка при каждом перелистывании). */
export function saveReading(user: string, book: Omit<ReadingBook, 'at'>, now = Date.now()) {
	try {
		const next = withBook(parse(localStorage.getItem(KEY(user))), { ...book, at: now });
		localStorage.setItem(KEY(user), JSON.stringify(next));
	} catch {
		// не сохранили — книги просто не будет в «Читаю»
	}
}
