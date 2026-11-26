import { apiRequest } from "./api";

export type TransferResponse = {
  message: string;
  transfer: {
    id: string;
    reference: string;
    amountKobo: string;
    status: string;
    recipient: {
      fullName: string;
      email: string;
    };
    createdAt: string;
    reused?: boolean;
  };
};

export const transferService = {
  async sendMoney(
    recipientEmail: string,
    amountKobo: string,
    idempotencyKey: string,
  ): Promise<TransferResponse> {
    return apiRequest<TransferResponse>("/wallet/transfers", {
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
