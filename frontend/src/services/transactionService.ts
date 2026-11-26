import { apiRequest } from "./api";
import type { Transaction } from "../types/transaction";

export const transactionService = {
  async getTransactions(): Promise<Transaction[]> {
    const response = await apiRequest<{
      transactions: Transaction[];
    }>("/wallet/transactions");

    return response.transactions;
  },
};
