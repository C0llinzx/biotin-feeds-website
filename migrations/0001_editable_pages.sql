CREATE TABLE editable_pages (
  page TEXT PRIMARY KEY NOT NULL,
  draft TEXT NOT NULL DEFAULT '{}',
  draft_version INTEGER NOT NULL DEFAULT 0,
  published TEXT NOT NULL DEFAULT '{}',
  published_version INTEGER NOT NULL DEFAULT 0
);
