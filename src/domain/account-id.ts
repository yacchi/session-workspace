export const groupedAccountId = (accountId: string): string =>
  `${accountId.slice(0, 4)}-${accountId.slice(4, 8)}-${accountId.slice(8, 12)}`;
