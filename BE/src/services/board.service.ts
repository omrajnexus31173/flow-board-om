import { newId } from "../lib/ids.js";
import { loadBoardForMember, loadOrgForAdmin, loadOrgForMember } from "../lib/authz.js";
import { boardRepo } from "../repositories/board.repository.js";
import type { Board } from "../types.js";

export const boardService = {
  listForOrg(userId: string, orgId: string): Board[] {
    loadOrgForMember(orgId, userId);
    return boardRepo.listForOrg(orgId);
  },

  get(userId: string, boardId: string): Board {
    return loadBoardForMember(boardId, userId).board;
  },

  create(userId: string, orgId: string, input: { name: string; description: string }): Board {
    loadOrgForMember(orgId, userId);
    return boardRepo.create({ id: newId(), orgId, name: input.name, description: input.description, createdBy: userId });
  },

  delete(userId: string, boardId: string): void {
    const { board } = loadBoardForMember(boardId, userId);
    loadOrgForAdmin(board.organizationId, userId);
    // Cards are removed by ON DELETE CASCADE.
    boardRepo.delete(boardId);
  },
};
