import { prisma } from './prisma';

export async function isTrialActive(userId: string): Promise<boolean> {
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: { trialEnabled: true, trialEndsAt: true },
  });
  if (!user || !user.trialEnabled || !user.trialEndsAt) return false;
  return new Date() < user.trialEndsAt;
}

export async function isTrialExpired(userId: string): Promise<boolean> {
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: { trialEnabled: true, trialEndsAt: true },
  });
  if (!user || !user.trialEnabled || !user.trialEndsAt) return false;
  return new Date() >= user.trialEndsAt;
}

export async function getTrialInfo(userId: string) {
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: { trialEnabled: true, trialEndsAt: true, role: true },
  });
  if (!user) return null;
  const active = user.trialEnabled && user.trialEndsAt && new Date() < user.trialEndsAt;
  return {
    trialEnabled: user.trialEnabled,
    trialEndsAt: user.trialEndsAt,
    isActive: !!active,
    role: user.role,
  };
}
