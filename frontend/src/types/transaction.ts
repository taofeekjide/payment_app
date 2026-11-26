export type Transaction = {
  id: string;
  reference: string;
  type: "transfer" | "funding" | "withdrawal" | "reversal";
  status: "posted" | "reversed";
  amountKobo: string;
  description: string;
  direction: "credit" | "debit";
  counterpartyName: string;
  counterpartyEmail: string | null;
  createdAt: string;
};
