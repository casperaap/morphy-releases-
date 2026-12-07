// Morphy 0.2.4 to everyone, Tuesday 8 Dec 2026 at 15:00 Brussels (14:00 UTC), with the computer that built it switched off.
// Run by .github/workflows/morphy-0.2.4-everyone.yml (every 10 minutes that day until one run finishes; then it switches itself
// off). From 0.2.3's everyone.mjs, with the Discord post made here (the PC may be off), as the bot's embed 0.2.3's post was:
//   A  checks: v0.2.4 is the early list's (a pre-release, not a draft), its files are the ones checked the night before
//      (assets.json: every file's size and GitHub digest), the three latest*.yml say 0.2.4 with no stagingPercentage,
//      latest-mac.yml keeps minimumSystemVersion 22.0.0 (macOS 13), SHA256SUMS.txt is every installer's GitHub digest, and
//      Latest is still v0.2.3. Then v0.2.4 made Latest (as scripts/release.mjs go does), and GitHub's word read back:
//      /releases/latest is v0.2.4 and its public latest.yml says 0.2.4.
//   C  only when A holds: the release post in Discord's #releases (discord.json, the bot's embed), after the 0.2.4 docs are
//      live (morphy-site main past SITE_ARMED, Vercel's success on GitHub; 25 minutes at most, then posted anyway: /releases
//      lists v0.2.4 since the early list). This repo's token can't read morphy-site (private): then the post waits a fixed
//      DOCS_WAIT_MIN after v0.2.4 is made Latest, the docs' time. Posts once: a bot post in the channel's newest 50 that says
//      "Morphy 0.2.4 is out" is taken as done. Read back.
//   Then one line to Casper (a DM from the bot), and the workflow switched off.
// A failed run DMs Casper only if no earlier run of this workflow failed (the next runs try again every 10 minutes, quietly).
// DRY=true: every check and read, nothing changed, nothing posted, no DM (the bot's sign-in and both channels are checked).
// Never prints a token. Each part is safe to run again: done parts are seen and skipped.
import { readFileSync } from 'node:fs';

const REPO = 'casperaap/morphy-releases-', SITE = 'casperaap/morphy-site';
const VERSION = '0.2.4', TAG = `v${VERSION}`, BEFORE = 'v0.2.3', MAC_FLOOR = '22.0.0';
const DAY = '2026-12-08', FROM_HOUR = 14; // UTC
const SITE_ARMED = '2746e4b3d6d7352ba33ee25362b688269dfc4e1a'; // the docs workflow's own commit on morphy-site main (set when armed)
const DOCS_WAIT_MIN = 16; // when morphy-site can't be read from here (it can't: a private repo): the post waits this long after Latest
const RELEASES_CHANNEL = '1556022919421886565';
const DRY = process.env.DRY === 'true';
const SCHEDULED = process.env.EVENT === 'schedule';
const GH = { authorization: `Bearer ${process.env.GH_TOKEN}`, accept: 'application/vnd.github+json', 'x-github-api-version': '2022-11-28' };
const BOT = { authorization: `Bot ${process.env.DISCORD_BOT_TOKEN || ''}` };
const here = (name) => new URL(`./${name}`, import.meta.url);
const say = (s) => console.log(`[${new Date().toISOString()}] ${s}`);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const result = { go: '', discord: '' };
let failed = false, wasLatest = false;

async function call(base, headers, method, url, body) {
	for (let i = 0; ; i++) {
		const r = await fetch(url.startsWith('https:') ? url : `${base}${url}`, { method, headers: { ...headers, ...(body ? { 'content-type': 'application/json' } : {}) }, body: body ? JSON.stringify(body) : undefined });
		if ((r.status >= 500 || r.status === 429) && i < 4) { await sleep(r.status === 429 ? 8000 : 5000); continue; }
		const text = await r.text();
		if (!r.ok) throw new Error(`${method} ${url.split('?')[0].replace(/\/\d{6,}/g, '/…')} -> ${r.status} ${text.slice(0, 160)}`);
		return text ? JSON.parse(text) : null;
	}
}
const gh = (method, url, body) => call('https://api.github.com', GH, method, url, body);
const discord = (method, url, body) => call('https://discord.com/api/v10', BOT, method, url, body);
const assetText = async (a) => { const r = await fetch(a.url, { headers: { ...GH, accept: 'application/octet-stream' } }); if (!r.ok) throw new Error(`${a.name} -> ${r.status}`); return r.text(); };
const stagingOf = (yml) => { const m = /^stagingPercentage:\s*(\d+)\s*$/m.exec(String(yml)); return m ? Number(m[1]) : null; };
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

// ---- A: everyone
try {
	const all = (await gh('GET', `/repos/${REPO}/releases?per_page=30`)).filter((r) => r.tag_name === TAG);
	if (all.length !== 1) throw new Error(`${all.length} releases tagged ${TAG}`);
	const rel = all[0];
	const latest = await gh('GET', `/repos/${REPO}/releases/latest`);
	say(`${TAG}: ${rel.draft ? 'draft' : rel.prerelease ? 'pre-release' : 'published'}, ${rel.assets.length} files; Latest ${latest.tag_name}`);
	const isLatest = latest.tag_name === TAG;
	wasLatest = isLatest;
	if (!isLatest) {
		if (rel.draft) throw new Error(`${TAG} is still a draft: the early release didn't happen. Not sent to everyone`);
		if (!rel.prerelease) throw new Error(`${TAG} is published but not a pre-release and not Latest: look first`);
		if (latest.tag_name !== BEFORE) throw new Error(`Latest is ${latest.tag_name}, not ${BEFORE}: look first`);
	}
	// The files as checked the night before (assets.json beside this script).
	const want = JSON.parse(readFileSync(here('assets.json'), 'utf8')).assets;
	const have = Object.fromEntries(rel.assets.map((a) => [a.name, { size: a.size, digest: a.digest }]));
	const changed = [];
	for (const [n, w] of Object.entries(want)) if (!have[n]) changed.push(`${n} is gone`); else if (have[n].size !== w.size || have[n].digest !== w.digest) changed.push(`${n} changed`);
	for (const n of Object.keys(have)) if (!want[n]) changed.push(`${n} is new`);
	if (changed.length) throw new Error(`the release's files aren't the ones checked: ${changed.join(', ')}`);
	for (const name of ['latest.yml', 'latest-mac.yml', 'latest-linux.yml']) {
		const text = await assetText(rel.assets.find((x) => x.name === name));
		if (!new RegExp(`^version: ${VERSION.replace(/\./g, '\\.')}\\s*$`, 'm').test(text)) throw new Error(`${name} doesn't say ${VERSION}`);
		if (stagingOf(text) !== null) throw new Error(`${name} has a stagingPercentage`);
		if (name === 'latest-mac.yml' && !new RegExp(`^minimumSystemVersion: ['"]?${MAC_FLOOR.replace(/\./g, '\\.')}['"]?\\s*$`, 'm').test(text)) throw new Error(`latest-mac.yml lost minimumSystemVersion ${MAC_FLOOR}`);
	}
	const installers = rel.assets.filter((a) => /\.(exe|dmg|zip|AppImage|deb)$/.test(a.name));
	const sums = Object.fromEntries([...(await assetText(rel.assets.find((x) => x.name === 'SHA256SUMS.txt'))).matchAll(/^([0-9a-f]{64})\s+\*?(\S+)\s*$/gm)].map((m) => [m[2], m[1]]));
	for (const a of installers) if (`sha256:${sums[a.name]}` !== a.digest) throw new Error(`SHA256SUMS.txt doesn't say ${a.name}'s GitHub digest`);
	if (Object.keys(sums).length !== installers.length) throw new Error('SHA256SUMS.txt names other files than the installers');
	say(`checks fine: ${rel.assets.length} files as checked, three yml files ${VERSION} with no stagingPercentage, macOS 13 floor kept, SHA256SUMS matches ${installers.length} installers`);
	if (isLatest) say(`${TAG} is Latest already: not made Latest again`);
	else if (DRY) say(`dry: would make ${TAG} Latest (PATCH draft false, prerelease false, make_latest true)`);
	else {
		await gh('PATCH', `/repos/${REPO}/releases/${rel.id}`, { tag_name: TAG, draft: false, prerelease: false, make_latest: 'true' });
		say(`${TAG} made Latest`);
	}
	if (!DRY) {
		const after = await gh('GET', `/repos/${REPO}/releases/latest`);
		if (after.tag_name !== TAG) throw new Error(`/releases/latest is ${after.tag_name}, not ${TAG}`);
		let seen = '';
		for (let i = 0; i < 12; i++) {
			const r = await fetch(`https://github.com/${REPO}/releases/latest/download/latest.yml`, { cache: 'no-store' });
			seen = r.ok ? await r.text() : `(${r.status})`;
			if (seen.includes(`version: ${VERSION}`) && stagingOf(seen) === null) break;
			await sleep(10000);
		}
		if (!seen.includes(`version: ${VERSION}`) || stagingOf(seen) !== null) throw new Error(`the public latest.yml isn't ${VERSION} without stagingPercentage: ${seen.slice(0, 60)}`);
		result.go = `${TAG} is Latest for everyone (GitHub confirms: /releases/latest is ${TAG}, its latest.yml says ${VERSION}, no staging)`;
	} else result.go = `dry: checks fine, would make ${TAG} Latest`;
} catch (e) {
	failed = true;
	result.go = `go FAILED: ${e.message}. Not posted in Discord. Look: github.com/${REPO}/actions`;
	if (!DRY) await finish(); // (a dry run goes on to read the Discord part too)
}

// ---- C: Discord #releases, once the docs are live
/** The 0.2.4 docs live: morphy-site main ahead of the docs workflow's own commit, with Vercel's success on it. */
async function siteDocs() {
	const head = await gh('GET', `/repos/${SITE}/commits/main`);
	let moved = false;
	try { moved = (await gh('GET', `/repos/${SITE}/compare/${SITE_ARMED}...${head.sha}`)).status === 'ahead'; } catch {}
	const st = (await gh('GET', `/repos/${SITE}/commits/${head.sha}/statuses?per_page=50`)).filter((s) => /vercel/i.test(s.context));
	const vercel = st[0]?.state || 'none';
	return { sha: head.sha.slice(0, 8), moved, vercel, live: moved && vercel === 'success' };
}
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
	if (there && wasLatest && !DRY) { say(`all done by an earlier run (${TAG} Latest, the post ${there.id}): nothing to do, no DM`); process.exit(0); }
	if (there) { say(`the post is there already (${there.id})`); result.discord = 'Discord post was there already'; }
	else if (DRY) {
		let docs = null;
		try { docs = /^[0-9a-f]{40}$/.test(SITE_ARMED) ? await siteDocs() : null; } catch (x) { docs = { error: x.message }; }
		say(`dry: the bot (${me.username}) reads #releases; the docs now: ${JSON.stringify(docs)}${docs?.error ? ` (on the day: posted ${DOCS_WAIT_MIN} minutes after v0.2.4 is made Latest)` : ''}; would post ${embed.description.length} characters:\n${embed.title}\n${embed.description}\n[footer] ${embed.footer.text}`);
		result.discord = 'dry: would post in #releases';
	} else {
		let docs;
		try { docs = await siteDocs(); } catch (x) { docs = { error: x.message }; }
		if (docs.error) {
			// This repo's token can't read morphy-site (a private repo: 404, seen in the dry run of 7 Dec): a fixed wait instead, the
			// time the docs workflow, or the PC's backup when that is late or out of minutes, takes to put the docs live (the
			// backup's 12 minutes after v0.2.4 is Latest, then Vercel's ~2). A run that finds v0.2.4 Latest already posts now.
			const wait = wasLatest ? 0 : DOCS_WAIT_MIN * 60000;
			say(`the site can't be read from here (${String(docs.error).slice(0, 60)}): ${wait ? `posting in ${DOCS_WAIT_MIN} minutes, when the docs are live` : `${TAG} was Latest before this run: posting now`}`);
			await sleep(wait);
			docs = { live: false, waited: true };
		} else {
			for (let i = 0; !docs.live && i < 50; i++) { if (i % 4 === 0) say(`waiting for the docs: ${JSON.stringify(docs)}`); await sleep(30000); try { docs = await siteDocs(); } catch {} }
			say(docs.live ? `the docs are live (${docs.sha})` : `the docs aren't live after 25 minutes (${JSON.stringify(docs)}): posting anyway (/releases lists ${TAG})`);
		}
		const again = (await discord('GET', `/channels/${RELEASES_CHANNEL}/messages?limit=50`)).find((m) => m.author?.id === me.id && said(m).includes(`Morphy ${VERSION} is out`));
		if (again) { say(`the post is there already (${again.id})`); result.discord = 'Discord post was there already'; }
		else {
			const posted = await discord('POST', `/channels/${RELEASES_CHANNEL}/messages`, { embeds: [embed], allowed_mentions: { parse: [] } });
			const back = await discord('GET', `/channels/${RELEASES_CHANNEL}/messages/${posted.id}`);
			const same = back.embeds?.[0]?.title === embed.title && back.embeds?.[0]?.description === embed.description;
			say(`posted ${posted.id}; read back: the same text ${same}`);
			if (!same) throw new Error(`posted (${posted.id}) but it doesn't read back as sent`);
			result.discord = `posted in #releases${docs.live ? ', after the docs went live' : docs.waited ? `, ${DOCS_WAIT_MIN} minutes after v0.2.4 was made Latest (the docs' time)` : ' (the docs not live yet)'}`;
		}
	}
} catch (x) {
	failed = true;
	result.discord = `Discord post FAILED: ${x.message}`;
}
await finish();
