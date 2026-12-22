import { newId } from "../lib/ids.js";
import { loadBoardForMember, loadOrgForAdmin, loadOrgForMember } from "../lib/authz.js";
import { boardRepo } from "../repositories/board.repository.js";
import type { Board } from "../types.js";

export const boardService = {
  async listForOrg(userId: string, orgId: string): Promise<Board[]> {
    await loadOrgForMember(orgId, userId);
    return boardRepo.listForOrg(orgId);
  },

  async get(userId: string, boardId: string): Promise<Board> {
    return (await loadBoardForMember(boardId, userId)).board;
  },

  async create(userId: string, orgId: string, input: { name: string; description: string }): Promise<Board> {
    await loadOrgForMember(orgId, userId);
    return boardRepo.create({ id: newId(), orgId, name: input.name, description: input.description, createdBy: userId });
  },

  async delete(userId: string, boardId: string): Promise<void> {
    const { board } = await loadBoardForMember(boardId, userId);
    await loadOrgForAdmin(board.organizationId, userId);
    // Cards are removed by ON DELETE CASCADE.
    await boardRepo.delete(boardId);
  },
};
