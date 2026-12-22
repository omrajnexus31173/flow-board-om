import { newId } from "../lib/ids.js";
import { errors } from "../lib/errors.js";
import { loadOrgForAdmin, loadOrgForMember } from "../lib/authz.js";
import { orgRepo } from "../repositories/org.repository.js";
import { userRepo } from "../repositories/user.repository.js";
import type { Member, Organization } from "../types.js";

export const orgService = {
  listForUser(userId: string): Organization[] {
    return orgRepo.listForUser(userId);
  },

  create(userId: string, input: { name: string; description: string }): Organization {
    if (orgRepo.findByNameForOwner(input.name, userId)) throw errors.conflict("You already have an organization with that name");
    return orgRepo.create({ id: newId(), name: input.name, description: input.description, createdBy: userId });
  },

  get(userId: string, orgId: string): Organization {
    return loadOrgForMember(orgId, userId).org;
  },

  summary(userId: string) {
    return orgRepo.summaryForUser(userId);
  },

  listMembers(userId: string, orgId: string): Member[] {
    loadOrgForMember(orgId, userId);
    return orgRepo.listMembers(orgId);
  },

  update(userId: string, orgId: string, input: { name?: string; description?: string }): Organization {
    const { org } = loadOrgForAdmin(orgId, userId);
    const name = input.name ?? org.name;
    const description = input.description ?? org.description;
    const clash = orgRepo.findByNameForOwner(name, org.createdBy);
    if (clash && clash.id !== orgId) throw errors.conflict("You already have an organization with that name");
    return orgRepo.update(orgId, name, description)!;
  },

  delete(userId: string, orgId: string): void {
    loadOrgForAdmin(orgId, userId);
    // Members, boards, and cards are removed by ON DELETE CASCADE.
    orgRepo.delete(orgId);
  },

  invite(userId: string, orgId: string, username: string): Member {
    loadOrgForAdmin(orgId, userId);
    const invitee = userRepo.findByUsername(username);
    if (!invitee) throw errors.notFound("No registered user with that username");
    if (orgRepo.findMembership(orgId, invitee.id)) throw errors.conflict("User is already a member");
    return orgRepo.addMember({ id: newId(), orgId, userId: invitee.id, role: "user" });
  },

  removeMember(actorId: string, orgId: string, targetUserId: string): void {
    const { membership: actorMembership } = loadOrgForMember(orgId, actorId);
    const isSelf = actorId === targetUserId;
    if (!isSelf && actorMembership.role !== "admin") {
      throw errors.forbidden("Only organization admins can remove members");
    }
    const target = orgRepo.findMembership(orgId, targetUserId);
    if (!target) throw errors.notFound("Member not found");
    if (target.role === "admin" && orgRepo.countAdmins(orgId) <= 1) {
      throw errors.conflict("An organization must keep at least one admin");
    }
    orgRepo.removeMember(orgId, targetUserId);
  },
};
