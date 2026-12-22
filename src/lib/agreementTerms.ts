/** The payment schedule printed in an agreement's financial terms. */
export const agreementPaymentSchedule = (splitPayment: boolean): string =>
    splitPayment
        ? 'Deposit — 50% of the total project cost is due upon the signing of this Agreement, before project execution begins. This deposit is strictly non-refundable once project execution has commenced.\nBalance — the remaining 50% of the total project cost is due upon completion of the project, prior to final delivery and system sign-off.'
        : 'Full Payment — the total project cost is due in a single payment upon the signing of this Agreement, before project execution begins.'
