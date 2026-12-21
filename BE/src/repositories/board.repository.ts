import { getDb } from "../db/index.js";
import type { Board } from "../types.js";

interface BoardRow {
  id: string;
  name: string;
  description: string;
  organization_id: string;
  created_by: string;
  created_at: string;
  updated_at: string;
}

function mapBoard(row: BoardRow): Board {
  return {
    id: row.id,
    name: row.name,
    description: row.description,
    organizationId: row.organization_id,
    createdBy: row.created_by,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export const boardRepo = {
  create(input: { id: string; orgId: string; name: string; description: string; createdBy: string }): Board {
    getDb()
      .prepare(
        "INSERT INTO boards (id, name, description, organization_id, created_by) VALUES (?, ?, ?, ?, ?)",
      )
      .run(input.id, input.name, input.description, input.orgId, input.createdBy);
    return this.findById(input.id)!;
  },

  findById(id: string): Board | null {
    const row = getDb().prepare("SELECT * FROM boards WHERE id = ?").get(id) as BoardRow | undefined;
    return row ? mapBoard(row) : null;
  },

  listForOrg(orgId: string): Board[] {
    const rows = getDb()
      .prepare("SELECT * FROM boards WHERE organization_id = ? ORDER BY created_at ASC")
      .all(orgId) as BoardRow[];
    return rows.map(mapBoard);
  },

  delete(id: string): void {
    getDb().prepare("DELETE FROM boards WHERE id = ?").run(id);
  },
};
