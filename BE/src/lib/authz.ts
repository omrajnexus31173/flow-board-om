import { errors } from "./errors.js";
import { orgRepo } from "../repositories/org.repository.js";
import { boardRepo } from "../repositories/board.repository.js";
import { cardRepo } from "../repositories/card.repository.js";
import type { Board, Card, Member, Organization } from "../types.js";

/*
 * Central authorization rules. Every protected service calls one of these
 * helpers before touching a resource.
 *
 * Non-members receive 404 (not 403) for resources they cannot see, so the API
 * does not reveal whether an organization/board/card id exists.
 */

export function loadOrgForMember(orgId: string, userId: string): { org: Organization; membership: Member } {
  const org = orgRepo.findById(orgId);
  const membership = org ? orgRepo.findMembership(orgId, userId) : null;
  if (!org || !membership) throw errors.notFound("Organization not found");
  return { org, membership };
}

export function loadOrgForAdmin(orgId: string, userId: string): { org: Organization; membership: Member } {
  const found = loadOrgForMember(orgId, userId);
  if (found.membership.role !== "admin") {
    throw errors.forbidden("Only organization admins can perform this action");
  }
  return found;
}

export function loadBoardForMember(boardId: string, userId: string): { board: Board; membership: Member } {
  const board = boardRepo.findById(boardId);
  if (!board) throw errors.notFound("Board not found");
  const { membership } = loadOrgForMember(board.organizationId, userId);
  return { board, membership };
}

export function loadCardForMember(cardId: string, userId: string): { card: Card; board: Board; membership: Member } {
  const card = cardRepo.findById(cardId);
  if (!card) throw errors.notFound("Card not found");
  const { board, membership } = loadBoardForMember(card.boardId, userId);
  return { card, board, membership };
}
