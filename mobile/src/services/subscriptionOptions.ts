import type { PurchasesPackage, PurchasesOfferings, SubscriptionOption } from 'react-native-purchases';

export const INSTALLMENTS_OFFERING = 'mobile_installments_v1';
export function packagesForSubscriptions(offerings: PurchasesOfferings) {
  // Older app versions keep using the current offering with upfront packages only.
  return (offerings.all[INSTALLMENTS_OFFERING] || offerings.current)?.availablePackages || [];
}

export type PaymentMode = 'upfront' | 'installments';
export interface PaymentChoice {
  mode: PaymentMode;
  package: PurchasesPackage;
  option?: SubscriptionOption;
  price: number;
  priceString: string;
  total: number;
  totalString: string;
  currency: string;
  payments: number;
  renewalPayments: number;
}

export function money(value: number, currency: string) {
  return new Intl.NumberFormat('pt-BR', { style: 'currency', currency }).format(value);
}

// Match the store product AND billing plan, never just the first package for a tier.
export function paymentChoices(packages: PurchasesPackage[], productId: string, months: number, platform: string): PaymentChoice[] {
  const choices = new Map<PaymentMode, PaymentChoice>();
  for (const pkg of packages) {
    const p = pkg.product;
    if (p.identifier.split(':')[0] !== productId) continue;
    const suffix = p.identifier.split(':')[1];
    if (platform === 'ios') {
      const info = p.installmentsInfo;
      if (suffix === 'monthly') {
        if (months !== 12 || !info || info.commitmentPaymentsCount !== 12 ||
            info.commitmentInstallmentPeriod !== 'P1M' ||
            !(Number(info.installmentBillingPrice) > 0) || !(Number(info.commitmentTotalPrice) > 0) ||
            !info.installmentBillingPriceString || !info.commitmentTotalPriceString) continue;
        choices.set('installments', { mode: 'installments', package: pkg,
          price: info.installmentBillingPrice!, priceString: info.installmentBillingPriceString,
          total: info.commitmentTotalPrice!, totalString: info.commitmentTotalPriceString,
          currency: p.currencyCode, payments: 12, renewalPayments: info.renewalCommitmentPaymentsCount });
      } else if (!suffix && !info && p.price > 0) {
        choices.set('upfront', { mode: 'upfront', package: pkg, price: p.price,
          priceString: p.priceString, total: p.price, totalString: p.priceString,
          currency: p.currencyCode, payments: 1, renewalPayments: 1 });
      }
    } else if (platform === 'android') {
      // Select the base plan explicitly: an introductory offer must not silently change the quote.
      const option = p.subscriptionOptions?.find(o => o.isBasePlan && !o.isPrepaid &&
        o.productId === productId && o.storeProductId === p.identifier && o.id === suffix);
      const phase = option?.fullPricePhase;
      if (!option || !phase || !(phase.price.amountMicros > 0)) continue;
      const info = option.installmentsInfo;
      const mode: PaymentMode = info ? 'installments' : 'upfront';
      if (info && (!([3, 12].includes(months)) || info.commitmentPaymentsCount !== months ||
          phase.billingPeriod.iso8601 !== 'P1M' || suffix !== (months === 12 ? 'anual-parcelado' : 'trimestral-parcelado'))) continue;
      if (!info && ![months === 12 ? 'P1Y' : `P${months}M`, `P${months}M`].includes(phase.billingPeriod.iso8601)) continue;
      const price = phase.price.amountMicros / 1e6;
      const payments = info?.commitmentPaymentsCount || 1;
      const total = Math.round(price * payments * 100) / 100;
      choices.set(mode, { mode, package: pkg, option, price, priceString: phase.price.formatted,
        total, totalString: money(total, phase.price.currencyCode), currency: phase.price.currencyCode,
        payments, renewalPayments: info?.renewalCommitmentPaymentsCount || 0 });
    }
  }
  return ['upfront', 'installments'].flatMap(mode => choices.has(mode as PaymentMode) ? [choices.get(mode as PaymentMode)!] : []);
}

export function sameQuote(a: PaymentChoice, b: PaymentChoice) {
  return a.mode === b.mode && a.package.product.identifier === b.package.product.identifier &&
    a.option?.id === b.option?.id && a.price === b.price && a.total === b.total &&
    a.currency === b.currency && a.payments === b.payments && a.renewalPayments === b.renewalPayments;
}

export function renewalText(choice: PaymentChoice, months: number) {
  if (choice.mode === 'upfront') return `Renovação automática ${months === 1 ? 'mensal' : `a cada ${months} meses`}.`;
  return `Compromisso de ${choice.payments} pagamentos mensais. ` +
    (choice.renewalPayments > 0 ? `Renova por mais ${choice.renewalPayments} pagamentos, salvo cancelamento.` : 'Após o compromisso, renova mês a mês, salvo cancelamento.');
}
