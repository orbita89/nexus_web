// Отправка в реалтайм-соединение без загрузки его кода. Состояние чата (chat.svelte.ts) живёт в
// шапке на каждой странице; импортируй оно realtime.svelte.ts напрямую — код соединения попал бы
// во все страницы. Соединение регистрирует себя здесь, когда его модуль загрузился (вместе с
// панелью чата); до этого отправлять некуда — false, как и без соединения.
let sender: ((message: object) => boolean) | null = null;

export function setRealtimeSender(send: (message: object) => boolean) {
	sender = send;
}

/** Отправить сообщение в соединение (чат). false — соединения нет. */
export const sendRealtime = (message: object): boolean => sender?.(message) ?? false;
