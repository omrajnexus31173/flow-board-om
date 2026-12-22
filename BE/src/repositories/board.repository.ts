import { getDb } from "../db/index.js";
import { isUuid, iso } from "../db/values.js";
import type { Board } from "../types.js";

interface BoardRow {
  id: string;
  name: string;
  description: string;
  organization_id: string;
  created_by: string;
  created_at: Date | string;
  updated_at: Date | string;
}

function mapBoard(row: BoardRow): Board {
  return {
    id: row.id,
    name: row.name,
    description: row.description,
    organizationId: row.organization_id,
    createdBy: row.created_by,
    createdAt: iso(row.created_at),
    updatedAt: iso(row.updated_at),
  };
}

export const boardRepo = {
  async create(input: { id: string; orgId: string; name: string; description: string; createdBy: string }): Promise<Board> {
    await getDb().query(
      "INSERT INTO boards (id, name, description, organization_id, created_by) VALUES ($1, $2, $3, $4, $5)",
      [input.id, input.name, input.description, input.orgId, input.createdBy],
    );
    return (await this.findById(input.id))!;
  },

  async findById(id: string): Promise<Board | null> {
    if (!isUuid(id)) return null;
    const rows = await getDb().query<BoardRow>("SELECT * FROM boards WHERE id = $1", [id]);
    return rows[0] ? mapBoard(rows[0]) : null;
  },

  async listForOrg(orgId: string): Promise<Board[]> {
    const rows = await getDb().query<BoardRow>(
      "SELECT * FROM boards WHERE organization_id = $1 ORDER BY created_at ASC",
      [orgId],
    );
    return rows.map(mapBoard);
  },

  async delete(id: string): Promise<void> {
    await getDb().query("DELETE FROM boards WHERE id = $1", [id]);
  },
};
