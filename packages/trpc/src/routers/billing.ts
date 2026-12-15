import { router, protectedProcedure } from "../trpc.js";
import { z } from "zod";
import { prisma } from "@ai-code-reviewer-trpc/database";

/**
 * Plan limits.
 *   free      : 1 workspace, 1 project, 1 feature per project, 2 PR reviews
 *   starter   : 1 workspace, 3 projects, 3 features per project, 12 PR reviews
 *   unlimited : no limits
 */
const LIMITS = {
  free: { workspaces: 1, projects: 1, features: 1, prReviews: 2 },
  starter: { workspaces: 1, projects: 3, features: 3, prReviews: 12 },
  unlimited: {
    workspaces: Infinity,
    projects: Infinity,
    features: Infinity,
    prReviews: Infinity,
  },
} as const;

export const billingRouter = router({
  getBillingState: protectedProcedure.query(async ({ ctx }) => {
    // Refresh user from DB to get the latest billing fields
    const user = await prisma.user.findUnique({
      where: { id: ctx.user.id },
      select: {
        subscriptionPlan: true,
        subscriptionStatus: true,
        prReviewCount: true,
        renewsAt: true,
      },
    });

    if (!user) {
      throw new Error("User not found");
    }

    // Determine user's owned workspaces
    const ownedWorkspaces = await prisma.workspace.findMany({
      where: {
        members: {
          some: {
            userId: ctx.user.id,
            role: "owner",
          },
        },
      },
      include: {
        projects: {
          include: {
            featureRequests: true,
          },
        },
      },
    });

    const workspaceCount = ownedWorkspaces.length;
    const projectCount = ownedWorkspaces.reduce((acc, w) => acc + w.projects.length, 0);
    const featureCount = ownedWorkspaces.reduce(
      (acc, w) => acc + w.projects.reduce((sum, p) => sum + p.featureRequests.length, 0),
      0
    );

    // Paid status check
    const isPaid = user.subscriptionStatus === "active" || user.subscriptionStatus === "trialing";
    const effectivePlan = isPaid ? user.subscriptionPlan : "free";

    return {
      userId: ctx.user.id,
      plan: effectivePlan,
      status: user.subscriptionStatus || "inactive",
      renewsAt: user.renewsAt,
      usage: {
        workspaces: workspaceCount,
        projects: projectCount,
        features: featureCount,
        prReviews: user.prReviewCount,
      },
      limits: LIMITS[effectivePlan as keyof typeof LIMITS] ?? LIMITS.free,
    };
  }),

  /**
   * Demo plan change — no payment provider involved.
   *
   * The UI asks for confirmation, then this writes the new plan straight to the
   * user row. Upgrading to a paid plan resets the PR review counter (matching
   * how a real subscription start behaved) and sets a 30-day renewal date.
   * Downgrading to free clears the renewal date.
   */
  changePlan: protectedProcedure
    .input(z.object({ plan: z.enum(["free", "starter", "unlimited"]) }))
    .mutation(async ({ ctx, input }) => {
      const isPaid = input.plan !== "free";

      const user = await prisma.user.update({
        where: { id: ctx.user.id },
        data: {
          subscriptionPlan: input.plan,
          subscriptionStatus: isPaid ? "active" : "inactive",
          renewsAt: isPaid ? new Date(Date.now() + 30 * 24 * 60 * 60 * 1000) : null,
          // A fresh paid period starts with a clean review allowance. Spread
          // conditionally because the schema uses exactOptionalPropertyTypes,
          // which rejects an explicit `undefined`.
          ...(isPaid ? { prReviewCount: 0 } : {}),
        },
        select: {
          subscriptionPlan: true,
          subscriptionStatus: true,
          renewsAt: true,
          prReviewCount: true,
        },
      });

      return {
        success: true,
        plan: user.subscriptionPlan,
        status: user.subscriptionStatus,
        renewsAt: user.renewsAt,
        limits: LIMITS[input.plan],
      };
    }),
});
