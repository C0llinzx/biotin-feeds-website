export const emptyPage = { draft: {}, draftVersion: 0, published: {}, publishedVersion: 0 };

export async function readPage(db, page) {
  const row = await db.prepare("SELECT * FROM editable_pages WHERE page = ?").bind(page).first();
  return row
    ? { draft: JSON.parse(row.draft), draftVersion: row.draft_version,
        published: JSON.parse(row.published), publishedVersion: row.published_version }
    : emptyPage;
}

export async function readPublished(db, page) {
  const query = "SELECT page, published FROM editable_pages WHERE published_version > 0";
  const { results } = await (page === "home"
    ? db.prepare(query).all()
    : db.prepare(query + " AND page = ?").bind(page).all());
  return Object.fromEntries(results.map(row => [row.page, JSON.parse(row.published)]));
}

export async function saveDraft(db, page, expectedVersion, draft) {
  const payload = JSON.stringify(draft);
  const result = expectedVersion === 0
    ? await db.prepare("INSERT INTO editable_pages (page, draft, draft_version) VALUES (?, ?, 1) ON CONFLICT(page) DO NOTHING")
      .bind(page, payload).run()
    : await db.prepare("UPDATE editable_pages SET draft = ?, draft_version = draft_version + 1 WHERE page = ? AND draft_version = ?")
      .bind(payload, page, expectedVersion).run();
  return result.meta.changes === 1;
}

export async function publishDraft(db, page, expectedVersion) {
  const result = await db.prepare(
    "UPDATE editable_pages SET published = draft, published_version = draft_version WHERE page = ? AND draft_version = ? AND published_version < draft_version"
  ).bind(page, expectedVersion).run();
  return result.meta.changes === 1;
}
