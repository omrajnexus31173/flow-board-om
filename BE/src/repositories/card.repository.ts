import { getDb } from "../db/index.js";
import { isUuid, iso } from "../db/values.js";
import type { Card, CardStatus } from "../types.js";

interface CardRow {
  id: string;
  title: string;
  description: string;
  status: CardStatus;
  board_id: string;
  created_by: string;
  created_at: Date | string;
  updated_at: Date | string;
}

function mapCard(row: CardRow): Card {
  return {
    id: row.id,
    title: row.title,
    description: row.description,
    status: row.status,
    boardId: row.board_id,
    createdBy: row.created_by,
    createdAt: iso(row.created_at),
    updatedAt: iso(row.updated_at),
  };
}

export const cardRepo = {
  async create(input: { id: string; boardId: string; title: string; description: string; createdBy: string }): Promise<Card> {
    await getDb().query(
      "INSERT INTO cards (id, title, description, status, board_id, created_by) VALUES ($1, $2, $3, 'up_next', $4, $5)",
      [input.id, input.title, input.description, input.boardId, input.createdBy],
    );
    return (await this.findById(input.id))!;
  },

  async findById(id: string): Promise<Card | null> {
    if (!isUuid(id)) return null;
    const rows = await getDb().query<CardRow>("SELECT * FROM cards WHERE id = $1", [id]);
    return rows[0] ? mapCard(rows[0]) : null;
  },

  async listForBoard(boardId: string): Promise<Card[]> {
    const rows = await getDb().query<CardRow>("SELECT * FROM cards WHERE board_id = $1 ORDER BY created_at ASC", [boardId]);
    return rows.map(mapCard);
  },

  async update(id: string, fields: { title: string; description: string; status: CardStatus }): Promise<Card | null> {
    await getDb().query("UPDATE cards SET title = $1, description = $2, status = $3, updated_at = now() WHERE id = $4", [
      fields.title,
      fields.description,
      fields.status,
      id,
    ]);
    return this.findById(id);
  },

  async delete(id: string): Promise<void> {
    await getDb().query("DELETE FROM cards WHERE id = $1", [id]);
  },
};
