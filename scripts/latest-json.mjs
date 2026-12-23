// Writes latest.json, what installed copies read to know about a new version (src/shell/updates.ts).
// First checks the installer's signature against the public key those copies hold (tauri.conf.json):
// signed with another key, the update would be refused by every one of them.
// node scripts/latest-json.mjs <folder of the installer> <repository, "owner/name">
import { createHash, createPublicKey, verify } from "node:crypto";
import { readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const [dir, repository] = process.argv.slice(2);
if (!dir || !/^[\w.-]+\/[\w.-]+$/.test(repository ?? "")) throw new Error("usage: latest-json.mjs <folder> <owner/name>");
const conf = JSON.parse(readFileSync(new URL("../src-tauri/tauri.conf.json", import.meta.url), "utf8"));
const { version } = conf;
const setup = readdirSync(dir).find((f) => f.endsWith(`_${version}_x64-setup.exe`));
if (!setup) throw new Error(`no installer of ${version} in ${dir}`);

/** The line of a minisign file (itself in base64) after its comment. */
const minisign = (text, line = 1) => Buffer.from(Buffer.from(text.trim(), "base64").toString().split("\n")[line], "base64");
const signature = readFileSync(join(dir, `${setup}.sig`), "utf8").trim();
const key = minisign(conf.plugins.updater.pubkey); // "Ed", key id (8), key (32)
const sig = minisign(signature); // "ED" (hashed first), key id (8), signature (64)
if (!key.subarray(2, 10).equals(sig.subarray(2, 10))) throw new Error("the installer is signed with another key than the one in tauri.conf.json");
const spki = Buffer.concat([Buffer.from("302a300506032b6570032100", "hex"), key.subarray(10)]);
const digest = createHash("blake2b512").update(readFileSync(join(dir, setup))).digest();
if (!verify(null, digest, createPublicKey({ key: spki, format: "der", type: "spki" }), sig.subarray(10))) throw new Error("the installer's signature is wrong");

const latest = {
  version,
  notes: readFileSync(new URL("../RELEASE-NOTES.md", import.meta.url), "utf8").trim(),
  pub_date: new Date().toISOString(),
  platforms: { "windows-x86_64": { signature, url: `https://github.com/${repository}/releases/download/v${version}/${encodeURIComponent(setup)}` } },
};
writeFileSync(join(dir, "latest.json"), `${JSON.stringify(latest, null, 2)}\n`);
console.log(`${setup}: signature checked, latest.json written`);
