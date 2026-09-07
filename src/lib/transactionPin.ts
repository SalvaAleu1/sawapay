import "server-only";
import { prisma } from "@/lib/db";
import { verifyPin } from "@/lib/password";
import { LedgerError } from "@/lib/financial/errors";

export async function assertUserTransactionPin(userId: string, pin: string) {
  const user = await prisma.user.findUnique({ where: { id: userId } });
  if (!user?.transactionPinHash) {
    throw new LedgerError("PIN_NOT_SET", "Set a transaction PIN in Settings before authorizing this payment.");
  }
  if (user.pinLockedUntil && user.pinLockedUntil > new Date()) {
    throw new LedgerError("PIN_LOCKED", "Too many incorrect PIN attempts. Try again later or contact support.");
  }
  const ok = await verifyPin(pin, user.transactionPinHash);
  if (!ok) {
    const attempts = user.pinFailedAttempts + 1;
    await prisma.user.update({
      where: { id: userId },
      data: {
        pinFailedAttempts: attempts,
        pinLockedUntil: attempts >= 5 ? new Date(Date.now() + 15 * 60_000) : user.pinLockedUntil
      }
    });
    throw new LedgerError("INVALID_PIN", "Incorrect transaction PIN.");
  }
  if (user.pinFailedAttempts > 0 || user.pinLockedUntil) {
    await prisma.user.update({ where: { id: userId }, data: { pinFailedAttempts: 0, pinLockedUntil: null } });
  }
}
