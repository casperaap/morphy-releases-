// Morphy 0.2.3 to everyone, Friday 4 Dec 2026 at 17:00 Brussels (16:00 UTC), with the computer that built it switched off.
// Run by .github/workflows/morphy-0.2.3-everyone.yml (one time; it switches itself off once done). What the release chat's
// scheduled step did for 0.2.2 (step-1800.mjs), on GitHub:
//   A  checks: v0.2.3 is the early list's (a pre-release, not a draft), its files are the ones checked the night before
//      (assets.json: every file's size and GitHub digest), the three latest*.yml say 0.2.3 with no stagingPercentage,
//      latest-mac.yml keeps minimumSystemVersion 22.0.0 (macOS 13), SHA256SUMS.txt is every installer's GitHub digest, and
//      Latest is still v0.2.2. Then v0.2.3 made Latest (as scripts/release.mjs go does), and GitHub's word read back:
//      /releases/latest is v0.2.3 and its public latest.yml says 0.2.3.
//   C  only when A holds: the release post in Discord's #releases (posts once: a post of the bot's that says "Morphy 0.2.3 is
//      out" in the channel's newest 50 is taken as done), read back.
//   Then one line to Casper (a DM from the bot), and the workflow switched off.
// DRY=true: every check and read, nothing changed, nothing posted, no DM (the bot's sign-in and both channels are checked).
// Never prints a token. Each part is safe to run again: done parts are seen and skipped.
import { readFileSync } from 'node:fs';

const REPO = 'casperaap/morphy-releases-';
const VERSION = '0.2.3', TAG = `v${VERSION}`, BEFORE = 'v0.2.2', MAC_FLOOR = '22.0.0';
const RELEASES_CHANNEL = '1556022919421886565';
const DRY = process.env.DRY === 'true';
const SCHEDULED = process.env.EVENT === 'schedule';
const GH = { authorization: `Bearer ${process.env.GH_TOKEN}`, accept: 'application/vnd.github+json', 'x-github-api-version': '2022-11-28' };
const BOT = { authorization: `Bot ${process.env.DISCORD_BOT_TOKEN || ''}` };
const here = (name) => new URL(`./${name}`, import.meta.url);
const say = (s) => console.log(`[${new Date().toISOString()}] ${s}`);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const result = { go: '', discord: '' };
let failed = false;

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
async function finish() {
	const line = `Morphy 0.2.3 at 17:00 (GitHub): ${[result.go, result.discord].filter(Boolean).join('; ')}`;
	say(line);
	try { await dm(`${failed ? '⚠️ ' : '✅ '}${line}`); } catch (e) { say(`the DM failed: ${e.message}`); }
	if (!failed && !DRY && process.env.WORKFLOW) {
		try { await gh('PUT', `/repos/${REPO}/actions/workflows/${process.env.WORKFLOW}/disable`); say('the workflow is switched off (nothing more to do)'); } catch (e) { say(`could not switch the workflow off (${e.message}): its date guard keeps it harmless`); }
	}
	process.exit(failed ? 1 : 0);
}

// The date guard: a scheduled run acts only on 4 Dec 2026 from 16:00 UTC (a run by hand, workflow_dispatch, any time).
const now = new Date();
if (SCHEDULED && !(now.toISOString().slice(0, 10) === '2026-12-04' && now.getUTCHours() >= 16)) { say(`scheduled run on ${now.toISOString()}: not 4 Dec 2026 from 16:00 UTC, nothing to do`); process.exit(0); }
say(`Morphy ${VERSION} to everyone: ${DRY ? 'DRY run' : 'GO'} (${process.env.EVENT || 'by hand'})`);

// ---- A: everyone
try {
	const all = (await gh('GET', `/repos/${REPO}/releases?per_page=30`)).filter((r) => r.tag_name === TAG);
	if (all.length !== 1) throw new Error(`${all.length} releases tagged ${TAG}`);
	const rel = all[0];
	const latest = await gh('GET', `/repos/${REPO}/releases/latest`);
	say(`${TAG}: ${rel.draft ? 'draft' : rel.prerelease ? 'pre-release' : 'published'}, ${rel.assets.length} files; Latest ${latest.tag_name}`);
	const isLatest = latest.tag_name === TAG;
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

// ---- C: Discord #releases
// The post goes from Casper's PC instead (Casper's yes via Jarvis, 4 Dec 2026 ~03:40 Brussels): the Windows task "Morphy 0.2.3
// Discord post" runs the assistant's scratch/discord-release-0.2.3.mjs at 17:10 Brussels, after the docs, as the bot's embed.
// So this part posts only with the repository variable MORPHY_023_DISCORD set to yes (`gh variable set MORPHY_023_DISCORD --body
// yes -R casperaap/morphy-releases-`: only if the PC's post is called off; both look for a bot post already there, so they
// never post twice). Without it, a run says where the post comes from and is not failed (and switches the workflow off as done).
const POST_OK = process.env.DISCORD_POST === 'yes';
try {
	if (!process.env.DISCORD_BOT_TOKEN) throw new Error('no DISCORD_BOT_TOKEN secret');
	if (!POST_OK && !DRY) { say('the Discord post is not this workflow\'s (MORPHY_023_DISCORD is not yes): it goes from the PC at 17:10'); result.discord = 'the Discord post goes from the PC at 17:10 Brussels (task "Morphy 0.2.3 Discord post", only while v0.2.3 is Latest, 17:10 to 20:00)'; await finish(); }
	const me = await discord('GET', '/users/@me');
	const text = readFileSync(here('discord.md'), 'utf8').replace(/\r\n?/g, '\n').trim();
	if (text.includes('—')) throw new Error('the post holds an em dash');
	if (text.length > 3900) throw new Error(`the post is ${text.length} characters (Components V2 allows 4000 in all)`);
	const recent = await discord('GET', `/channels/${RELEASES_CHANNEL}/messages?limit=50`);
	const said = (m) => [m.content || '', ...(m.embeds || []).flatMap((e) => [e.title || '', e.description || '']), ...(m.components || []).flatMap((c) => (c.components || []).map((x) => x.content || ''))].join('\n'); // (the PC's post is a classic embed)
	const there = recent.find((m) => m.author?.id === me.id && said(m).includes(`Morphy ${VERSION} is out`));
	if (there) { say(`the post is there already (${there.id})`); result.discord = 'Discord post was there already'; }
	else if (DRY) { say(`dry: the bot (${me.username}) reads #releases; would post ${text.length} characters:\n${text}`); result.discord = 'dry: would post in #releases'; }
	else {
		const payload = { flags: 1 << 15, allowed_mentions: { parse: [] }, components: [{ type: 17, accent_color: 0x3446f0, components: [{ type: 10, content: text }] }] };
		const posted = await discord('POST', `/channels/${RELEASES_CHANNEL}/messages`, payload);
		const back = await discord('GET', `/channels/${RELEASES_CHANNEL}/messages/${posted.id}`);
		const same = back.components?.[0]?.components?.[0]?.content === text;
		say(`posted ${posted.id}; read back: the same text ${same}`);
		if (!same) throw new Error(`posted (${posted.id}) but it doesn't read back as sent`);
		result.discord = 'posted in #releases';
	}
} catch (e) {
	failed = true;
	result.discord = `Discord post FAILED: ${e.message}`;
}
await finish();
