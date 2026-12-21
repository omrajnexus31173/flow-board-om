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
  listForBoard(userId: string, boardId: string): Card[] {
    loadBoardForMember(boardId, userId);
    return cardRepo.listForBoard(boardId);
  },

  create(userId: string, boardId: string, input: { title: string; description: string }): Card {
    loadBoardForMember(boardId, userId);
    return cardRepo.create({ id: newId(), boardId, title: input.title, description: input.description, createdBy: userId });
  },

  /** Any board member can edit a card's details or move it between columns. */
  update(userId: string, cardId: string, patch: CardPatch): Card {
    const { card } = loadCardForMember(cardId, userId);
    const next = {
      title: patch.title ?? card.title,
      description: patch.description ?? card.description,
      status: patch.status ?? card.status,
    };
    return cardRepo.update(cardId, next)!;
  },

  /** Card creators and organization admins may delete a card. */
  delete(userId: string, cardId: string, isOrgAdmin: (orgId: string) => boolean): void {
    const { card, board } = loadCardForMember(cardId, userId);
    if (card.createdBy !== userId && !isOrgAdmin(board.organizationId)) {
      throw errors.forbidden("Only the card creator or an organization admin can delete this card");
    }
    cardRepo.delete(cardId);
  },
};
