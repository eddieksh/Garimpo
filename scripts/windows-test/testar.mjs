// Uses Garimpo as a player would, on a Windows of its own (.github/workflows/testar.yml): installs the published version,
// updates it, looks at each page with the league's real prices, then presses the shortcuts over a stand-in for the game.
// It changes the machine it runs on: only for a test machine.
// node scripts/windows-test/testar.mjs <published installer> <new installer, or "app" to update from inside> <folder for the pictures>
import { execFileSync, spawn } from "node:child_process";
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";

const [published, next, pictures] = process.argv.slice(2);
const { version } = JSON.parse(readFileSync("package.json", "utf8"));
const { APPDATA, LOCALAPPDATA, SystemRoot } = process.env;
const DATA = join(APPDATA, "io.github.eddieksh.garimpo"), APP = join(LOCALAPPDATA, "Garimpo", "garimpo.exe"), PORT = 9222;
mkdirSync(pictures, { recursive: true });

const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const failed = [];
function check(what, ok, more = "") {
  console.log(`${ok ? "ok     " : "FALHOU "}${what}${more ? ` — ${more}` : ""}`);
  if (!ok) failed.push(what);
}
const note = (what) => console.log(`       ${what}`);
/** Its answer once it is one, or the last. */
async function until(ask, seconds = 20) {
  let answer;
  for (const end = Date.now() + seconds * 1000; Date.now() < end; await wait(300)) if ((answer = await Promise.resolve().then(ask).catch(() => undefined))) break;
  return answer;
}
const powershell = (script) => execFileSync("powershell", ["-NoProfile", "-Command", script], { encoding: "utf8" }).trim();
const installed = () => powershell(`(Get-ItemProperty HKCU:\\Software\\Microsoft\\Windows\\CurrentVersion\\Uninstall\\* | Where-Object DisplayName -eq Garimpo).DisplayVersion -join ','`);
const isRunning = () => execFileSync("tasklist", ["/FI", "IMAGENAME eq garimpo.exe"], { encoding: "utf8" }).includes("garimpo.exe");
async function close() {
  try { execFileSync("taskkill", ["/F", "/T", "/IM", "garimpo.exe"], { stdio: "ignore" }); } catch { /* It wasn't open. */ }
  await wait(1500);
}
// Microsoft's own way to add to a WebView2 from outside: the variable, or the policy where the program gives its own.
const open = `--remote-debugging-port=${PORT} --remote-allow-origins=*`;
const env = { ...process.env, WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS: open };
powershell(`foreach ($k in 'HKCU:','HKLM:') { $p="$k\\Software\\Policies\\Microsoft\\Edge\\WebView2\\AdditionalBrowserArguments"; New-Item $p -Force | Out-Null; Set-ItemProperty $p garimpo.exe '${open}' }`);
/** Why the windows can't be reached. */
async function explain() {
  note(`porta: ${await fetch(`http://127.0.0.1:${PORT}/json`).then((r) => r.text(), (error) => `${error} ${error.cause ?? ""}`)}`.slice(0, 1500));
  note(powershell(`Get-CimInstance Win32_Process -Filter "Name='msedgewebview2.exe'" | Where-Object CommandLine -notmatch '--type=' | ForEach-Object CommandLine`));
}
const start = () => spawn(APP, [], { detached: true, stdio: "ignore", env }).unref();

// ---- Garimpo's windows, through the browser they are made with

class Page {
  waiting = new Map(); next = 0; errors = [];
  static async all() {
    const targets = (await (await fetch(`http://127.0.0.1:${PORT}/json`)).json()).filter(({ type }) => type === "page");
    const pages = {};
    for (const { webSocketDebuggerUrl } of targets) {
      const page = new Page();
      page.socket = new WebSocket(webSocketDebuggerUrl);
      await new Promise((resolve, reject) => { page.socket.onopen = resolve; page.socket.onerror = reject; });
      page.socket.onmessage = ({ data }) => {
        const { id, result, method, params } = JSON.parse(data);
        if (id) page.waiting.get(id)?.(result);
        else if (method === "Runtime.exceptionThrown") page.errors.push(params.exceptionDetails.exception?.description ?? params.exceptionDetails.text);
      };
      await page.send("Runtime.enable");
      const label = await page.run("window.__TAURI_INTERNALS__?.metadata.currentWindow.label");
      if (label) pages[label] = page;
    }
    return pages;
  }
  send(method, params = {}) {
    const id = ++this.next;
    this.socket.send(JSON.stringify({ id, method, params }));
    return new Promise((resolve, reject) => { this.waiting.set(id, resolve); setTimeout(() => reject(new Error(`${method}: no answer`)), 25_000); });
  }
  async run(expression) {
    const { result, exceptionDetails } = await this.send("Runtime.evaluate", { expression, awaitPromise: true, returnByValue: true });
    if (exceptionDetails) throw new Error(exceptionDetails.exception?.description ?? JSON.stringify(exceptionDetails.exception?.value ?? exceptionDetails.text));
    return result.value;
  }
  /** A command of Garimpo's own, answered by the real program. */
  ask(command, about = {}) { return this.run(`window.__TAURI_INTERNALS__.invoke(${JSON.stringify(command)}, ${JSON.stringify(about)})`); }
  text(of = "body") { return this.run(`document.querySelector(${JSON.stringify(of)})?.innerText ?? ""`); }
}
function picture(name) {
  try {
    powershell(`Add-Type -AssemblyName System.Windows.Forms,System.Drawing; $b=[Windows.Forms.Screen]::PrimaryScreen.Bounds; $i=New-Object Drawing.Bitmap $b.Width,$b.Height; [Drawing.Graphics]::FromImage($i).CopyFromScreen(0,0,0,0,$i.Size); $i.Save('${join(pictures, `${name}.png`)}')`);
  } catch (error) { note(`sem imagem de ${name}: ${error.message.split("\n")[0]}`); }
}

// ---- The stand-in for the game

const compiler = join(SystemRoot, "Microsoft.NET", "Framework64", "v4.0.30319", "csc.exe"), here = "scripts\\windows-test";
const game = join(pictures, "PathOfExile.exe"), keyboard = join(pictures, "teclas.exe");
execFileSync(compiler, ["/nologo", "/target:winexe", `/out:${game}`, `${here}\\jogo.cs`]);
execFileSync(compiler, ["/nologo", `/out:${keyboard}`, `${here}\\teclas.cs`]);
execFileSync(compiler, ["/nologo", `/out:${join(pictures, "janelas.exe")}`, `${here}\\janelas.cs`]);
const windows = () => execFileSync(join(pictures, "janelas.exe"), { encoding: "utf8" }).split(/\r?\n/);
const DOCK = "Garimpo Dock", GAME = "Path of Exile 2", OVERLAY = "Garimpo Overlay", OFFER = "Garimpo Offer", LABELS = "Garimpo Labels";
const isShown = (title) => windows().some((one) => one.replace("*", "") === title);
const KEYS = { 0: 0x30, 1: 0x31, 2: 0x32, alt: 0xa4, escape: 0x1b, b: 0x42, f: 0x46, v: 0x56, f6: 0x75 };
const press = (names, held = 60) => execFileSync(keyboard, [held, ...names.map((name) => KEYS[name])].map(String));

try {
  console.log("== Instalar e atualizar");
  mkdirSync(DATA, { recursive: true });
  const mine = { language: "pt", hunter: { enabled: true, watches: [{ id: "hh", kind: "unique", name: "Headhunter", base: "Heavy Belt", enabled: true }] } };
  writeFileSync(join(DATA, "settings.json"), JSON.stringify(mine));
  execFileSync(published, ["/S"]);
  const before = installed();
  check("a versão publicada instala", !!before, before);
  start();
  let pages = await until(async () => { const all = await Page.all(); return all.main && all; }, 40);
  check("a versão publicada abre", !!pages?.main);
  if (!pages) await explain();
  if (next === "app") {
    note("atualizando pelo botão do próprio Garimpo");
    const button = `[...document.querySelectorAll('button')].find((b) => /Atualizar app/.test(b.innerText))?.click()`;
    await until(() => pages.main.text(".app").then((text) => /Atualizar app/.test(text)));
    await pages.main.run(button);
    const offered = await until(() => pages.main.text().then((text) => text.includes("Instalar e reiniciar") && text), 30);
    check("oferece a versão nova", !!offered?.includes(version));
    await pages.main.run(`[...document.querySelectorAll('button')].find((b) => /Instalar e reiniciar/.test(b.innerText))?.click()`);
    await until(() => installed() === version, 120);
    check("abre sozinho depois de atualizar", !!(await until(isRunning, 40)));
  } else {
    await close();
    execFileSync(next, ["/S"]);
  }
  check(`ficou só a ${version}`, installed() === version, installed());
  await close();

  console.log("== Telas, com os preços reais");
  start();
  pages = await until(async () => { const all = await Page.all(); return all.main && all.overlay && all.labels && all.offer && all.dock && all; }, 40);
  check("abre", !!pages);
  const { main, overlay } = pages;
  note(`janelas: ${Object.keys(pages).join(", ")}`);
  const home = await until(() => main.text("main").then((text) => /1 Divine =/.test(text) && text), 45);
  check("traz as opções de antes (português)", /Início/.test(await main.text("nav")));
  check("mostra o preço do Divine", !!home, home?.match(/1 Divine =\s*\S+/)?.[0].replace(/\s+/g, " "));
  picture("inicio");
  for (const [name, expected] of [["Caçador", /Headhunter/], ["Mercado", /[2-9]\d\d itens|\d{4} itens/], ["Lucro de craft", /→/], ["Procurados", /Acompanhar a procura/], ["Item", /./], ["Mapas", /Busca de waystones/], ["Riqueza", /Riqueza/], ["Bloco de notas", /Nova nota/], ["Ajuda", /Verificação de preço/], ["Opções", /Atalhos/]]) {
    await main.run(`[...document.querySelectorAll('nav button')].find((b) => b.innerText.trim() === ${JSON.stringify(name)})?.click()`);
    const text = await until(() => main.text("main").then((text) => expected.test(text) && text), 15);
    check(`tela ${name}`, !!text);
    if (name === "Procurados") {
      await main.run(`document.querySelector('.demand .track input').click()`);
      const count = () => main.text(".demand [role=status]").then((line) => Number(/(\d+) de 21/.exec(line)?.[1] ?? 0));
      check("o tracker escolhe anúncios no site de trocas", !!(await until(async () => (await count()) >= 1, 40)), `${await count()} de 21 tipos; ${await main.text(".demand .bad")}`);
      picture("procurados");
      await main.run(`document.querySelector('.demand .track input').click()`);
    }
    if (name === "Lucro de craft") note((text || "").split("\n").filter((line) => line.includes("→")).slice(0, 3).join(" | "));
    if (name !== "Lucro de craft") continue;
    // The recipe opened asks the trade site, now and again a minute later.
    await until(() => main.run(`(() => { const b = document.querySelector('.ideas button.check'); b?.click(); return !!b; })()`), 20);
    // Its sellers may all ask far from the real price.
    const ANSWER = /custa .*%|ninguém vende perto/;
    const live = () => main.text(".live");
    const first = await until(() => live().then((line) => ANSWER.test(line) && line), 20);
    picture("lucro-ao-vivo");
    check("Conferir traz o preço ao vivo do site de trocas", !!first, (first || (await live())).replace(/\s+/g, " "));
    note((await main.text(".seen")).replace(/\n/g, " | "));
    const margin = Number(/([+-][\d.,]+)%/.exec(first || "")?.[1].replace(".", "").replace(",", "."));
    if (/custa/.test(first || "")) check("a margem ao vivo é possível", Math.abs(margin) < 60, `${margin}%`);
    const time = first && /\d+:\d+/.exec(first)?.[0];
    const second = first && (await until(() => live().then((line) => !line.includes(time) && ANSWER.test(line) && line), 80));
    check("o preço ao vivo se renova sozinho", !!second, (second || (await live())).replace(/\s+/g, " "));
  }

  console.log("== Login");
  // No login can be made here; that the site answers, and what the user is told, can be seen.
  const refused = await main.run(`window.__TAURI_INTERNALS__.invoke("trade_login_set", { id: "0123456789abcdef".repeat(2) }).then(() => "aceitou", String)`);
  check("o site responde sobre um login, e um falso é recusado", /doesn't take this POESESSID/.test(refused), refused);
  await main.run(`[...document.querySelectorAll('nav button')].find((b) => b.innerText.trim() === 'Caçador')?.click()`);
  await until(() => main.run(`(() => { const b = [...document.querySelectorAll('main button')].find((b) => /Entrar com Path of Exile/.test(b.innerText)); b?.click(); return !!b; })()`), 8);
  const site = await until(() => windows().find((title) => /pathofexile2\.com$/.test(title)), 15);
  await wait(6000);
  picture("login");
  check("a janela do site oficial abre", !!site, site || windows().join(", "));
  powershell(`Add-Type -Name W -Namespace U -MemberDefinition '[DllImport("user32.dll", CharSet=CharSet.Unicode)] public static extern IntPtr FindWindow(IntPtr c, string t); [DllImport("user32.dll")] public static extern bool PostMessage(IntPtr h, uint m, IntPtr w, IntPtr l);'; [void][U.W]::PostMessage([U.W]::FindWindow([IntPtr]::Zero, 'pathofexile2.com'), 0x10, [IntPtr]::Zero, [IntPtr]::Zero)`);
  const told = await until(() => main.text("main").then((text) => /antes de o site confirmar o seu login/.exec(text)), 12);
  check("fechada sem login, diz que nada foi salvo", !!told);

  console.log("== Por cima do jogo");
  const copied = join(pictures, "item.txt");
  writeFileSync(copied, readFileSync("src/item/fixtures/rare-gloves.txt"));
  const playing = spawn(game, [copied, ...["exchange-buy", "exchange-sell"].map((name) => resolve(`src-tauri/fixtures/${name}.png`))], { stdio: "ignore" });
  const inFront = await until(() => windows().includes(`*${GAME}`), 15);
  check("o dublê do jogo está na frente", !!inFront, inFront ? "" : windows().join(", "));
  await wait(1500);

  press(["alt", "v"]);
  let text = await until(async () => isShown(OVERLAY) && /Vortex Grip/.test(await overlay.text()) && overlay.text(), 10);
  check("Alt + V mostra o item", /Prefixos/i.test(text || ""), (text || "nada").replace(/\s+/g, " ").slice(0, 120));
  picture("alt-v");
  press(["escape"]);
  check("Escape fecha", !!(await until(() => !isShown(OVERLAY), 5)));

  press(["alt", "f"]);
  text = await until(async () => isShown(OVERLAY) && /Item parecido/.test(await overlay.text()) && overlay.text(), 10);
  check("Alt + F mostra a verificação de preço", !!text);
  await wait(6000);
  text = await overlay.text();
  picture("alt-f");
  note(`resposta do site de trocas: ${text.split("\n").filter((line) => /encontrados|site|login|Preço típico|≈|erro|limite/i.test(line)).slice(0, 5).join(" | ") || "nenhuma"}`);
  press(["escape"]);
  check("Escape fecha de novo", !!(await until(() => !isShown(OVERLAY), 5)));

  // Alt alone is only for a real keyboard: Garimpo doesn't take it from a program. Alt + B reads the screen in the same way.
  await wait(700);
  const reading = spawn(keyboard, ["5000", String(KEYS.alt), String(KEYS.b)]);
  // An icon says which currency: Divine and Chaos in two each, and Simulacrum in Divine.
  text = await until(async () => isShown(LABELS) && /\d/.test(await pages.labels.text()) && pages.labels.text(), 6);
  const unidentified = await until(async () => /não identificado\s+(mín|sem preço|espere|a busca)/i.test(await pages.labels.text()) && pages.labels.text(), 6);
  picture("alt-chao");
  await new Promise((resolve) => (reading.exitCode === null ? reading.on("exit", resolve) : resolve()));
  check("Alt + B mostra o valor dos itens no chão", (text || "").match(/\d+(,\d+)?/g)?.length >= 5, (text || "").replace(/\s+/g, " ").slice(0, 160));
  check("um único não identificado não recebe o preço de um identificado", !!unidentified, (unidentified || "").replace(/\s+/g, " ").slice(-80));
  press(["escape"]);

  // The game's currency exchange, as a player pictured it: Liquid Envy at 1.73 for a chaos, Liquid Disgust for 1.60 chaos.
  for (const [key, what, expected] of [["1", "a compra", /Liquid Envy custa 0,58 chaos/], ["2", "a venda", /Liquid Disgust vende por 1,6 chaos/]]) {
    press([key]);
    await wait(900);
    press(["alt", "b"]);
    text = await until(async () => isShown(LABELS) && expected.test(await pages.labels.text()) && pages.labels.text(), 8);
    picture(`troca-${key}`);
    check(`Alt + B lê ${what} na troca de moedas`, !!text, (text || (await pages.labels.text())).replace(/\s+/g, " "));
    press(["escape"]);
    await wait(700);
  }
  // The live profit in the floating bar. The game's own Alt can't be tried here: Garimpo heeds no key a program makes.
  await main.run(`[...document.querySelectorAll('nav button')].find((b) => b.innerText.trim() === 'Lucro de craft')?.click()`);
  await until(() => main.run(`(() => { const b = document.querySelector('.ideas .over-game'); b?.click(); return !!b; })()`), 15);
  const live = await until(async () => { const read = await pages.dock.text(".live-craft"); return /Liquid Disgust/.test(read) && read; }, 15);
  check("o lucro ao vivo abre sobre o jogo", !!live && isShown(DOCK), (live || (await pages.dock.text())).replace(/\s+/g, " "));
  const readings = () => main.run(`JSON.parse(localStorage.getItem('garimpo.exchangeSeen')).items['Liquid Disgust']?.sell?.at ?? 0`);
  const earlier = await readings();
  press(["alt", "b"]);
  check("Alt + B lê a troca de novo", !!(await until(async () => (await readings()) > earlier, 8)));
  text = await until(async () => { const read = await pages.dock.text(".live-craft"); return /-7,7%/.test(read) && read; }, 8);
  picture("lucro-ao-vivo-no-jogo");
  check("o lucro ao vivo mostra o prejuízo lido no jogo", !!text, (text || (await pages.dock.text(".live-craft"))).replace(/\s+/g, " "));
  const after = await readings();
  await wait(4000);
  check("e não lê de novo sem apertar", (await readings()) === after);

  press(["0"]);
  await main.run(`[...document.querySelectorAll('nav button')].find((b) => b.innerText.trim() === 'Lucro de craft')?.click()`);
  await until(() => main.run(`(() => {
    const more = document.querySelector('.ideas button.more[aria-pressed=false]'); more?.click();
    const row = [...document.querySelectorAll('.ideas tbody')].find((b) => /Liquid Envy → Liquid Disgust/.test(b.innerText)); row?.querySelector('button.check').click(); return !!row;
  })()`), 15);
  text = await until(() => main.text(".ideas .game").then((read) => (read.match(/lido no jogo/g) || []).length === 2 && read), 8);
  const row = await main.run(`[...document.querySelectorAll('.ideas tbody')].find((b) => /Liquid Envy → Liquid Disgust/.test(b.innerText))?.innerText ?? ""`);
  check("o lucro usa os preços lidos no jogo", !!text && /Dá prejuízo.*-7,7%/s.test(row), row.replace(/\s+/g, " ").slice(0, 420));

  await main.run(`[...document.querySelectorAll('nav button')].find((b) => b.innerText.trim() === 'Caçador')?.click()`);
  const offer = async () => { return isShown(OFFER) && /Headhunter/.test(await pages.offer.text()) && pages.offer.text(); };
  for (const [key, what] of [["escape", "Escape dispensa a oferta"], ["f6", "F6 responde à oferta (de teste, sem viagem)"]]) {
    await until(() => main.run(`(() => { const b = [...document.querySelectorAll('main button')].find((b) => /Testar o alerta/.test(b.innerText)); if (!b || b.disabled) return false; b.click(); return true; })()`), 8);
    const shown = await until(offer, 12);
    check("o alerta de oferta aparece sobre o jogo", !!shown, (shown || "").replace(/\s+/g, " ").slice(0, 120));
    if (key === "f6") picture("oferta");
    if (!shown) continue;
    await wait(500);
    press([key]);
    // F6 leaves a line in its place, which says that a real one would travel.
    check(what, !!(await until(async () => (key === "f6" ? /viaj/i.test(await pages.offer.text()) : !isShown(OFFER)), 6)), (await pages.offer.text()).replace(/\s+/g, " ").slice(0, 120));
  }
  note(`caçador: ${(await main.text("main")).split("\n").filter((line) => /vigiando|Entre|login/i.test(line)).slice(0, 2).join(" | ")}`);

  // The recipes' alert: whether one is due depends on the market of the day.
  await main.run(`[...document.querySelectorAll('nav button')].find((b) => b.innerText.trim() === 'Lucro de craft')?.click()`);
  await until(() => main.run(`(() => { const box = document.querySelector('.ideas .alert-me input'); box?.click(); return !!box; })()`), 15);
  const due = /Confira no jogo/.test(await main.text(".ideas table"));
  const news = await until(async () => { const read = await pages.offer.text(); return isShown(OFFER) && /médias das/.test(read) && read; }, due ? 25 : 8);
  if (news) picture("aviso-de-receita");
  check(due ? "avisa sobre o jogo a receita que vale conferir" : "nenhuma receita vale conferir agora, e nada avisa", !!news === due, (news || "").replace(/\s+/g, " ").slice(0, 200));
  check("sabe que o jogo está aberto", await main.run(`window.__TAURI_INTERNALS__.invoke("game_open")`));

  playing.kill();
  await wait(2500);
  check("continua aberto depois do jogo fechar", isRunning());
  for (const [label, page] of Object.entries(pages)) check(`sem erros na janela ${label}`, !page.errors.length, page.errors.slice(0, 3).join(" | "));
} catch (error) {
  check("o teste chegou ao fim", false, error.stack);
} finally {
  await close();
  const logs = join(LOCALAPPDATA, "io.github.eddieksh.garimpo", "logs", "garimpo.log");
  const log = existsSync(logs) ? readFileSync(logs, "utf8") : "";
  console.log(`== garimpo.log\n${log.split("\n").slice(-45).join("\n")}`);
  check("sem falha no registro", !!log && !/panicked|crash/i.test(log));
  note(`imagens: ${readdirSync(pictures).filter((file) => file.endsWith(".png")).join(", ")}`);
}
if (failed.length) { console.log(`::error::Falhou: ${failed.join("; ")}`); process.exit(1); }
console.log("Tudo certo.");
process.exit(0);
