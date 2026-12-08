// Morphy 0.2.5 to everyone, Tuesday 8 Dec 2026 at 15:00 Brussels (14:00 UTC), with the computer that built it switched off.
// Run by .github/workflows/morphy-0.2.5-everyone.yml (every 10 minutes that day until one run finishes; then it switches itself
// off). v0.2.5 is Latest since the night (new downloads get it) with `stagingPercentage: 0` in its three latest*.yml, which
// holds every installed Morphy (electron-updater takes an update only below that percentage). This step puts the three files
// back as built (the copies in ./yml/, each checked against assets.json): then every Morphy updates within a few hours.
// From 0.2.4's everyone.mjs, its Latest step replaced by the staging line taken out:
//   A  checks: v0.2.5 is Latest (the night's step; not this one's to do), not a draft or a pre-release; its files are the ones
//      recorded the night before (assets.json: size and GitHub digest), the three latest*.yml either as recorded or the
//      recorded file plus one line "stagingPercentage: 0" (nothing else changed), ./yml's copies exactly the recorded ones,
//      latest-mac.yml keeps minimumSystemVersion 22.0.0 (macOS 13), SHA256SUMS.txt is every installer's GitHub digest. Then
//      each staged yml replaced by its copy (delete, upload, GitHub's digest compared), and GitHub's word read back: every file
//      as recorded, and the public …/releases/latest/download/latest*.yml say 0.2.5 with no stagingPercentage.
//   C  only when A holds: the release post in Discord's #releases (discord.json, the bot's embed: 0.2.4's text with 0.2.5),
//      DOCS_WAIT_MIN after the staging came out (this repo's token can't read morphy-site, a private repo: the docs' time; a
//      run that finds it done already posts at once). Posts once: a bot post in the channel's newest 50 that says "Morphy 0.2.5
//      is out" is taken as done. Read back.
//   Then one line to Casper (a DM from the bot), and the workflow switched off.
// A failed run DMs Casper only if no earlier run of this workflow failed (the next runs try again every 10 minutes, quietly).
// DRY=true: every check and read, nothing changed, nothing posted, no DM (the bot's sign-in and both channels are checked).
// Never prints a token. Each part is safe to run again: done parts are seen and skipped; a yml gone (a run stopped between its
// delete and its upload) goes up from its copy.
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';

const REPO = 'casperaap/morphy-releases-', SITE = 'casperaap/morphy-site';
const VERSION = '0.2.5', TAG = `v${VERSION}`, MAC_FLOOR = '22.0.0';
const YMLS = ['latest.yml', 'latest-mac.yml', 'latest-linux.yml'];
const STAGE = 'stagingPercentage: 0\n';
const DAY = '2026-12-08', FROM_HOUR = 14; // UTC
const SITE_ARMED = 'ac82fd0d8532440c83c61db610f8d91b08610d47'; // the docs workflow's own commit on morphy-site main (set when armed)
const DOCS_WAIT_MIN = 16; // morphy-site can't be read from here (a private repo): the post waits this long after the staging came out
const RELEASES_CHANNEL = '1556022919421886565';
const DRY = process.env.DRY === 'true';
const SCHEDULED = process.env.EVENT === 'schedule';
const GH = { authorization: `Bearer ${process.env.GH_TOKEN}`, accept: 'application/vnd.github+json', 'x-github-api-version': '2022-11-28' };
const BOT = { authorization: `Bot ${process.env.DISCORD_BOT_TOKEN || ''}` };
const here = (name) => new URL(`./${name}`, import.meta.url);
const say = (s) => console.log(`[${new Date().toISOString()}] ${s}`);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const sha = (b) => createHash('sha256').update(b).digest('hex');
const result = { go: '', discord: '' };
let failed = false, wasDone = false;

async function call(base, headers, method, url, body, type) {
	for (let i = 0; ; i++) {
		const r = await fetch(url.startsWith('https:') ? url : `${base}${url}`, { method, headers: { ...headers, ...(body ? { 'content-type': type || 'application/json' } : {}) }, body: body && !type ? JSON.stringify(body) : body });
		if ((r.status >= 500 || r.status === 429) && i < 4) { await sleep(r.status === 429 ? 8000 : 5000); continue; }
		if (r.status === 204) return null;
		const text = await r.text();
		if (!r.ok) throw new Error(`${method} ${url.split('?')[0].replace(/\/\d{6,}/g, '/…')} -> ${r.status} ${text.slice(0, 160)}`);
		return text ? JSON.parse(text) : null;
	}
}
const gh = (method, url, body, type) => call('https://api.github.com', GH, method, url, body, type);
const discord = (method, url, body) => call('https://discord.com/api/v10', BOT, method, url, body);
const assetBytes = async (a) => { const r = await fetch(a.url, { headers: { ...GH, accept: 'application/octet-stream' } }); if (!r.ok) throw new Error(`${a.name} -> ${r.status}`); return Buffer.from(await r.arrayBuffer()); };
async function dm(line) {
	if (!process.env.DISCORD_DM_USER || !process.env.DISCORD_BOT_TOKEN) { say('no DM: the bot token or Casper\'s user id is missing'); return; }
	const ch = await discord('POST', '/users/@me/channels', { recipient_id: process.env.DISCORD_DM_USER });
	if (DRY) { say(`(dry) the DM channel opens; would DM Casper: ${line}`); return; }
	await discord('POST', `/channels/${ch.id}/messages`, { content: line.slice(0, 1900), allowed_mentions: { parse: [] } });
	say(`DM sent to Casper: ${line}`);
}
/** An earlier run of this workflow that failed (so Casper has had a DM about it already). */
async function failedBefore() {
	if (!process.env.WORKFLOW) return false;
	try {
		const runs = (await gh('GET', `/repos/${REPO}/actions/workflows/${process.env.WORKFLOW}/runs?per_page=50`)).workflow_runs;
		return runs.some((r) => String(r.id) !== String(process.env.RUN_ID) && r.conclusion === 'failure' && r.created_at.slice(0, 10) === DAY);
	} catch { return false; }
}
async function finish() {
	const line = `Morphy ${VERSION} at 15:00 (GitHub): ${[result.go, result.discord].filter(Boolean).join('; ')}`;
	say(line);
	if (failed && !DRY && (await failedBefore())) say('an earlier run failed and told Casper already: no DM this time');
	else { try { await dm(`${failed ? '⚠️ ' : '✅ '}${line}`); } catch (e) { say(`the DM failed: ${e.message}`); } }
	if (!failed && !DRY && process.env.WORKFLOW) {
		try { await gh('PUT', `/repos/${REPO}/actions/workflows/${process.env.WORKFLOW}/disable`); say('the workflow is switched off (nothing more to do)'); } catch (e) { say(`could not switch the workflow off (${e.message}): its date guard keeps it harmless`); }
	}
	process.exit(failed ? 1 : 0);
}

// The date guard: a scheduled run acts only on 8 Dec 2026 from 14:00 UTC (a run by hand, workflow_dispatch, any time).
const now = new Date();
if (SCHEDULED && !(now.toISOString().slice(0, 10) === DAY && now.getUTCHours() >= FROM_HOUR)) { say(`scheduled run on ${now.toISOString()}: not ${DAY} from ${FROM_HOUR}:00 UTC, nothing to do`); process.exit(0); }
say(`Morphy ${VERSION} to everyone: ${DRY ? 'DRY run' : 'GO'} (${process.env.EVENT || 'by hand'})`);
if (!DRY && !/^[0-9a-f]{40}$/.test(SITE_ARMED)) { failed = true; result.go = 'not armed: SITE_ARMED is not a commit. Nothing changed'; await finish(); }

// ---- A: everyone (the staging line out)
try {
	const relOf = async () => { const all = (await gh('GET', `/repos/${REPO}/releases?per_page=30`)).filter((r) => r.tag_name === TAG); if (all.length !== 1) throw new Error(`${all.length} releases tagged ${TAG}`); return all[0]; };
	let rel = await relOf();
	const latest = await gh('GET', `/repos/${REPO}/releases/latest`);
	say(`${TAG}: ${rel.draft ? 'draft' : rel.prerelease ? 'pre-release' : 'published'}, ${rel.assets.length} files; Latest ${latest.tag_name}`);
	if (latest.tag_name !== TAG || rel.draft || rel.prerelease) throw new Error(`${TAG} isn't Latest (Latest is ${latest.tag_name}): the night's step didn't happen. Not sent to everyone: look first`);
	const want = JSON.parse(readFileSync(here('assets.json'), 'utf8')).assets;
	const have = Object.fromEntries(rel.assets.map((a) => [a.name, a]));
	const changed = [];
	for (const [n, w] of Object.entries(want)) if (!YMLS.includes(n)) { if (!have[n]) changed.push(`${n} is gone`); else if (have[n].size !== w.size || have[n].digest !== w.digest) changed.push(`${n} changed`); }
	for (const n of Object.keys(have)) if (!want[n]) changed.push(`${n} is new`);
	if (changed.length) throw new Error(`the release's files aren't the ones recorded: ${changed.join(', ')}`);
	const copy = {}, todo = [];
	for (const n of YMLS) {
		copy[n] = readFileSync(here(`yml/${n}`));
		if (`sha256:${sha(copy[n])}` !== want[n].digest || copy[n].length !== want[n].size) throw new Error(`./yml/${n} isn't the recorded ${n}`);
		const o = copy[n].toString('utf8');
		if (!new RegExp(`^version: ${VERSION.replace(/\./g, '\\.')}\\s*$`, 'm').test(o)) throw new Error(`${n} doesn't say ${VERSION}`);
		if (/^stagingPercentage:/m.test(o)) throw new Error(`./yml/${n} has a stagingPercentage`);
		if (n === 'latest-mac.yml' && !new RegExp(`^minimumSystemVersion: ['"]?${MAC_FLOOR.replace(/\./g, '\\.')}['"]?\\s*$`, 'm').test(o)) throw new Error(`latest-mac.yml lost minimumSystemVersion ${MAC_FLOOR}`);
		if (!have[n]) { todo.push(n); say(`${n} is gone from the release (a run stopped mid-way): its copy goes up`); continue; }
		if (have[n].digest === want[n].digest && have[n].size === want[n].size) continue;
		const text = (await assetBytes(have[n])).toString('utf8');
		if (text !== o + STAGE) throw new Error(`${n} on the release is neither the recorded file nor it with "${STAGE.trim()}" added`);
		todo.push(n);
	}
	const installers = rel.assets.filter((a) => /\.(exe|dmg|zip|AppImage|deb)$/.test(a.name));
	const sums = Object.fromEntries([...(await assetBytes(have['SHA256SUMS.txt'])).toString('utf8').matchAll(/^([0-9a-f]{64})\s+\*?(\S+)\s*$/gm)].map((m) => [m[2], m[1]]));
	for (const a of installers) if (`sha256:${sums[a.name]}` !== a.digest) throw new Error(`SHA256SUMS.txt doesn't say ${a.name}'s GitHub digest`);
	if (Object.keys(sums).length !== installers.length) throw new Error('SHA256SUMS.txt names other files than the installers');
	wasDone = todo.length === 0;
	say(`checks fine: ${rel.assets.length} files as recorded, ${todo.length ? `staged: ${todo.join(', ')}` : 'no yml staged any more'}; macOS 13 floor kept, SHA256SUMS matches ${installers.length} installers`);
	if (DRY) result.go = `dry: checks fine, would put back ${todo.join(', ') || 'nothing (done already)'}`;
	else {
		for (const n of todo) {
			if (have[n]) await gh('DELETE', `/repos/${REPO}/releases/assets/${have[n].id}`);
			const a = await gh('POST', `https://uploads.github.com/repos/${REPO}/releases/${rel.id}/assets?name=${encodeURIComponent(n)}`, copy[n], 'application/octet-stream');
			if (a.digest !== want[n].digest) throw new Error(`${n}: GitHub's digest ${a.digest} after the upload isn't the recorded one`);
			say(`${n} as built again (no stagingPercentage)`);
		}
		rel = await relOf();
		const back = Object.fromEntries(rel.assets.map((a) => [a.name, a]));
		const off = Object.entries(want).filter(([n, w]) => !back[n] || back[n].digest !== w.digest || back[n].size !== w.size).map(([n]) => n);
		if (off.length || rel.assets.length !== Object.keys(want).length) throw new Error(`read back: ${off.join(', ') || `${rel.assets.length} files`} not as recorded`);
		for (const n of YMLS) {
			let seen = '';
			for (let i = 0; i < 12; i++) {
				const r = await fetch(`https://github.com/${REPO}/releases/latest/download/${n}`, { cache: 'no-store' });
				seen = r.ok ? await r.text() : `(${r.status})`;
				if (seen.includes(`version: ${VERSION}`) && !/^stagingPercentage:/m.test(seen)) break;
				await sleep(10000);
			}
			if (!seen.includes(`version: ${VERSION}`) || /^stagingPercentage:/m.test(seen)) throw new Error(`the public ${n} isn't ${VERSION} without stagingPercentage: ${seen.slice(0, 60)}`);
		}
		result.go = `${TAG} is for everyone (GitHub confirms: every file as recorded, the public latest*.yml say ${VERSION} with no staging${wasDone ? ', done by an earlier run' : ''})`;
	}
} catch (e) {
	failed = true;
	result.go = `go FAILED: ${e.message}. Not posted in Discord. Look: github.com/${REPO}/actions`;
	if (!DRY) await finish(); // (a dry run goes on to read the Discord part too)
}

// ---- C: Discord #releases, the docs' time after the staging came out
try {
	if (!process.env.DISCORD_BOT_TOKEN) throw new Error('no DISCORD_BOT_TOKEN secret');
	const me = await discord('GET', '/users/@me');
	const e = JSON.parse(readFileSync(here('discord.json'), 'utf8'));
	const embed = { title: e.title, url: e.url, color: e.color, description: e.description.join('\n'), footer: e.footer };
	if (!embed.title.includes(`Morphy ${VERSION} is out`)) throw new Error('the post\'s title doesn\'t say the version');
	if (/—/.test(embed.title + embed.description)) throw new Error('the post holds an em dash');
	if (embed.description.length > 4000) throw new Error(`the post is ${embed.description.length} characters (an embed allows 4096)`);
	const recent = await discord('GET', `/channels/${RELEASES_CHANNEL}/messages?limit=50`);
	const said = (m) => [m.content || '', ...(m.embeds || []).flatMap((x) => [x.title || '', x.description || '']), JSON.stringify(m.components || [])].join('\n');
	const there = recent.find((m) => m.author?.id === me.id && said(m).includes(`Morphy ${VERSION} is out`));
	if (there && wasDone && !DRY) { say(`all done by an earlier run (no yml staged, the post ${there.id}): nothing to do, no DM`); process.exit(0); }
	if (there) { say(`the post is there already (${there.id})`); result.discord = 'Discord post was there already'; }
	else if (DRY) {
		say(`dry: the bot (${me.username}) reads #releases; on the day posted ${DOCS_WAIT_MIN} minutes after the staging comes out; would post ${embed.description.length} characters:\n${embed.title}\n${embed.description}\n[footer] ${embed.footer.text}`);
		result.discord = 'dry: would post in #releases';
	} else {
		// This repo's token can't read morphy-site (a private repo): a fixed wait, the time the docs workflow, or the PC's backup
		// when that is late or out of minutes, takes to put the docs live (the backup's 12 minutes, then Vercel's ~2).
		const wait = wasDone ? 0 : DOCS_WAIT_MIN * 60000;
		say(wait ? `posting in ${DOCS_WAIT_MIN} minutes, when the docs are live` : 'the staging was out before this run: posting now');
		await sleep(wait);
		const again = (await discord('GET', `/channels/${RELEASES_CHANNEL}/messages?limit=50`)).find((m) => m.author?.id === me.id && said(m).includes(`Morphy ${VERSION} is out`));
		if (again) { say(`the post is there already (${again.id})`); result.discord = 'Discord post was there already'; }
		else {
			const posted = await discord('POST', `/channels/${RELEASES_CHANNEL}/messages`, { embeds: [embed], allowed_mentions: { parse: [] } });
			const back = await discord('GET', `/channels/${RELEASES_CHANNEL}/messages/${posted.id}`);
			const same = back.embeds?.[0]?.title === embed.title && back.embeds?.[0]?.description === embed.description;
			say(`posted ${posted.id}; read back: the same text ${same}`);
			if (!same) throw new Error(`posted (${posted.id}) but it doesn't read back as sent`);
			result.discord = `posted in #releases${wait ? `, ${DOCS_WAIT_MIN} minutes after the staging came out (the docs' time)` : ''}`;
		}
	}
} catch (x) {
	failed = true;
	result.discord = `Discord post FAILED: ${x.message}`;
}
await finish();
