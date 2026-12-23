// The craft page as a user goes about it.
import { click, type ViewNode } from "./view-nodes";

const nameOf = (method: ViewNode) => method.all("span", "text")[0]!.children[0]!.text.trim();

export class CraftPage {
  constructor(readonly root: ViewNode) {}
  get side() { return this.root.all("div", "side")[0]!; }
  get stage() { return this.root.all("div", "stage")[0]; }
  /** What gives a result in the step being prepared. */
  get results() { return ["apply", "tier", "choice"].flatMap((kind) => this.stage?.all("button", kind) ?? []); }
  get marks() { return this.side.all("button", "mod-pick"); }
  get marked() { return this.marks.filter(({ props }) => props["aria-pressed"] === true); }
  get steps() { return this.side.all("ol", "steps").flatMap((list) => list.all("li")); }
  get changes() { return this.side.all("span", "change").map(({ text }) => text); }

  /** The list again, with all its families open. */
  async list() {
    await this.press("all");
    for (const family of this.root.all("button", "family")) if (!family.props["aria-expanded"]) await click(family);
    return this.root.all("button", "method");
  }
  async names(which: (method: ViewNode) => boolean = () => true) { return (await this.list()).filter(which).map(nameOf); }
  async choose(name: string) {
    const method = (await this.list()).find((one) => nameOf(one) === name);
    if (!method) throw new Error(`There is no ${name}`);
    await click(method);
  }
  async mark(place: number) { await click(this.marks[place]!); }
  async take(place = 0) { await click(this.results[place]!); }
  /** Nothing where there is no such button. */
  async press(kind: string) {
    const button = this.root.all("button", kind)[0];
    if (button) await click(button);
  }
}
