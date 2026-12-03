#!/usr/bin/env node
/**
 * Lighthouse по ключевым страницам: телефон и компьютер, итог таблицей, код 1 — если Performance
 * ниже порога. Запускать вручную после изменений, когда поднят `pnpm dev:isr` (шлюз на :443/:80).
 *
 *   pnpm lighthouse                          — страницы по умолчанию, порог 90
 *   pnpm lighthouse https://localhost/films/x — свои адреса
 *   LH_MIN=95 LH_RUNS=3 pnpm lighthouse      — порог и число прогонов (берётся медиана)
 *
 * Отчёты HTML — в .lighthouse/ (в git не попадают). Ноутбук под нагрузкой сбрасывает частоту —
 * смотрите на benchmarkIndex в выводе: ниже ~1000 цифрам верить нельзя, закройте лишнее.
 */
import { execFileSync } from 'node:child_process';
import { mkdirSync, readFileSync } from 'node:fs';

const DEFAULT_URLS = [
	'https://localhost/films/the-odyssey-2026',
	'https://localhost/films/the-scarecrow-1920'
];
const urls = process.argv.slice(2).length ? process.argv.slice(2) : DEFAULT_URLS;
const MIN = Number(process.env.LH_MIN ?? 90);
const RUNS = Math.max(1, Number(process.env.LH_RUNS ?? 1));
const OUT = '.lighthouse';
mkdirSync(OUT, { recursive: true });

const median = (xs) => [...xs].sort((a, b) => a - b)[Math.floor(xs.length / 2)];
const ms = (v) =>
	v == null ? '—' : v >= 1000 ? `${(v / 1000).toFixed(1)}s` : `${Math.round(v)}ms`;

function run(url, preset, i) {
	const name = `${url.replace(/^https?:\/\//, '').replace(/[^\w]+/g, '_')}.${preset}.${i}`;
	const base = `${OUT}/${name}`;
	const args = [
		'-y',
		'lighthouse@12.2.1',
		url,
		'--quiet',
		'--only-categories=performance,accessibility,best-practices,seo',
		'--output=json',
		'--output=html',
		`--output-path=${base}`,
		'--chrome-flags=--headless=new --ignore-certificate-errors'
	];
	if (preset === 'desktop') args.push('--preset=desktop');
	execFileSync('npx', args, { stdio: ['ignore', 'ignore', 'inherit'] });
	const r = JSON.parse(readFileSync(`${base}.report.json`, 'utf8'));
	const a = r.audits;
	return {
		perf: Math.round(r.categories.performance.score * 100),
		a11y: Math.round(r.categories.accessibility.score * 100),
		bp: Math.round(r.categories['best-practices'].score * 100),
		seo: Math.round(r.categories.seo.score * 100),
		fcp: a['first-contentful-paint'].numericValue,
		lcp: a['largest-contentful-paint'].numericValue,
		tbt: a['total-blocking-time'].numericValue,
		cls: a['cumulative-layout-shift'].numericValue,
		bench: r.environment.benchmarkIndex,
		report: `${base}.report.html`
	};
}

const rows = [];
for (const url of urls) {
	for (const preset of ['mobile', 'desktop']) {
		const all = Array.from({ length: RUNS }, (_, i) => run(url, preset, i));
		const pick = all.find((r) => r.perf === median(all.map((x) => x.perf)));
		rows.push({ url, preset, ...pick });
		console.log(
			`${preset.padEnd(7)} ${String(pick.perf).padStart(3)} perf  a11y ${pick.a11y}  bp ${pick.bp}  seo ${pick.seo}` +
				`  FCP ${ms(pick.fcp)}  LCP ${ms(pick.lcp)}  TBT ${ms(pick.tbt)}  CLS ${pick.cls.toFixed(3)}` +
				`  bench ${Math.round(pick.bench)}  ${url}`
		);
	}
}

const slow = rows.filter((r) => r.bench < 1000);
if (slow.length)
	console.log('\n⚠ benchmarkIndex < 1000 — процессор занят или сбросил частоту, цифры занижены.');
const bad = rows.filter((r) => r.perf < MIN);
if (bad.length) {
	console.log(`\n✗ Performance ниже ${MIN}:`);
	for (const r of bad) console.log(`  ${r.preset} ${r.perf}  ${r.url}  → ${r.report}`);
	process.exit(1);
}
console.log(`\n✓ Всё не ниже ${MIN}. Отчёты: ${OUT}/`);
