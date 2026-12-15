// Morphy 0.2.6's day, Tuesday 15 Dec 2026 (Casper's plan, through the 0.2.6 release chat). Since the night v0.2.6 is Latest
// (new downloads get it) with `stagingPercentage: 0` in its three latest*.yml, which holds every installed Morphy
// (electron-updater 6.8.9 takes an update only below that percentage). Two steps, each run by the PC's task first and by this
// repo's workflow 20 minutes later as its backup (the same script; a second run finds the work done):
//   PHASE=early     15:00 Brussels (14:00 UTC): the early list gets 0.2.6. Their Morphy (allowPrerelease, channel 'beta')
//                   reads beta.yml / beta-mac.yml / beta-linux.yml of the newest version before latest*.yml (GitHubProvider:
//                   latest*.yml only when there is no beta file), so the three files as built go up under those names
//                   (./yml's copies: no stagingPercentage). Everyone else reads latest*.yml (still staged): unchanged.
//   PHASE=everyone  19:00 Brussels (18:00 UTC): every Morphy gets 0.2.6. The three latest*.yml back as built (the staging
//                   line out), then (POST=true, the workflow) the post in Discord's #releases, once (a "Morphy 0.2.6 is out"
//                   post by anyone in the newest 50 counts as done: the PC posts with its own copy of the bot).
// Checks first, each time: v0.2.6 is Latest (the night's step), not a draft or a pre-release; its files are the ones recorded
// (assets.json: size and GitHub digest); each latest*.yml is the recorded file or it plus one line "stagingPercentage: 0";
// each beta*.yml there is exactly its latest*.yml as recorded; ./yml's copies are the recorded files, latest-mac.yml keeps
// minimumSystemVersion 22.0.0 (macOS 13); SHA256SUMS.txt is every installer's GitHub digest. Read back after: GitHub's digests
// and the public files (github.com only).
// A scheduled run, and the PC's (EVENT=pc), acts only on 15 Dec 2026 from its hour (UTC); a run by hand any time. A workflow run
// that finishes switches its workflow off (DISABLE=false: not). A failed run DMs Casper once a day per workflow. DRY=true:
// every check and read, nothing changed, nothing posted, no DM. Never prints a token. Safe to run again.
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';

const REPO = 'casperaap/morphy-releases-';
const VERSION = '0.2.6', TAG = `v${VERSION}`, MAC_FLOOR = '22.0.0';
const YMLS = ['latest.yml', 'latest-mac.yml', 'latest-linux.yml'];
const BETA = { 'beta.yml': 'latest.yml', 'beta-mac.yml': 'latest-mac.yml', 'beta-linux.yml': 'latest-linux.yml' };
const STAGE = 'stagingPercentage: 0\n';
const PHASE = process.env.PHASE;
if (!['early', 'everyone'].includes(PHASE)) { console.log(`PHASE must be early or everyone, not "${PHASE}"`); process.exit(2); }
const DAY = '2026-12-15', FROM_HOUR = PHASE === 'early' ? 14 : 18; // UTC
const RELEASES_CHANNEL = '1556022919421886565';
const DRY = process.env.DRY === 'true';
const EVENT = process.env.EVENT || 'by hand';
const POST = PHASE === 'everyone' && process.env.POST === 'true';
const GH = { authorization: `Bearer ${process.env.GH_TOKEN}`, accept: 'application/vnd.github+json', 'x-github-api-version': '2022-11-28' };
const BOT = { authorization: `Bot ${process.env.DISCORD_BOT_TOKEN || ''}` };
const here = (name) => new URL(`./${name}`, import.meta.url);
const say = (s) => console.log(`[${new Date().toISOString()}] ${s}`);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const sha = (b) => createHash('sha256').update(b).digest('hex');
const WHAT = PHASE === 'early' ? 'to the early list at 15:00' : 'to everyone at 19:00';
const WHERE = EVENT === 'pc' ? 'the PC' : 'GitHub';
const result = { go: '', discord: '' };
let failed = false;

async function call(base, headers, method, url, body, type) {
	for (let i = 0; ; i++) {
		const r = await fetch(url.startsWith('https:') ? url : `${base}${url}`, { method, headers: { ...headers, ...(body ? { 'content-type': type || 'application/json' } : {}) }, body: body && !type ? JSON.stringify(body) : body });
		if ((r.status >= 500 || r.status === 429) && i < 4) { await sleep(r.status === 429 ? 8000 : 5000); continue; }
		if (r.status === 204) return null;
		const text = await r.text();
		if (!r.ok) { const e = new Error(`${method} ${url.split('?')[0].replace(/\/\d{6,}/g, '/…')} -> ${r.status} ${text.slice(0, 160)}`); e.status = r.status; throw e; }
		return text ? JSON.parse(text) : null;
	}
}
const gh = (method, url, body, type) => call('https://api.github.com', GH, method, url, body, type);
const discord = (method, url, body) => call('https://discord.com/api/v10', BOT, method, url, body);
const assetBytes = async (a) => { const r = await fetch(a.url, { headers: { ...GH, accept: 'application/octet-stream' } }); if (!r.ok) throw new Error(`${a.name} -> ${r.status}`); return Buffer.from(await r.arrayBuffer()); };
async function dm(line) {
	if (EVENT === 'pc') return; // the PC tells Morphy's main chat itself
	if (!process.env.DISCORD_DM_USER || !process.env.DISCORD_BOT_TOKEN) { say('no DM: the bot token or Casper\'s user id is missing'); return; }
	const ch = await discord('POST', '/users/@me/channels', { recipient_id: process.env.DISCORD_DM_USER });
	if (DRY) { say(`(dry) the DM channel opens; would DM Casper: ${line}`); return; }
	await discord('POST', `/channels/${ch.id}/messages`, { content: line.slice(0, 1900), allowed_mentions: { parse: [] } });
	say(`DM sent to Casper: ${line}`);
}
async function failedBefore() {
	if (!process.env.WORKFLOW) return false;
	try {
		const runs = (await gh('GET', `/repos/${REPO}/actions/workflows/${process.env.WORKFLOW}/runs?per_page=50`)).workflow_runs;
		return runs.some((r) => String(r.id) !== String(process.env.RUN_ID) && r.conclusion === 'failure' && r.created_at.slice(0, 10) === DAY);
	} catch { return false; }
}
async function finish() {
	const line = `Morphy ${VERSION} ${WHAT} (${WHERE}): ${[result.go, result.discord].filter(Boolean).join('; ')}`;
	say(line);
	if (failed && !DRY && (await failedBefore())) say('an earlier run failed and told Casper already: no DM this time');
	else { try { await dm(`${failed ? '⚠️ ' : '✅ '}${line}`); } catch (e) { say(`the DM failed: ${e.message}`); } }
	if (!failed && !DRY && process.env.WORKFLOW && process.env.DISABLE !== 'false') {
		try { await gh('PUT', `/repos/${REPO}/actions/workflows/${process.env.WORKFLOW}/disable`); say('the workflow is switched off (nothing more to do)'); } catch (e) { say(`could not switch the workflow off (${e.message}): its date guard keeps it harmless`); }
	}
	process.exit(failed ? 1 : 0);
}

// The date guard: a scheduled run and the PC's act only on 15 Dec 2026 from FROM_HOUR UTC (a run by hand any time; a dry run
// any time).
const now = new Date();
if ((EVENT === 'schedule' || EVENT === 'pc') && !DRY && !(now.toISOString().slice(0, 10) === DAY && now.getUTCHours() >= FROM_HOUR)) { say(`${EVENT} run on ${now.toISOString()}: not ${DAY} from ${FROM_HOUR}:00 UTC, nothing to do`); process.exit(0); }
say(`Morphy ${VERSION} ${WHAT}: ${DRY ? 'DRY run' : 'GO'} (${EVENT})`);

let wasDone = false;
try {
	const relOf = async () => { const all = (await gh('GET', `/repos/${REPO}/releases?per_page=30`)).filter((r) => r.tag_name === TAG); if (all.length !== 1) throw new Error(`${all.length} releases tagged ${TAG}`); return all[0]; };
	let rel = await relOf();
	const latest = await gh('GET', `/repos/${REPO}/releases/latest`);
	say(`${TAG}: ${rel.draft ? 'draft' : rel.prerelease ? 'pre-release' : 'published'}, ${rel.assets.length} files; Latest ${latest.tag_name}`);
	if (latest.tag_name !== TAG || rel.draft || rel.prerelease) throw new Error(`${TAG} isn't Latest (Latest is ${latest.tag_name}): the night's step didn't happen. Nothing done: look first`);
	const want = JSON.parse(readFileSync(here('assets.json'), 'utf8')).assets;
	let have = Object.fromEntries(rel.assets.map((a) => [a.name, a]));
	const changed = [];
	for (const [n, w] of Object.entries(want)) if (!YMLS.includes(n)) { if (!have[n]) changed.push(`${n} is gone`); else if (have[n].size !== w.size || have[n].digest !== w.digest) changed.push(`${n} changed`); }
	for (const n of Object.keys(have)) if (!want[n] && !BETA[n]) changed.push(`${n} is new`);
	if (changed.length) throw new Error(`the release's files aren't the ones recorded: ${changed.join(', ')}`);
	const copy = {}, staged = [], gone = [];
	for (const n of YMLS) {
		copy[n] = readFileSync(here(`yml/${n}`));
		if (`sha256:${sha(copy[n])}` !== want[n].digest || copy[n].length !== want[n].size) throw new Error(`./yml/${n} isn't the recorded ${n}`);
		const o = copy[n].toString('utf8');
		if (!new RegExp(`^version: ${VERSION.replace(/\./g, '\\.')}\\s*$`, 'm').test(o)) throw new Error(`${n} doesn't say ${VERSION}`);
		if (/^stagingPercentage:/m.test(o)) throw new Error(`./yml/${n} has a stagingPercentage`);
		if (n === 'latest-mac.yml' && !new RegExp(`^minimumSystemVersion: ['"]?${MAC_FLOOR.replace(/\./g, '\\.')}['"]?\\s*$`, 'm').test(o)) throw new Error(`latest-mac.yml lost minimumSystemVersion ${MAC_FLOOR}`);
		if (!have[n]) { gone.push(n); continue; }
		if (have[n].digest === want[n].digest && have[n].size === want[n].size) continue;
		const text = (await assetBytes(have[n])).toString('utf8');
		if (text !== o + STAGE) throw new Error(`${n} on the release is neither the recorded file nor it with "${STAGE.trim()}" added`);
		staged.push(n);
	}
	const betaTodo = [];
	for (const [b, n] of Object.entries(BETA)) {
		if (!have[b]) { betaTodo.push(b); continue; }
		if (have[b].digest !== want[n].digest || have[b].size !== want[n].size) throw new Error(`${b} on the release isn't ${n} as built`);
	}
	const installers = rel.assets.filter((a) => /\.(exe|dmg|zip|AppImage|deb)$/.test(a.name));
	const sums = Object.fromEntries([...(await assetBytes(have['SHA256SUMS.txt'])).toString('utf8').matchAll(/^([0-9a-f]{64})\s+\*?(\S+)\s*$/gm)].map((m) => [m[2], m[1]]));
	for (const a of installers) if (`sha256:${sums[a.name]}` !== a.digest) throw new Error(`SHA256SUMS.txt doesn't say ${a.name}'s GitHub digest`);
	if (Object.keys(sums).length !== installers.length) throw new Error('SHA256SUMS.txt names other files than the installers');
	say(`checks fine: ${rel.assets.length} files as recorded; latest*.yml ${staged.length ? `staged: ${staged.join(', ')}` : 'not staged'}${gone.length ? `, gone (a run stopped mid-way): ${gone.join(', ')}` : ''}; beta*.yml ${betaTodo.length ? `missing: ${betaTodo.join(', ')}` : 'all up'}; macOS 13 floor kept, SHA256SUMS matches ${installers.length} installers`);

	const upload = async (name, body, digest) => {
		try {
			const a = await gh('POST', `https://uploads.github.com/repos/${REPO}/releases/${rel.id}/assets?name=${encodeURIComponent(name)}`, body, 'application/octet-stream');
			if (a.digest !== digest) throw new Error(`${name}: GitHub's digest ${a.digest} after the upload isn't the recorded one`);
		} catch (e) {
			// (another run put the same file up first: the same bytes are fine)
			if (e.status !== 422) throw e;
			const now = (await relOf()).assets.find((x) => x.name === name);
			if (!now || now.digest !== digest) throw e;
			say(`${name} was put up by another run in the meantime: the same bytes`);
		}
	};
	const publicSays = async (path, ok, what) => {
		let seen = '';
		for (let i = 0; i < 12; i++) {
			const r = await fetch(`https://github.com/${REPO}/releases/${path}`, { cache: 'no-store' });
			seen = r.ok ? await r.text() : `(${r.status})`;
			if (ok(seen)) return;
			await sleep(10000);
		}
		throw new Error(`the public ${path.split('/').pop()} isn't ${what}: ${seen.slice(0, 60)}`);
	};
	const unstaged = (s) => s.includes(`version: ${VERSION}`) && !/^stagingPercentage:/m.test(s);

	if (PHASE === 'early') {
		wasDone = betaTodo.length === 0;
		if (DRY) result.go = `dry: checks fine, would put up ${betaTodo.join(', ') || 'nothing (done already)'}`;
		else {
			for (const b of betaTodo) { await upload(b, copy[BETA[b]], want[BETA[b]].digest); say(`${b} up: ${BETA[b]} as built (no stagingPercentage)`); }
			rel = await relOf();
			have = Object.fromEntries(rel.assets.map((a) => [a.name, a]));
			for (const [b, n] of Object.entries(BETA)) if (!have[b] || have[b].digest !== want[n].digest) throw new Error(`read back: ${b} isn't ${n} as built`);
			for (const b of Object.keys(BETA)) await publicSays(`download/${TAG}/${b}`, unstaged, `${VERSION} without stagingPercentage`);
			result.go = `the early list gets ${VERSION} (GitHub confirms beta.yml, beta-mac.yml, beta-linux.yml up as built${wasDone ? ', done by an earlier run' : ''}; everyone else still held by latest*.yml's staging${staged.length ? '' : ' (no staging any more: everyone has it too)'})`;
		}
	} else {
		const todo = [...gone, ...staged];
		wasDone = todo.length === 0;
		if (DRY) result.go = `dry: checks fine, would put back ${todo.join(', ') || 'nothing (done already)'}`;
		else {
			for (const n of todo) {
				if (have[n]) { try { await gh('DELETE', `/repos/${REPO}/releases/assets/${have[n].id}`); } catch (e) { if (e.status !== 404) throw e; } }
				await upload(n, copy[n], want[n].digest);
				say(`${n} as built again (no stagingPercentage)`);
			}
			rel = await relOf();
			const back = Object.fromEntries(rel.assets.map((a) => [a.name, a]));
			const off = Object.entries(want).filter(([n, w]) => !back[n] || back[n].digest !== w.digest || back[n].size !== w.size).map(([n]) => n);
			if (off.length) throw new Error(`read back: ${off.join(', ')} not as recorded`);
			for (const n of YMLS) await publicSays(`latest/download/${n}`, unstaged, `${VERSION} without stagingPercentage`);
			result.go = `${TAG} is for everyone (GitHub confirms: every file as recorded, the public latest*.yml say ${VERSION} with no staging${wasDone ? ', done by an earlier run' : ''})`;
		}
	}
} catch (e) {
	failed = true;
	result.go = `${PHASE} FAILED: ${e.message}.${PHASE === 'everyone' ? ' Not posted in Discord.' : ''} Look: github.com/${REPO}/actions`;
	if (!DRY) await finish();
}

// ---- the post in #releases (the workflow's everyone run; the PC posts with discord-post-026.mjs)
if (PHASE === 'everyone' && (POST || (DRY && EVENT !== 'pc'))) {
	try {
		if (!process.env.DISCORD_BOT_TOKEN) throw new Error('no DISCORD_BOT_TOKEN secret');
		const me = await discord('GET', '/users/@me');
		const e = JSON.parse(readFileSync(here('discord.json'), 'utf8'));
		const embed = { title: e.title, url: e.url, color: e.color, description: e.description.join('\n'), footer: e.footer };
		if (!embed.title.includes(`Morphy ${VERSION} is out`)) throw new Error('the post\'s title doesn\'t say the version');
		if (/—/.test(embed.title + embed.description)) throw new Error('the post holds an em dash');
		if (embed.description.length > 4000) throw new Error(`the post is ${embed.description.length} characters (an embed allows 4096)`);
		const said = (m) => [m.content || '', ...(m.embeds || []).flatMap((x) => [x.title || '', x.description || ''])].join('\n');
		const find = async () => (await discord('GET', `/channels/${RELEASES_CHANNEL}/messages?limit=50`)).find((m) => said(m).includes(`Morphy ${VERSION} is out`));
		const there = await find();
		if (there) { say(`the post is there already (${there.id}, by ${there.author?.username})`); result.discord = 'Discord post was there already'; }
		else if (DRY) { say(`dry: the bot (${me.username}) reads #releases; would post ${embed.description.length} characters:\n${embed.title}\n${embed.description}\n[footer] ${embed.footer.text}`); result.discord = 'dry: would post in #releases'; }
		else {
			const posted = await discord('POST', `/channels/${RELEASES_CHANNEL}/messages`, { embeds: [{ ...embed, timestamp: new Date().toISOString() }], allowed_mentions: { parse: [] } });
			const back = await discord('GET', `/channels/${RELEASES_CHANNEL}/messages/${posted.id}`);
			const same = back.embeds?.[0]?.title === embed.title && back.embeds?.[0]?.description === embed.description;
			say(`posted ${posted.id}; read back: the same text ${same}`);
			if (!same) throw new Error(`posted (${posted.id}) but it doesn't read back as sent`);
			result.discord = 'posted in #releases';
		}
	} catch (x) {
		failed = true;
		result.discord = `Discord post FAILED: ${x.message}`;
	}
}
await finish();
