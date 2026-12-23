// Did src/data/mod-data.json change since the last commit, dates aside? For the workflow dados.yml.
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";

const FILE = "src/data/mod-data.json";
const withoutDates = (text) => JSON.stringify(JSON.parse(text), (key, value) => (key === "generatedAt" || key === "fetchedAt" ? undefined : value));
const now = readFileSync(FILE, "utf8");
const before = execFileSync("git", ["show", `HEAD:${FILE}`], { encoding: "utf8", maxBuffer: 1 << 28 });
console.log(`changed=${withoutDates(now) === withoutDates(before) ? "no" : "yes"}`);
console.log(`version=${JSON.parse(now).version}`);
