// The notes as the settings have them. Each change is made on what was last saved, one after the
// other: two quick ones both stay, and so does what was done meanwhile to a note on the screen.

import { ref, watch, type Ref } from "vue";
import { saveSettings, type Settings } from "../options/settings";
import { noteFrom, type Note } from "./note";

type Saved = Pick<Settings, "notepad" | "noteDetails">;
const read = ({ notepad, noteDetails }: Saved) => notepad.map((text, place) => noteFrom(text, noteDetails?.[place]));

/** A change is of what it finds; false: it could not be saved. */
export function useNotes(settings: () => Saved, saved: (settings: Settings) => void) {
  const notes = ref(read(settings())) as Ref<Note[]>;
  watch(settings, (now) => { notes.value = read(now); });

  let last: Promise<unknown> = Promise.resolve();
  function change(make: (notes: Note[]) => Note[]): Promise<boolean> {
    const done = last.then(async () => {
      const all = make(notes.value);
      try {
        const now = await saveSettings({ notepad: all.map(({ text }) => text), noteDetails: all.map(({ text: _text, ...details }) => details) });
        notes.value = read(now);
        saved(now);
        return true;
      } catch {
        return false;
      }
    });
    last = done;
    return done;
  }
  return {
    notes,
    add: (note: Note) => change((all) => [...all, note]),
    remove: (place: number) => change((all) => all.filter((_, its) => its !== place)),
    edit: (place: number, make: (note: Note) => Note) => change((all) => all.map((note, its) => (its === place ? make(note) : note))),
  };
}
