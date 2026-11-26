import { apiRequest } from "./api";

export type FundingResponse = {
  message: string;
  funding?: {
    reference?: string;
    amountKobo?: string;
  };
};

export const adminService = {
  async fundWallet(
    recipientEmail: string,
    amountKobo: string,
    idempotencyKey: string,
  ): Promise<FundingResponse> {
    return apiRequest<FundingResponse>("/admin/fund-wallet", {
      method: "POST",
      headers: {
        "Idempotency-Key": idempotencyKey,
      },
      body: {
        recipientEmail,
        amountKobo,
      },
    });
  },
};
