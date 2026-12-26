import type { Entry } from "@/modules/journal/service";
import { moods } from "@/validations/journal";

export function Editor({
  entry,
  today,
  busy,
  onSave,
}: {
  entry?: Entry;
  today: string;
  busy: boolean;
  onSave: (body: object) => void;
}) {
  return (
    <form
      className="journal-editor"
      onSubmit={(event) => {
        event.preventDefault();
        const fields = new FormData(event.currentTarget);
        onSave({
          title: fields.get("title"),
          content: fields.get("content"),
          entryDate: fields.get("entryDate"),
          mood: fields.get("mood"),
          tags: String(fields.get("tags"))
            .split(",")
            .map((tag) => tag.trim())
            .filter(Boolean),
        });
      }}
    >
      <h2>{entry ? "Edit entry" : "New entry"}</h2>
      <label>
        Title
        <input
          name="title"
          required
          maxLength={150}
          defaultValue={entry?.title}
          className="field"
        />
      </label>
      <label>
        Entry date
        <input
          name="entryDate"
          type="date"
          required
          defaultValue={entry?.entryDate ?? today}
          className="field"
        />
      </label>
      <fieldset>
        <legend>How are you feeling?</legend>
        <div className="mood-options">
          {moods.map((mood) => (
            <label key={mood}>
              <input
                name="mood"
                type="radio"
                value={mood}
                defaultChecked={mood === (entry?.mood ?? "Neutral")}
              />
              {mood}
            </label>
          ))}
        </div>
      </fieldset>
      <label>
        Your reflection
        <textarea
          rows={9}
          name="content"
          required
          maxLength={20000}
          defaultValue={entry?.content}
          className="field"
        />
      </label>
      <label>
        Tags
        <input
          name="tags"
          placeholder="Separate tags with commas"
          defaultValue={entry?.tags.map((tag) => tag.name).join(", ")}
          className="field"
        />
      </label>
      <button className="action" disabled={busy}>
        Save entry
      </button>
    </form>
  );
}
