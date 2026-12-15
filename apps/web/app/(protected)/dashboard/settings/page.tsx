"use client";

import React, { useState } from "react";
import { trpc } from "@/trpc/trpc";
import {
  Card,
  CardHeader,
  CardTitle,
  CardDescription,
  CardContent,
  CardFooter,
} from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Spinner } from "@/components/ui/spinner";
import { toast } from "sonner";
import {
  Check,
  Crown,
  Gear,
  Sparkle,
  ArrowUpRight,
} from "@phosphor-icons/react";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";

type Plan = "free" | "starter" | "unlimited";

const PLAN_COPY: Record<Plan, { label: string; blurb: string }> = {
  free: { label: "Free", blurb: "the Free plan" },
  starter: { label: "Starter", blurb: "the Starter plan at $3/month" },
  unlimited: { label: "Unlimited", blurb: "the Unlimited plan at $9/month" },
};

export default function SettingsPage() {
  const { data: billing, isLoading, refetch } = trpc.billing.getBillingState.useQuery();

  // Which plan the confirmation dialog is asking about (null = closed).
  const [pendingPlan, setPendingPlan] = useState<Plan | null>(null);

  const changePlanMutation = trpc.billing.changePlan.useMutation({
    onSuccess: (data) => {
      setPendingPlan(null);
      void refetch();
      if (data.plan === "free") {
        toast.success("You're now on the Free plan.");
      } else {
        toast.success(
          `Upgraded to ${PLAN_COPY[data.plan as Plan].label} — all limits removed.`
        );
      }
    },
    onError: (err) => {
      toast.error(err.message || "Could not change your plan.");
    },
  });

  const confirmUpgrade = () => {
    if (!pendingPlan) return;
    changePlanMutation.mutate({ plan: pendingPlan });
  };

  if (isLoading) {
    return (
      <div className="flex flex-1 items-center justify-center p-6">
        <Spinner className="size-8" />
      </div>
    );
  }

  const { plan = "free", status = "inactive", usage, limits } = billing || {};

  // Infinity serializes to null over JSON/tRPC (HTTP and Vercel rewrite), so a
  // missing limit means unlimited - never render it as 0. Only show finite limits.
  const isUnlimited = (val: number | null | undefined) =>
    val === Infinity || val === null || val === undefined;

  const renderLimit = (val: number | null | undefined) => {
    return isUnlimited(val) ? "Unlimited" : String(val);
  };

  const getPercentage = (used: number, max: number | null | undefined) => {
    if (isUnlimited(max)) return 0;
    if (max === 0) return 100;
    return Math.min(Math.round((used / (max as number)) * 100), 100);
  };

  return (
    <div className="flex flex-1 flex-col gap-8 p-6 max-w-5xl mx-auto">
      <div>
        <h1 className="text-3xl font-extrabold tracking-tight text-foreground flex items-center gap-2">
          <Gear className="size-8 text-primary animate-spin-slow" /> Settings & Billing
        </h1>
        <p className="text-sm text-muted-foreground mt-1">
          Manage your subscription tier, track feature usage, and view active limits.
        </p>
      </div>

      {/* Subscription Plans */}
      <div className="grid gap-6 md:grid-cols-3">
        {/* Free Plan Card */}
        <Card className={`border-border ${plan === "free" ? "ring-2 ring-primary bg-card/60" : "bg-card"}`}>
          <CardHeader>
            <div className="flex items-center justify-between">
              <Badge variant={plan === "free" ? "default" : "outline"}>Free</Badge>
              {plan === "free" && <span className="text-xs font-semibold text-primary">Current Plan</span>}
            </div>
            <CardTitle className="text-2xl font-bold mt-2">$0</CardTitle>
            <CardDescription>Get started with basic code reviews.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <ul className="text-xs space-y-2 text-muted-foreground">
              <li className="flex items-center gap-2">
                <Check className="size-4 text-emerald-500 font-bold" /> 1 Workspace limit
              </li>
              <li className="flex items-center gap-2">
                <Check className="size-4 text-emerald-500 font-bold" /> 1 Project limit
              </li>
              <li className="flex items-center gap-2">
                <Check className="size-4 text-emerald-500 font-bold" /> 1 Feature per project
              </li>
              <li className="flex items-center gap-2">
                <Check className="size-4 text-emerald-500 font-bold" /> 2 PR Reviews analyzed
              </li>
            </ul>
          </CardContent>
          <CardFooter>
            {plan === "free" ? (
              <Button disabled variant="outline" className="w-full">Active</Button>
            ) : (
              <Button
                onClick={() => setPendingPlan("free")}
                variant="outline"
                className="w-full group"
              >
                Downgrade to Free
              </Button>
            )}
          </CardFooter>
        </Card>

        {/* Starter Plan Card */}
        <Card className={`border-border relative overflow-hidden ${plan === "starter" ? "ring-2 ring-primary bg-card/60" : "bg-card"}`}>
          <div className="absolute top-0 right-0 h-16 w-16 translate-x-8 -translate-y-8 bg-primary/20 rotate-45 pointer-events-none" />
          <CardHeader>
            <div className="flex items-center justify-between">
              <Badge variant={plan === "starter" ? "default" : "secondary"}>Starter</Badge>
              {plan === "starter" && <span className="text-xs font-semibold text-primary">Current Plan</span>}
            </div>
            <CardTitle className="text-2xl font-bold mt-2">$3<span className="text-sm font-normal text-muted-foreground"> / month</span></CardTitle>
            <CardDescription>Great for small projects and teams.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <ul className="text-xs space-y-2 text-muted-foreground">
              <li className="flex items-center gap-2">
                <Check className="size-4 text-emerald-500 font-bold" /> 1 Workspace limit
              </li>
              <li className="flex items-center gap-2">
                <Check className="size-4 text-emerald-500 font-bold" /> 3 Projects limit
              </li>
              <li className="flex items-center gap-2">
                <Check className="size-4 text-emerald-500 font-bold" /> 3 Features per project
              </li>
              <li className="flex items-center gap-2">
                <Check className="size-4 text-emerald-500 font-bold" /> 12 PR Reviews analyzed
              </li>
            </ul>
          </CardContent>
          <CardFooter>
            {plan === "starter" ? (
              <Button disabled variant="outline" className="w-full">Active</Button>
            ) : (
              <Button
                onClick={() => setPendingPlan("starter")}
                className="w-full group"
                loading={
                  changePlanMutation.isPending &&
                  changePlanMutation.variables?.plan === "starter"
                }
              >
                Upgrade to Starter <ArrowUpRight className="ml-1 size-4 transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
              </Button>
            )}
          </CardFooter>
        </Card>

        {/* Unlimited Plan Card */}
        <Card className={`border-border relative overflow-hidden bg-card/40 ${plan === "unlimited" ? "ring-2 ring-primary bg-card/60" : "bg-card"}`}>
          <div className="absolute top-0 right-0 h-20 w-20 translate-x-10 -translate-y-10 bg-amber-500/20 rotate-45 pointer-events-none" />
          <CardHeader>
            <div className="flex items-center justify-between">
              <Badge variant="secondary" className="bg-amber-500/10 text-amber-500 border-amber-500/20">
                <Crown className="size-3.5 mr-1" /> Unlimited
              </Badge>
              {plan === "unlimited" && <span className="text-xs font-semibold text-amber-500">Current Plan</span>}
            </div>
            <CardTitle className="text-2xl font-bold mt-2">$9<span className="text-sm font-normal text-muted-foreground"> / month</span></CardTitle>
            <CardDescription>For serious developers and full workflows.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <ul className="text-xs space-y-2 text-muted-foreground">
              <li className="flex items-center gap-2">
                <Sparkle className="size-4 text-amber-500 font-bold" /> **Unlimited Workspaces**
              </li>
              <li className="flex items-center gap-2">
                <Sparkle className="size-4 text-amber-500 font-bold" /> **Unlimited Projects**
              </li>
              <li className="flex items-center gap-2">
                <Sparkle className="size-4 text-amber-500 font-bold" /> **Unlimited Features**
              </li>
              <li className="flex items-center gap-2">
                <Sparkle className="size-4 text-amber-500 font-bold" /> **Unlimited PR Reviews**
              </li>
            </ul>
          </CardContent>
          <CardFooter>
            {plan === "unlimited" ? (
              <Button disabled variant="outline" className="w-full">Active</Button>
            ) : (
              <Button
                onClick={() => setPendingPlan("unlimited")}
                className="w-full bg-amber-600 hover:bg-amber-700 text-white font-semibold group"
                loading={
                  changePlanMutation.isPending &&
                  changePlanMutation.variables?.plan === "unlimited"
                }
              >
                Upgrade to Unlimited <ArrowUpRight className="ml-1 size-4 transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
              </Button>
            )}
          </CardFooter>
        </Card>
      </div>

      {/* Usage Limits Section */}
      <Card className="border-border bg-card">
        <CardHeader>
          <CardTitle className="text-xl font-bold text-foreground">Usage Tracker</CardTitle>
          <CardDescription>
            Overview of your current workspace configuration and limitations.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-6">
          {/* Workspaces usage */}
          <div className="space-y-2">
            <div className="flex justify-between text-xs font-semibold">
              <span className="text-foreground">Owned Workspaces</span>
              <span className="text-muted-foreground">
                {usage?.workspaces} / {renderLimit(limits?.workspaces)}
              </span>
            </div>
            {!isUnlimited(limits?.workspaces) && (
              <div className="h-2 w-full bg-accent rounded-full overflow-hidden">
                <div
                  className="h-full bg-primary rounded-full transition-all duration-300"
                  style={{ width: `${getPercentage(usage?.workspaces || 0, limits?.workspaces || 1)}%` }}
                />
              </div>
            )}
          </div>

          {/* Projects usage */}
          <div className="space-y-2">
            <div className="flex justify-between text-xs font-semibold">
              <span className="text-foreground">Created Projects</span>
              <span className="text-muted-foreground">
                {usage?.projects} / {renderLimit(limits?.projects)}
              </span>
            </div>
            {!isUnlimited(limits?.projects) && (
              <div className="h-2 w-full bg-accent rounded-full overflow-hidden">
                <div
                  className="h-full bg-primary rounded-full transition-all duration-300"
                  style={{ width: `${getPercentage(usage?.projects || 0, limits?.projects || 1)}%` }}
                />
              </div>
            )}
          </div>

          {/* Features usage */}
          <div className="space-y-2">
            <div className="flex justify-between text-xs font-semibold">
              <span className="text-foreground">Created Features (Across owned projects)</span>
              <span className="text-muted-foreground">
                {usage?.features} / {renderLimit(limits?.features)}
              </span>
            </div>
            {!isUnlimited(limits?.features) && (
              <div className="h-2 w-full bg-accent rounded-full overflow-hidden">
                <div
                  className="h-full bg-primary rounded-full transition-all duration-300"
                  style={{ width: `${getPercentage(usage?.features || 0, limits?.features || 1)}%` }}
                />
              </div>
            )}
          </div>

          {/* PR Reviews usage */}
          <div className="space-y-2">
            <div className="flex justify-between text-xs font-semibold">
              <span className="text-foreground">PR Reviews Analyzed (Usage counter)</span>
              <span className="text-muted-foreground">
                {usage?.prReviews} / {renderLimit(limits?.prReviews)}
              </span>
            </div>
            {!isUnlimited(limits?.prReviews) && (
              <div className="h-2 w-full bg-accent rounded-full overflow-hidden">
                <div
                  className="h-full bg-primary rounded-full transition-all duration-300"
                  style={{ width: `${getPercentage(usage?.prReviews || 0, limits?.prReviews || 1)}%` }}
                />
              </div>
            )}
          </div>
        </CardContent>
      </Card>

      {/* Upgrade / downgrade confirmation */}
      <AlertDialog
        open={!!pendingPlan}
        onOpenChange={(open) => {
          if (!open && !changePlanMutation.isPending) setPendingPlan(null);
        }}
      >
        <AlertDialogContent className="border-border bg-card">
          <AlertDialogHeader>
            <AlertDialogTitle className="text-foreground">
              {pendingPlan === "free" ? "Downgrade to Free?" : "Confirm upgrade"}
            </AlertDialogTitle>
            <AlertDialogDescription className="text-muted-foreground">
              {pendingPlan === "free" ? (
                <>
                  You&apos;ll be moved to the Free plan — 1 workspace, 1 project,
                  1 feature per project and 2 PR reviews. Anything above those
                  limits becomes read-only until you upgrade again.
                </>
              ) : (
                <>
                  You&apos;re about to switch to{" "}
                  <span className="font-semibold text-foreground">
                    {pendingPlan ? PLAN_COPY[pendingPlan].blurb : ""}
                  </span>
                  . Your limits update immediately and the PR review counter resets.
                  <span className="mt-2 block text-xs">
                    Demo mode — no card is charged.
                  </span>
                </>
              )}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter className="gap-2">
            <AlertDialogCancel
              disabled={changePlanMutation.isPending}
              className="border-border cursor-pointer"
            >
              Cancel
            </AlertDialogCancel>
            <AlertDialogAction
              onClick={(e) => {
                // Keep the dialog open while the mutation runs so the spinner shows.
                e.preventDefault();
                confirmUpgrade();
              }}
              disabled={changePlanMutation.isPending}
              className="cursor-pointer"
            >
              {changePlanMutation.isPending ? "Applying..." : "Confirm"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

    </div>
  );
}
