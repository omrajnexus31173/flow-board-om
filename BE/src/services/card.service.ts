import { newId } from "../lib/ids.js";
import { loadBoardForMember, loadCardForMember } from "../lib/authz.js";
import { errors } from "../lib/errors.js";
import { cardRepo } from "../repositories/card.repository.js";
import type { Card, CardStatus } from "../types.js";

export interface CardPatch {
  title?: string;
  description?: string;
  status?: CardStatus;
}

export const cardService = {
  async listForBoard(userId: string, boardId: string): Promise<Card[]> {
    await loadBoardForMember(boardId, userId);
    return cardRepo.listForBoard(boardId);
  },

  async create(userId: string, boardId: string, input: { title: string; description: string }): Promise<Card> {
    await loadBoardForMember(boardId, userId);
    return cardRepo.create({ id: newId(), boardId, title: input.title, description: input.description, createdBy: userId });
  },

  /** Any board member can edit a card's details or move it between columns. */
  async update(userId: string, cardId: string, patch: CardPatch): Promise<Card> {
    const { card } = await loadCardForMember(cardId, userId);
    const next = {
      title: patch.title ?? card.title,
      description: patch.description ?? card.description,
      status: patch.status ?? card.status,
    };
    return (await cardRepo.update(cardId, next))!;
  },

  /** Card creators and organization admins may delete a card. */
  async delete(userId: string, cardId: string, isOrgAdmin: (orgId: string) => Promise<boolean>): Promise<void> {
    const { card, board } = await loadCardForMember(cardId, userId);
    if (card.createdBy !== userId && !(await isOrgAdmin(board.organizationId))) {
      throw errors.forbidden("Only the card creator or an organization admin can delete this card");
    }
    await cardRepo.delete(cardId);
  },
};
