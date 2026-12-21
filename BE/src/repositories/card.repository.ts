import { getDb } from "../db/index.js";
import type { Card, CardStatus } from "../types.js";

interface CardRow {
  id: string;
  title: string;
  description: string;
  status: CardStatus;
  board_id: string;
  created_by: string;
  created_at: string;
  updated_at: string;
}

function mapCard(row: CardRow): Card {
  return {
    id: row.id,
    title: row.title,
    description: row.description,
    status: row.status,
    boardId: row.board_id,
    createdBy: row.created_by,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export const cardRepo = {
  create(input: { id: string; boardId: string; title: string; description: string; createdBy: string }): Card {
    getDb()
      .prepare(
        "INSERT INTO cards (id, title, description, status, board_id, created_by) VALUES (?, ?, ?, 'up_next', ?, ?)",
      )
      .run(input.id, input.title, input.description, input.boardId, input.createdBy);
    return this.findById(input.id)!;
  },

  findById(id: string): Card | null {
    const row = getDb().prepare("SELECT * FROM cards WHERE id = ?").get(id) as CardRow | undefined;
    return row ? mapCard(row) : null;
  },

  listForBoard(boardId: string): Card[] {
    const rows = getDb()
      .prepare("SELECT * FROM cards WHERE board_id = ? ORDER BY created_at ASC")
      .all(boardId) as CardRow[];
    return rows.map(mapCard);
  },

  update(id: string, fields: { title: string; description: string; status: CardStatus }): Card | null {
    getDb()
      .prepare(
        "UPDATE cards SET title = ?, description = ?, status = ?, updated_at = datetime('now') WHERE id = ?",
      )
      .run(fields.title, fields.description, fields.status, id);
    return this.findById(id);
  },

  delete(id: string): void {
    getDb().prepare("DELETE FROM cards WHERE id = ?").run(id);
  },
};
