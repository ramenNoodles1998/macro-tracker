import { parseGrams, totalsFor, type Entry } from "./macros";
import { loadEntries, saveEntries } from "./storage";

const today = () => new Date().toLocaleDateString("en-CA");
let entries = loadEntries();

const form = document.querySelector<HTMLFormElement>("#add-form")!;
const list = document.querySelector<HTMLUListElement>("#entries")!;
const totalsEl = document.querySelector<HTMLElement>("#totals")!;
const errorEl = document.querySelector<HTMLElement>("#form-error")!;

function render(): void {
  const date = today();
  const t = totalsFor(entries, date);
  totalsEl.textContent = `${t.calories} kcal · P ${t.protein}g · C ${t.carbs}g · F ${t.fat}g`;
  list.replaceChildren(
    ...entries
      .filter((e) => e.date === date)
      .map((e) => {
        const li = document.createElement("li");
        li.textContent = `${e.name}: P ${e.protein}g · C ${e.carbs}g · F ${e.fat}g`;
        const del = document.createElement("button");
        del.type = "button";
        del.textContent = "Remove";
        del.setAttribute("aria-label", `Remove ${e.name}`);
        del.addEventListener("click", () => {
          entries = entries.filter((x) => x.id !== e.id);
          saveEntries(entries);
          render();
        });
        li.append(" ", del);
        return li;
      }),
  );
}

form.addEventListener("submit", (ev) => {
  ev.preventDefault();
  const data = new FormData(form);
  const name = String(data.get("name") ?? "").trim();
  const [protein, carbs, fat] = ["protein", "carbs", "fat"].map((k) => parseGrams(String(data.get(k) ?? "")));
  if (!name || protein == null || carbs == null || fat == null) {
    errorEl.textContent = "Enter a food name and grams of protein, carbs, and fat (0–2000).";
    return;
  }
  errorEl.textContent = "";
  const entry: Entry = { id: crypto.randomUUID(), name, protein, carbs, fat, date: today() };
  entries = [...entries, entry];
  saveEntries(entries);
  form.reset();
  render();
});

render();
