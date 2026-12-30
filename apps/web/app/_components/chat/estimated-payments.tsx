'use client';

/**
 * The estimated payments of a booking with no agreed plan, handed down by the client page (which has read the plan already)
 * to the chat's "Ask for a payment" card. Each amount is what is left of it. No provider = none to offer.
 */
import { createContext, useContext, type ReactNode } from 'react';

export type EstimatedPayment = { seq: number; label: string; amountPhp: number };

const EstimatedPaymentsContext = createContext<readonly EstimatedPayment[]>([]);

export function EstimatedPayments({ value, children }: { value: readonly EstimatedPayment[]; children: ReactNode }) {
  return <EstimatedPaymentsContext.Provider value={value}>{children}</EstimatedPaymentsContext.Provider>;
}

export const useEstimatedPayments = () => useContext(EstimatedPaymentsContext);
