import "server-only";

import type { VerifiedTransfer } from "@/features/booking/slip.types";

type SlipProblem =
  | "unreadable"
  | "pending"
  | "amount"
  | "receiver"
  | "duplicate"
  | "unavailable";
type SlipResult =
  { status: "verified"; transfer: VerifiedTransfer } | { status: SlipProblem };

export function isEasySlipConfigured() {
  return Boolean(process.env.EASYSLIP_API_TOKEN?.trim());
}

function record(value: unknown): Record<string, unknown> | undefined {
  return typeof value === "object" && value !== null && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : undefined;
}

function matchesAccountNumber(
  registered: unknown,
  onSlip: unknown,
  isMobile = false,
) {
  if (typeof registered !== "string" || typeof onSlip !== "string")
    return false;
  const normalization = (value: string) => {
    const compact = value.replace(/[\s-]/g, "").toLowerCase();
    return isMobile ? compact.replace(/^\+?66(?=[0-9x*]{9}$)/, "0") : compact;
  };
  const full = normalization(registered);
  const masked = normalization(onSlip);
  if (
    !/^[0-9]+$/.test(full) ||
    !/^[0-9x*]+$/.test(masked) ||
    full.length !== masked.length
  )
    return false;

  return (
    masked.replace(/[^0-9]/g, "").length >= 4 &&
    [...masked].every(
      (digit, index) => digit === "x" || digit === "*" || digit === full[index],
    )
  );
}

function matchesReceiver(match: unknown, receiverData: unknown) {
  const account = record(match);
  const registeredBank = record(account?.bank)?.code;
  const receiver = record(receiverData);
  const slipAccounts = record(receiver?.account);
  if (typeof registeredBank !== "string" || !slipAccounts) return false;

  // Cross-check the registered identifier against the visible digits on the verified slip.
  if (registeredBank === "PROMPTPAY") {
    const proxy = record(slipAccounts.proxy);
    if (
      proxy &&
      proxy.type !== "MSISDN" &&
      proxy.type !== "NATID" &&
      proxy.type !== "BILLERID"
    )
      return false;
    return matchesAccountNumber(
      account?.bankNumber,
      proxy?.account ?? receiver?.merchantId,
      proxy?.type === "MSISDN",
    );
  }
  const receiverBankAccount = record(slipAccounts.bank);
  return (
    registeredBank === record(receiver?.bank)?.id &&
    receiverBankAccount?.type === "BANKAC" &&
    matchesAccountNumber(account?.bankNumber, receiverBankAccount.account)
  );
}

export async function verifyEasySlip(
  image: File,
  bookingReference: string,
  amount: number,
): Promise<SlipResult> {
  const token = process.env.EASYSLIP_API_TOKEN?.trim();
  if (!token) return { status: "unavailable" };

  const form = new FormData();
  form.set("image", image);
  form.set("remark", bookingReference);
  form.set("matchAmount", String(amount));
  form.set("matchAccount", "true");
  form.set("checkDuplicate", "true");

  let data: Record<string, unknown> | undefined;
  try {
    const response = await fetch("https://api.easyslip.com/v2/verify/bank", {
      method: "POST",
      headers: { Authorization: `Bearer ${token}` },
      body: form,
      cache: "no-store",
      redirect: "error",
      signal: AbortSignal.timeout(10_000),
    });
    const body = record(await response.json());
    if (!response.ok || body?.success !== true) {
      const code = record(body?.error)?.code;
      if (code === "SLIP_PENDING") return { status: "pending" };
      if (code === "SLIP_NOT_FOUND" || code === "INVALID_IMAGE_FORMAT")
        return { status: "unreadable" };
      console.error("EasySlip verification unavailable", response.status);
      return { status: "unavailable" };
    }
    data = record(body.data);
  } catch {
    return { status: "unavailable" };
  }

  if (data?.isDuplicate === true) return { status: "duplicate" };
  if (data?.isDuplicate !== false) return { status: "unavailable" };

  const slip = record(data.rawSlip);
  // EasySlip reports both of these verified amounts in Thai baht.
  const bankAmount = record(slip?.amount)?.amount;
  if (
    typeof data.isAmountMatched !== "boolean" ||
    typeof data.amountInSlip !== "number" ||
    typeof bankAmount !== "number"
  ) {
    return { status: "unavailable" };
  }
  if (
    !data.isAmountMatched ||
    data.amountInSlip !== amount ||
    bankAmount !== amount
  ) {
    return { status: "amount" };
  }
  if (!matchesReceiver(data.matchedAccount, slip?.receiver))
    return { status: "receiver" };

  const senderBank = record(record(slip?.sender)?.bank)?.id;
  const reference =
    typeof slip?.transRef === "string" ? slip.transRef.trim() : "";
  const date = slip?.date;
  if (
    typeof senderBank !== "string" ||
    !/^[0-9A-Z]{1,16}$/i.test(senderBank) ||
    !/^[!-~]{1,128}$/.test(reference) ||
    typeof date !== "string" ||
    !/(Z|[+-]\d\d:\d\d)$/.test(date)
  ) {
    return { status: "unavailable" };
  }
  const time = new Date(date);
  if (!Number.isFinite(time.getTime())) return { status: "unavailable" };

  return {
    status: "verified",
    transfer: {
      senderBank: senderBank.toUpperCase(),
      reference: reference.toUpperCase(),
      time,
    },
  };
}
