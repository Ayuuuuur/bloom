# Journal and mood tracking

Open Journal from Bloom’s sidebar after signing in. Create an entry with a title, reflection, date, and one mood. The editor defaults to the account’s local date. Separate tags with commas. Favorites, search, calendar dates, and mood history all use the same entry records.

## Data and privacy

The journal migration creates `JournalEntry`, `JournalTag`, and Prisma’s many-to-many join table. Tags are unique per account by normalized name. The same tag can belong to several entries. Deleting an entry removes its links while retaining reusable tags. Multiple entries can share a date.

The server resolves the owner from the Auth.js session. Journal queries scope reads and writes to that account. Requests for another owner’s entry return 404. Lists expose titles and metadata to the owner. Entry detail includes the reflection. Calendar and mood history contain date, mood, and count. Responses use private, no-store caching. Reflections render as plain text. The journal records self-reported moods and shows no diagnostic interpretation. Database administrators can read stored reflections.

## API

All routes require an authenticated session and follow Bloom’s data/error response conventions.

| Method | Path                  | Inputs or behavior                                                                                                           |
| ------ | --------------------- | ---------------------------------------------------------------------------------------------------------------------------- |
| GET    | /api/journal          | Optional q, from, to, favorite, and page. Pages contain up to 12 summaries. Search includes title, reflection, and tag name. |
| POST   | /api/journal          | title, content, mood, entryDate, optional tags and isFavorite                                                                |
| GET    | /api/journal/:id      | Read the owned entry                                                                                                         |
| PATCH  | /api/journal/:id      | Update selected fields. A tags array replaces all links on the entry.                                                        |
| DELETE | /api/journal/:id      | Permanently delete the owned entry                                                                                           |
| GET    | /api/journal/calendar | Optional month in YYYY-MM format. Grouped date and mood counts.                                                              |
| GET    | /api/journal/moods    | Optional month in YYYY-MM format. The same counts support the mood history view.                                             |
| POST   | /api/journal/tags     | Create or reuse an owned tag by name                                                                                         |

## Verification

Run the existing unit tests and build commands from the README. Run the integration suites with the same isolated PostgreSQL database and localhost URL used by the preview. The journal suite exercises empty fields, invalid dates and moods, tag reuse, favorite filtering, search, pagination, calendar counts, deletion, and cross-account isolation.
