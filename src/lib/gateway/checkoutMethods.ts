import "server-only";
import { findHostedCardRoute } from "@/lib/gateway/card/routing";

export interface CheckoutMethodInput {
  amount: string;
  currencyCode: string;
  merchantCountryCode?: string | null;
}

export interface CheckoutMethodAvailability {
  sawapayWallet: true;
  card: null | {
    providerKey: string;
    providerName: string;
  };
}

/**
 * Returns only payment methods that SawaPay can actually execute at runtime.
 * Wallet checkout is part of the platform itself. Card checkout is exposed
 * only when both a database CARD route and a configured runtime provider exist.
 */
export async function getCheckoutMethodAvailability(
  input: CheckoutMethodInput
): Promise<CheckoutMethodAvailability> {
  const cardRoute = await findHostedCardRoute({
    amount: input.amount,
    currencyCode: input.currencyCode,
    merchantCountryCode: input.merchantCountryCode
  });

  return {
    sawapayWallet: true,
    card: cardRoute
      ? {
          providerKey: cardRoute.provider.key,
          providerName: cardRoute.provider.displayName
        }
      : null
  };
}
