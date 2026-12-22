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

export async function loadOrgForMember(orgId: string, userId: string): Promise<{ org: Organization; membership: Member }> {
  const org = await orgRepo.findById(orgId);
  const membership = org ? await orgRepo.findMembership(orgId, userId) : null;
  if (!org || !membership) throw errors.notFound("Organization not found");
  return { org, membership };
}

export async function loadOrgForAdmin(orgId: string, userId: string): Promise<{ org: Organization; membership: Member }> {
  const found = await loadOrgForMember(orgId, userId);
  if (found.membership.role !== "admin") {
    throw errors.forbidden("Only organization admins can perform this action");
  }
  return found;
}

export async function loadBoardForMember(boardId: string, userId: string): Promise<{ board: Board; membership: Member }> {
  const board = await boardRepo.findById(boardId);
  if (!board) throw errors.notFound("Board not found");
  const { membership } = await loadOrgForMember(board.organizationId, userId);
  return { board, membership };
}

export async function loadCardForMember(
  cardId: string,
  userId: string,
): Promise<{ card: Card; board: Board; membership: Member }> {
  const card = await cardRepo.findById(cardId);
  if (!card) throw errors.notFound("Card not found");
  const { board, membership } = await loadBoardForMember(card.boardId, userId);
  return { card, board, membership };
}
