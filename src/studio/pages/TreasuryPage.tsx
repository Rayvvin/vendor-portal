import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  ArrowDownLeft,
  ArrowUpRight,
  Building2,
  CheckCircle2,
  Download,
  KeyRound,
  Landmark,
  Loader2,
  PoundSterling,
  Printer,
  RefreshCw,
  Send,
  ShieldCheck,
} from "lucide-react";
import clsx from "clsx";
import { toast } from "sonner";
import { supabase } from "../../supabase/SupabaseConfig";
import { useMerchant } from "../context/MerchantContext";
import {
  formatPounds,
  formatSortCode,
  formatUkDate,
  isValidUkAccountNumber,
  isValidUkSortCode,
  UK_BANKS,
} from "../constants";
import { medusaRequest } from "../services/api";
import {
  EmptyPanel,
  HairlineCard,
  ModalSheet,
  PageMasthead,
  SearchField,
  SkeletonRows,
  SlideDrawer,
  StatusPill,
  UnderlineTabs,
} from "../components/primitives";
import {
  PayoutRecord,
  UkBankAccountRecord,
  WalletAccountRecord,
  WalletTransactionRecord,
} from "../types";

export const TreasuryPage: React.FC = () => {
  const { identity, refreshMetrics } = useMerchant();

  const [loading, setLoading] = useState(true);
  const [accounts, setAccounts] = useState<WalletAccountRecord[]>([]);
  const [transactions, setTransactions] = useState<WalletTransactionRecord[]>([]);
  const [payouts, setPayouts] = useState<PayoutRecord[]>([]);
  const [bankAccount, setBankAccount] = useState<UkBankAccountRecord | null>(null);

  const [tab, setTab] = useState("ledger");
  const [query, setQuery] = useState("");
  const [selectedTx, setSelectedTx] = useState<WalletTransactionRecord | null>(null);
  const [selectedPayout, setSelectedPayout] = useState<PayoutRecord | null>(null);

  // UK Bank Drawer
  const [bankOpen, setBankOpen] = useState(false);
  const [bankName, setBankName] = useState(UK_BANKS[0].name);
  const [sortCode, setSortCode] = useState("");
  const [accountNumber, setAccountNumber] = useState("");
  const [accountName, setAccountName] = useState("");
  const [iban, setIban] = useState("");
  const [bankOtp, setBankOtp] = useState("");
  const [bankOtpSent, setBankOtpSent] = useState(false);
  const [sendingBankOtp, setSendingBankOtp] = useState(false);
  const [savingBank, setSavingBank] = useState(false);

  // GBP Payout Drawer
  const [payoutOpen, setPayoutOpen] = useState(false);
  const [payoutAmount, setPayoutAmount] = useState("");
  const [payoutNote, setPayoutNote] = useState("");
  const [payoutOtp, setPayoutOtp] = useState("");
  const [payoutOtpSent, setPayoutOtpSent] = useState(false);
  const [sendingPayoutOtp, setSendingPayoutOtp] = useState(false);
  const [submittingPayout, setSubmittingPayout] = useState(false);

  const loadTreasury = useCallback(async () => {
    if (!identity) return;
    setLoading(true);
    try {
      const userId = identity.medusaUserId || identity.authUserId;
      const storeId = identity.storeId || userId;

      // Resolve or auto-provision GBP wallet
      let walletId = identity.walletId;
      if (!walletId && identity.medusaUserId) {
        const { data: wRow } = await supabase
          .from("wallet")
          .select("id")
          .eq("user_id", identity.medusaUserId)
          .maybeSingle();
        if (wRow?.id) {
          walletId = wRow.id;
        } else {
          const newWid = crypto.randomUUID();
          const { error: wErr } = await supabase.from("wallet").insert({
            id: newWid,
            user_id: identity.medusaUserId,
            total_balance: { gbp: 0 },
          });
          if (!wErr) {
            walletId = newWid;
            await supabase.from("wallet_account").insert({
              wallet_id: newWid,
              currency: "gbp",
              balance: 0,
            });
          }
        }
      }

      let accList: WalletAccountRecord[] = [];
      if (walletId) {
        const { data: aData } = await supabase
          .from("wallet_account")
          .select("*")
          .eq("wallet_id", walletId);
        accList = (aData || []) as WalletAccountRecord[];
      }
      if (accList.length === 0) {
        accList = [
          {
            id: "virtual-gbp",
            wallet_id: walletId || "virtual",
            currency: "gbp",
            balance: 0,
          },
        ];
      }
      setAccounts(accList);

      const realIds = accList.map((a) => a.id).filter((i) => !i.startsWith("virtual"));
      if (realIds.length > 0) {
        const { data: txData } = await supabase
          .from("wallet_account_transaction")
          .select("*, wallet_account:wallet_account_id(currency)")
          .in("wallet_account_id", realIds)
          .order("created_at", { ascending: false })
          .limit(120);
        setTransactions((txData || []) as WalletTransactionRecord[]);
      } else {
        setTransactions([]);
      }

      const [bankRes, poRes] = await Promise.all([
        supabase
          .from("vendor_bank_account")
          .select("*")
          .or(`user_id.eq.${userId},store_id.eq.${storeId}`)
          .order("updated_at", { ascending: false })
          .limit(1),
        supabase
          .from("vendor_payout")
          .select("*")
          .or(`user_id.eq.${userId},store_id.eq.${storeId}`)
          .order("created_at", { ascending: false })
          .limit(80),
      ]);

      const b = (bankRes.data?.[0] as UkBankAccountRecord) || null;
      setBankAccount(b);
      if (b) {
        setBankName(b.bank_name || UK_BANKS[0].name);
        setSortCode(formatSortCode(b.sort_code || ""));
        setAccountNumber(b.account_number || "");
        setAccountName(b.account_name || "");
        setIban(b.iban || "");
      }
      setPayouts((poRes.data || []) as PayoutRecord[]);
    } catch (err: any) {
      toast.error(err?.message || "Could not load GBP treasury");
    } finally {
      setLoading(false);
    }
  }, [identity]);

  useEffect(() => {
    loadTreasury();
  }, [loadTreasury]);

  const gbpAccount = useMemo(
    () =>
      accounts.find((a) => String(a.currency || "").toLowerCase() === "gbp") || accounts[0],
    [accounts]
  );

  const totalGbpBalance = Number(gbpAccount?.balance || 0);

  const pendingEscrowGbp = useMemo(
    () =>
      transactions
        .filter((t) => t.type === "credit" && t.status === "pending")
        .reduce((acc, t) => acc + Number(t.amount || 0), 0),
    [transactions]
  );

  const totalPaidOutGbp = useMemo(
    () =>
      payouts
        .filter((p) => p.status !== "failed")
        .reduce((acc, p) => acc + Number(p.amount || 0), 0),
    [payouts]
  );

  const sendSecurityOtp = async (purpose: "bank_account_update" | "payout_request") => {
    const isBank = purpose === "bank_account_update";
    if (isBank) setSendingBankOtp(true);
    else setSendingPayoutOtp(true);

    try {
      const res = await medusaRequest("/admin/vendor/otp/send", {
        method: "POST",
        userId: identity?.medusaUserId,
        email: identity?.email,
        storeId: identity?.storeId,
        body: { purpose, email: identity?.email },
      });
      if (!res.ok) {
        throw new Error(
          res.error ||
            "Could not reach Rayvvin backend to email OTP. Ensure Medusa backend is running."
        );
      }
      toast.success(res.data?.message || `6-digit security code sent to ${identity?.email}`);
      if (isBank) setBankOtpSent(true);
      else setPayoutOtpSent(true);
    } catch (err: any) {
      toast.error(err?.message || "Failed to send verification code");
    } finally {
      if (isBank) setSendingBankOtp(false);
      else setSendingPayoutOtp(false);
    }
  };

  const handleSaveUkBank = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isValidUkSortCode(sortCode)) {
      toast.error("UK Sort Code must be exactly 6 digits (e.g. 20-45-18).");
      return;
    }
    if (!isValidUkAccountNumber(accountNumber)) {
      toast.error("UK Account Number must be exactly 8 digits.");
      return;
    }
    if (!accountName.trim()) {
      toast.error("Enter the UK account holder or business name.");
      return;
    }
    if (!bankOtp.trim()) {
      toast.error("Request and enter the 6-digit email verification code first.");
      return;
    }

    setSavingBank(true);
    try {
      const selectedBankObj = UK_BANKS.find((b) => b.name === bankName);
      const res = await medusaRequest("/admin/vendor/bank-account/save", {
        method: "POST",
        userId: identity?.medusaUserId,
        email: identity?.email,
        storeId: identity?.storeId,
        body: {
          bank_name: bankName,
          bank_code: selectedBankObj?.code || "",
          sort_code: formatSortCode(sortCode),
          account_number: accountNumber.replace(/\D/g, ""),
          account_name: accountName.trim(),
          iban: iban.trim().toUpperCase(),
          currency: "gbp",
          otp_code: bankOtp.trim(),
        },
      });
      if (!res.ok) throw new Error(res.error || "Could not verify and save UK bank account.");
      toast.success("UK business bank account verified and saved!");
      setBankOpen(false);
      setBankOtp("");
      setBankOtpSent(false);
      await loadTreasury();
    } catch (err: any) {
      toast.error(err?.message || "Failed to save UK bank details");
    } finally {
      setSavingBank(false);
    }
  };

  const handleRequestPayout = async (e: React.FormEvent) => {
    e.preventDefault();
    const num = parseFloat(payoutAmount);
    if (!Number.isFinite(num) || num < 10) {
      toast.error("Minimum UK Faster Payments payout is £10.00.");
      return;
    }
    if (num > totalGbpBalance) {
      toast.error("Requested amount exceeds your current GBP wallet balance.");
      return;
    }
    if (!payoutOtp.trim()) {
      toast.error("Please request and enter your 6-digit email authorization code.");
      return;
    }

    setSubmittingPayout(true);
    try {
      const res = await medusaRequest("/admin/vendor/payout/request", {
        method: "POST",
        userId: identity?.medusaUserId,
        email: identity?.email,
        storeId: identity?.storeId,
        body: {
          amount: num,
          currency: "gbp",
          note: payoutNote.trim(),
          otp_code: payoutOtp.trim(),
        },
      });
      if (!res.ok) throw new Error(res.error || "Payout request failed.");
      toast.success(`GBP payout of £${num.toFixed(2)} submitted to ${bankAccount?.bank_name}!`);
      setPayoutOpen(false);
      setPayoutAmount("");
      setPayoutNote("");
      setPayoutOtp("");
      setPayoutOtpSent(false);
      await loadTreasury();
      refreshMetrics();
    } catch (err: any) {
      toast.error(err?.message || "Payout failed");
    } finally {
      setSubmittingPayout(false);
    }
  };

  const filteredTx = useMemo(() => {
    if (!query.trim()) return transactions;
    const q = query.toLowerCase();
    return transactions.filter(
      (t) =>
        (t.transaction_id || "").toLowerCase().includes(q) ||
        (t.type || "").toLowerCase().includes(q) ||
        (t.status || "").toLowerCase().includes(q) ||
        String(t.metadata?.order_id || "").toLowerCase().includes(q) ||
        String(t.metadata?.reference || "").toLowerCase().includes(q)
    );
  }, [transactions, query]);

  const exportLedgerCsv = () => {
    const header = ["Date", "Type", "Status", "Currency", "Amount (GBP)", "Reference / Order ID"];
    const rows = filteredTx.map((t) => [
      formatUkDate(t.created_at, true),
      t.type,
      t.status,
      (t.wallet_account?.currency || t.metadata?.currency || "gbp").toUpperCase(),
      Number(t.amount || 0).toFixed(2),
      t.metadata?.reference || t.metadata?.order_id || t.transaction_id,
    ]);
    const csv = [header, ...rows]
      .map((r) => r.map((c) => `"${String(c).replace(/"/g, '""')}"`).join(","))
      .join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `rayvvin-gbp-ledger-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-6">
      <PageMasthead
        eyebrow="United Kingdom Settlements · GBP (£)"
        title="Payouts & Shop Treasury"
        subtitle="Track customer order settlements in British Pounds (£), verify your UK Sort Code, and withdraw via UK Faster Payments."
        actions={
          <>
            <button
              type="button"
              onClick={exportLedgerCsv}
              className="h-9 px-3 rounded-lg border border-line bg-surface hover:bg-surface-subtle text-xs font-semibold inline-flex items-center gap-1.5"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Export CSV</span>
            </button>
            <button
              type="button"
              onClick={loadTreasury}
              className="h-9 px-3 rounded-lg border border-line bg-surface hover:bg-surface-subtle text-xs font-semibold inline-flex items-center gap-1.5"
            >
              <RefreshCw className={clsx("w-3.5 h-3.5", loading && "animate-spin")} />
              <span>Refresh</span>
            </button>
          </>
        }
      />

      {/* Top Asymmetric Treasury Strip */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Primary Deep Obsidian Pine GBP Wallet Card */}
        <div className="lg:col-span-7 bg-[#09322C] text-white rounded-xl p-6 sm:p-7 border border-[#144b43] flex flex-col justify-between gap-6">
          <div className="flex items-start justify-between gap-4">
            <div>
              <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.14em] text-[#9EE0C9]">
                <PoundSterling className="w-3.5 h-3.5" />
                GBP Settlement Wallet
              </span>
              <p className="tabular-money text-4xl font-bold mt-2 tracking-tight">
                {formatPounds(totalGbpBalance, "gbp")}
              </p>
              <p className="text-xs text-white/65 mt-1">
                Account Ref:{" "}
                <span className="font-mono text-white/90">
                  {gbpAccount?.account_numbers?.[0] || "RVN-GBP-PRIMARY"}
                </span>
              </p>
            </div>
            <span className="px-2.5 py-1 rounded-md bg-white/10 border border-white/15 text-[11px] font-mono font-semibold text-[#9EE0C9]">
              GBP · UK
            </span>
          </div>

          <div className="grid grid-cols-2 gap-4 pt-4 border-t border-white/15 text-xs">
            <div>
              <p className="text-white/60">Pending Order Credits</p>
              <p className="tabular-money text-base font-semibold mt-0.5">
                {formatPounds(pendingEscrowGbp, "gbp")}
              </p>
            </div>
            <div>
              <p className="text-white/60">Total Withdrawn to UK Bank</p>
              <p className="tabular-money text-base font-semibold mt-0.5">
                {formatPounds(totalPaidOutGbp, "gbp")}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={() => {
                if (!bankAccount) {
                  toast.info("Link your UK business bank account first.");
                  setBankOpen(true);
                  return;
                }
                setPayoutOpen(true);
              }}
              className="h-10 px-4 rounded-lg bg-[#2C7865] hover:bg-[#358e78] text-white text-xs font-semibold inline-flex items-center gap-2 transition-colors"
            >
              <Send className="w-3.5 h-3.5" />
              <span>Withdraw GBP to UK Bank</span>
            </button>
            <button
              type="button"
              onClick={() => setBankOpen(true)}
              className="h-10 px-4 rounded-lg bg-white/10 hover:bg-white/15 border border-white/15 text-white text-xs font-semibold inline-flex items-center gap-2 transition-colors"
            >
              <Landmark className="w-3.5 h-3.5" />
              <span>{bankAccount ? "Update UK Bank" : "Link UK Bank Account"}</span>
            </button>
          </div>
        </div>

        {/* Linked UK Bank Account Panel */}
        <HairlineCard
          className="lg:col-span-5"
          title="Linked UK Payout Account"
          subtitle="UK Faster Payments (BACS / FPS)"
          action={
            bankAccount ? (
              <StatusPill status="verified" label="Verified UK Bank" />
            ) : (
              <StatusPill status="pending" label="Not Linked" />
            )
          }
        >
          {bankAccount ? (
            <div className="space-y-4">
              <div className="p-4 rounded-xl bg-canvas border border-line space-y-2.5">
                <div className="flex items-center gap-2.5">
                  <Building2 className="w-4 h-4 text-brand" />
                  <span className="text-sm font-bold text-ink">{bankAccount.bank_name}</span>
                </div>
                <p className="text-xs font-semibold text-ink">{bankAccount.account_name}</p>
                <div className="grid grid-cols-2 gap-3 pt-2 border-t border-line text-xs">
                  <div>
                    <p className="text-[10px] uppercase tracking-wider text-muted-ink">Sort Code</p>
                    <p className="font-mono font-bold text-ink mt-0.5">
                      {formatSortCode(bankAccount.sort_code)}
                    </p>
                  </div>
                  <div>
                    <p className="text-[10px] uppercase tracking-wider text-muted-ink">
                      Account Number
                    </p>
                    <p className="font-mono font-bold text-ink mt-0.5">
                      •••• {String(bankAccount.account_number || "").slice(-4)}
                    </p>
                  </div>
                </div>
              </div>

              <button
                type="button"
                onClick={() => setBankOpen(true)}
                className="w-full h-9 rounded-lg border border-line hover:border-brand text-xs font-semibold text-ink transition-colors"
              >
                Change UK Bank Details (Email OTP Required)
              </button>
            </div>
          ) : (
            <div className="space-y-4">
              <p className="text-xs text-muted-ink leading-relaxed">
                Connect your UK business or sole-trader bank account (Sort Code + 8-digit Account
                Number) to receive GBP payouts from your Rayvvin orders.
              </p>
              <button
                type="button"
                onClick={() => setBankOpen(true)}
                className="w-full h-10 rounded-lg bg-[#09322C] hover:bg-[#10473f] text-white text-xs font-semibold inline-flex items-center justify-center gap-2"
              >
                <Landmark className="w-4 h-4" />
                <span>Add UK Bank Account</span>
              </button>
            </div>
          )}
        </HairlineCard>
      </div>

      {/* Ledger & Payout Tabs */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <UnderlineTabs
          active={tab}
          onChange={setTab}
          tabs={[
            { id: "ledger", label: "GBP Transaction Ledger", count: transactions.length },
            { id: "payouts", label: "UK Payout History", count: payouts.length },
          ]}
        />
        <SearchField
          value={query}
          onChange={setQuery}
          placeholder="Search order ID, reference…"
          className="w-full sm:w-64"
        />
      </div>

      {loading ? (
        <SkeletonRows rows={5} />
      ) : tab === "ledger" ? (
        filteredTx.length === 0 ? (
          <EmptyPanel
            icon={PoundSterling}
            title="No wallet transactions yet"
            description="Every customer order paid on Rayvvin UK credits your GBP wallet ledger automatically."
          />
        ) : (
          <>
            {/* Mobile Ledger Cards */}
            <div className="md:hidden space-y-2.5">
              {filteredTx.map((tx) => {
                const isCredit = tx.type === "credit";
                const cur = tx.wallet_account?.currency || tx.metadata?.currency || "gbp";
                return (
                  <button
                    key={tx.id}
                    type="button"
                    onClick={() => setSelectedTx(tx)}
                    className="w-full text-left bg-surface border border-line rounded-xl p-3.5 shadow-hairline active:bg-surface-subtle/50 space-y-2"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <span className="inline-flex items-center gap-1.5 text-xs font-bold text-ink">
                        {isCredit ? (
                          <ArrowDownLeft className="w-4 h-4 text-emerald-600 shrink-0" />
                        ) : (
                          <ArrowUpRight className="w-4 h-4 text-rose-600 shrink-0" />
                        )}
                        {isCredit ? "Order Credit" : "UK Payout Debit"}
                      </span>
                      <span
                        className={clsx(
                          "tabular-money text-sm font-bold shrink-0",
                          isCredit ? "text-emerald-700 dark:text-emerald-400" : "text-ink"
                        )}
                      >
                        {isCredit ? "+" : "-"}
                        {formatPounds(tx.amount, cur)}
                      </span>
                    </div>
                    <div className="flex items-center justify-between gap-2 text-[11px] text-muted-ink">
                      <span className="font-mono truncate">
                        {tx.metadata?.reference ||
                          tx.metadata?.order_id ||
                          tx.transaction_id.slice(0, 14)}
                      </span>
                      <StatusPill status={tx.status} />
                    </div>
                    <p className="text-[11px] text-muted-ink">
                      {formatUkDate(tx.created_at, true)}
                    </p>
                  </button>
                );
              })}
            </div>

            {/* Desktop Ledger Table */}
            <div className="hidden md:block bg-surface border border-line rounded-xl overflow-hidden shadow-hairline">
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-line bg-surface-subtle/60 text-[11px] font-semibold uppercase tracking-[0.08em] text-muted-ink">
                      <th className="py-3 px-4">Type</th>
                      <th className="py-3 px-4">Reference / Order</th>
                      <th className="py-3 px-4">Date</th>
                      <th className="py-3 px-4">Status</th>
                      <th className="py-3 px-4 text-right">Amount (£)</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-line text-sm">
                    {filteredTx.map((tx) => {
                      const isCredit = tx.type === "credit";
                      const cur = tx.wallet_account?.currency || tx.metadata?.currency || "gbp";
                      return (
                        <tr
                          key={tx.id}
                          onClick={() => setSelectedTx(tx)}
                          className="hover:bg-surface-subtle/50 cursor-pointer transition-colors"
                        >
                          <td className="py-3.5 px-4">
                            <span className="inline-flex items-center gap-2 text-xs font-semibold text-ink capitalize">
                              {isCredit ? (
                                <ArrowDownLeft className="w-4 h-4 text-emerald-600" />
                              ) : (
                                <ArrowUpRight className="w-4 h-4 text-rose-600" />
                              )}
                              {isCredit ? "Order Credit" : "UK Payout Debit"}
                            </span>
                          </td>
                          <td className="py-3.5 px-4 font-mono text-xs text-muted-ink">
                            {tx.metadata?.reference ||
                              tx.metadata?.order_id ||
                              tx.transaction_id.slice(0, 14)}
                          </td>
                          <td className="py-3.5 px-4 text-xs text-muted-ink">
                            {formatUkDate(tx.created_at, true)}
                          </td>
                          <td className="py-3.5 px-4">
                            <StatusPill status={tx.status} />
                          </td>
                          <td
                            className={clsx(
                              "py-3.5 px-4 text-right tabular-money text-sm font-bold",
                              isCredit ? "text-emerald-700 dark:text-emerald-400" : "text-ink"
                            )}
                          >
                            {isCredit ? "+" : "-"}
                            {formatPounds(tx.amount, cur)}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          </>
        )
      ) : payouts.length === 0 ? (
        <EmptyPanel
          icon={Landmark}
          title="No GBP payouts requested yet"
          description="Withdraw your settled balance anytime directly to your verified UK bank account."
        />
      ) : (
        <>
          {/* Mobile Payout Cards */}
          <div className="md:hidden space-y-2.5">
            {payouts.map((p) => (
              <button
                key={p.id}
                type="button"
                onClick={() => setSelectedPayout(p)}
                className="w-full text-left bg-surface border border-line rounded-xl p-3.5 shadow-hairline active:bg-surface-subtle/50 space-y-2"
              >
                <div className="flex items-start justify-between gap-2">
                  <span className="font-mono text-xs font-bold text-ink truncate">
                    {p.reference}
                  </span>
                  <span className="tabular-money text-sm font-bold text-ink shrink-0">
                    {formatPounds(p.amount, p.currency || "gbp")}
                  </span>
                </div>
                <p className="text-xs text-ink truncate">
                  {p.bank_account_snapshot?.bank_name || "UK Bank"}{" "}
                  <span className="font-mono text-muted-ink">
                    · {p.bank_account_snapshot?.sort_code || ""} · ••••
                    {String(p.bank_account_snapshot?.account_number || "").slice(-4)}
                  </span>
                </p>
                <div className="flex items-center justify-between gap-2 pt-1">
                  <span className="text-[11px] text-muted-ink">
                    {formatUkDate(p.created_at, true)}
                  </span>
                  <StatusPill status={p.status} />
                </div>
              </button>
            ))}
          </div>

          {/* Desktop Payout Table */}
          <div className="hidden md:block bg-surface border border-line rounded-xl overflow-hidden shadow-hairline">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-line bg-surface-subtle/60 text-[11px] font-semibold uppercase tracking-[0.08em] text-muted-ink">
                    <th className="py-3 px-4">Reference</th>
                    <th className="py-3 px-4">UK Destination Bank</th>
                    <th className="py-3 px-4">Requested</th>
                    <th className="py-3 px-4">Status</th>
                    <th className="py-3 px-4 text-right">Amount (£)</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line text-sm">
                  {payouts.map((p) => (
                    <tr
                      key={p.id}
                      onClick={() => setSelectedPayout(p)}
                      className="hover:bg-surface-subtle/50 cursor-pointer"
                    >
                      <td className="py-3.5 px-4 font-mono text-xs font-semibold text-ink">
                        {p.reference}
                      </td>
                      <td className="py-3.5 px-4 text-xs text-ink">
                        {p.bank_account_snapshot?.bank_name || "UK Bank"}{" "}
                        <span className="font-mono text-muted-ink">
                          · {p.bank_account_snapshot?.sort_code || ""} · ••••
                          {String(p.bank_account_snapshot?.account_number || "").slice(-4)}
                        </span>
                      </td>
                      <td className="py-3.5 px-4 text-xs text-muted-ink">
                        {formatUkDate(p.created_at, true)}
                      </td>
                      <td className="py-3.5 px-4">
                        <StatusPill status={p.status} />
                      </td>
                      <td className="py-3.5 px-4 text-right tabular-money text-sm font-bold text-ink">
                        {formatPounds(p.amount, p.currency || "gbp")}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}

      {/* ── UK Bank Account SlideDrawer ────────────────────────────────────── */}
      <SlideDrawer
        open={bankOpen}
        onClose={() => setBankOpen(false)}
        title="UK Business Bank Account"
        subtitle="Verified with a 6-digit security code sent to your registered merchant email."
      >
        <form onSubmit={handleSaveUkBank} className="space-y-4">
          <div>
            <label className="block text-xs font-semibold text-ink mb-1">UK Bank *</label>
            <select
              value={bankName}
              onChange={(e) => setBankName(e.target.value)}
              className="w-full h-10 px-3 rounded-lg bg-canvas border border-line text-sm focus:outline-none focus:border-brand"
            >
              {UK_BANKS.map((b) => (
                <option key={b.code} value={b.name}>
                  {b.name}
                </option>
              ))}
            </select>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-ink mb-1">
                UK Sort Code *
              </label>
              <input
                required
                value={sortCode}
                onChange={(e) => setSortCode(formatSortCode(e.target.value))}
                placeholder="20-45-18"
                maxLength={8}
                className="w-full h-10 px-3 rounded-lg bg-canvas border border-line text-sm font-mono focus:outline-none focus:border-brand"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-ink mb-1">
                8-Digit Account No. *
              </label>
              <input
                required
                value={accountNumber}
                onChange={(e) =>
                  setAccountNumber(e.target.value.replace(/\D/g, "").slice(0, 8))
                }
                placeholder="12345678"
                maxLength={8}
                className="w-full h-10 px-3 rounded-lg bg-canvas border border-line text-sm font-mono focus:outline-none focus:border-brand"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-ink mb-1">
              Account Holder / Business Name *
            </label>
            <input
              required
              value={accountName}
              onChange={(e) => setAccountName(e.target.value)}
              placeholder="e.g. Eko Foods UK Ltd"
              className="w-full h-10 px-3 rounded-lg bg-canvas border border-line text-sm focus:outline-none focus:border-brand"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-ink mb-1">
              UK IBAN (Optional)
            </label>
            <input
              value={iban}
              onChange={(e) => setIban(e.target.value.toUpperCase())}
              placeholder="GB29 NWBK 6016 1331 9268 19"
              className="w-full h-10 px-3 rounded-lg bg-canvas border border-line text-xs font-mono uppercase focus:outline-none focus:border-brand"
            />
          </div>

          <div className="p-4 rounded-xl bg-surface-subtle border border-line space-y-3">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-bold text-ink flex items-center gap-1.5">
                <ShieldCheck className="w-4 h-4 text-brand" />
                Email OTP Verification
              </span>
              <button
                type="button"
                disabled={sendingBankOtp}
                onClick={() => sendSecurityOtp("bank_account_update")}
                className="h-8 px-3 rounded-md bg-[#09322C] text-white text-[11px] font-semibold inline-flex items-center gap-1.5 disabled:opacity-60"
              >
                {sendingBankOtp ? (
                  <Loader2 className="w-3 h-3 animate-spin" />
                ) : (
                  <KeyRound className="w-3 h-3" />
                )}
                <span>{bankOtpSent ? "Resend Code" : "Send 6-Digit Code"}</span>
              </button>
            </div>
            <p className="text-[11px] text-muted-ink">
              Code will be emailed to <strong className="text-ink">{identity?.email}</strong>.
            </p>
            <input
              required
              maxLength={6}
              value={bankOtp}
              onChange={(e) => setBankOtp(e.target.value.replace(/\D/g, ""))}
              placeholder="Enter 6-digit OTP code"
              className="w-full h-10 px-3 rounded-lg bg-surface border border-line text-sm font-mono tracking-widest focus:outline-none focus:border-brand"
            />
          </div>

          <button
            type="submit"
            disabled={savingBank}
            className="w-full h-11 rounded-lg bg-[#09322C] hover:bg-[#10473f] text-white text-xs font-semibold inline-flex items-center justify-center gap-2 disabled:opacity-60"
          >
            {savingBank ? <Loader2 className="w-4 h-4 animate-spin" /> : <CheckCircle2 className="w-4 h-4" />}
            <span>Verify &amp; Save UK Bank Account</span>
          </button>
        </form>
      </SlideDrawer>

      {/* ── GBP Payout Request SlideDrawer ─────────────────────────────────── */}
      <SlideDrawer
        open={payoutOpen}
        onClose={() => setPayoutOpen(false)}
        title="Withdraw GBP (£)"
        subtitle={`UK Faster Payments to ${bankAccount?.bank_name || "your UK bank"}`}
      >
        <form onSubmit={handleRequestPayout} className="space-y-4">
          <div className="p-4 rounded-xl bg-canvas border border-line flex items-center justify-between">
            <span className="text-xs text-muted-ink">Available GBP Balance</span>
            <span className="tabular-money text-lg font-bold text-ink">
              {formatPounds(totalGbpBalance, "gbp")}
            </span>
          </div>

          <div>
            <label className="block text-xs font-semibold text-ink mb-1">
              Withdrawal Amount (£ GBP, min £10.00) *
            </label>
            <div className="relative">
              <span className="absolute left-3 top-1/2 -translate-y-1/2 font-mono text-sm font-bold text-muted-ink">
                £
              </span>
              <input
                type="number"
                required
                min="10"
                step="0.01"
                max={totalGbpBalance}
                value={payoutAmount}
                onChange={(e) => setPayoutAmount(e.target.value)}
                placeholder="100.00"
                className="w-full h-11 pl-8 pr-3 rounded-lg bg-canvas border border-line text-base font-mono font-bold focus:outline-none focus:border-brand"
              />
            </div>
            <div className="flex gap-2 mt-2">
              {[0.25, 0.5, 1].map((pct) => (
                <button
                  key={pct}
                  type="button"
                  onClick={() =>
                    setPayoutAmount(Math.max(0, totalGbpBalance * pct).toFixed(2))
                  }
                  className="px-2.5 py-1 rounded-md border border-line bg-surface hover:border-brand text-[11px] font-semibold text-ink"
                >
                  {pct === 1 ? "Max" : `${pct * 100}%`}
                </button>
              ))}
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-ink mb-1">
              Reference / Note (Optional)
            </label>
            <input
              value={payoutNote}
              onChange={(e) => setPayoutNote(e.target.value)}
              placeholder="e.g. Weekly UK produce stock settlement"
              className="w-full h-10 px-3 rounded-lg bg-canvas border border-line text-sm focus:outline-none focus:border-brand"
            />
          </div>

          <div className="p-4 rounded-xl bg-surface-subtle border border-line space-y-3">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-bold text-ink flex items-center gap-1.5">
                <ShieldCheck className="w-4 h-4 text-brand" />
                Payout Authorization Code
              </span>
              <button
                type="button"
                disabled={sendingPayoutOtp}
                onClick={() => sendSecurityOtp("payout_request")}
                className="h-8 px-3 rounded-md bg-[#09322C] text-white text-[11px] font-semibold inline-flex items-center gap-1.5 disabled:opacity-60"
              >
                {sendingPayoutOtp ? (
                  <Loader2 className="w-3 h-3 animate-spin" />
                ) : (
                  <KeyRound className="w-3 h-3" />
                )}
                <span>{payoutOtpSent ? "Resend Code" : "Email 6-Digit Code"}</span>
              </button>
            </div>
            <input
              required
              maxLength={6}
              value={payoutOtp}
              onChange={(e) => setPayoutOtp(e.target.value.replace(/\D/g, ""))}
              placeholder="Enter 6-digit OTP code"
              className="w-full h-10 px-3 rounded-lg bg-surface border border-line text-sm font-mono tracking-widest focus:outline-none focus:border-brand"
            />
          </div>

          <button
            type="submit"
            disabled={submittingPayout}
            className="w-full h-11 rounded-lg bg-[#09322C] hover:bg-[#10473f] text-white text-xs font-semibold inline-flex items-center justify-center gap-2 disabled:opacity-60"
          >
            {submittingPayout ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
            <span>Authorize GBP Payout</span>
          </button>
        </form>
      </SlideDrawer>

      {/* ── Printable Receipt Inspector Modal ──────────────────────────────── */}
      <ModalSheet
        open={Boolean(selectedTx || selectedPayout)}
        onClose={() => {
          setSelectedTx(null);
          setSelectedPayout(null);
        }}
        title={selectedPayout ? "UK Payout Remittance Advice" : "GBP Ledger Receipt"}
      >
        {selectedTx && (
          <div className="space-y-4 text-xs">
            <div className="p-4 rounded-xl bg-canvas border border-line space-y-2">
              <div className="flex justify-between">
                <span className="text-muted-ink">Amount</span>
                <span className="tabular-money text-base font-bold text-ink">
                  {formatPounds(
                    selectedTx.amount,
                    selectedTx.wallet_account?.currency || selectedTx.metadata?.currency || "gbp"
                  )}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-muted-ink">Type</span>
                <StatusPill status={selectedTx.type} />
              </div>
              <div className="flex justify-between">
                <span className="text-muted-ink">Status</span>
                <StatusPill status={selectedTx.status} />
              </div>
              <div className="flex justify-between">
                <span className="text-muted-ink">Date</span>
                <span className="font-mono text-ink">
                  {formatUkDate(selectedTx.created_at, true)}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-muted-ink">Transaction ID</span>
                <span className="font-mono text-ink">{selectedTx.transaction_id}</span>
              </div>
              {selectedTx.metadata?.order_id && (
                <div className="flex justify-between">
                  <span className="text-muted-ink">Order ID</span>
                  <span className="font-mono text-ink">{selectedTx.metadata.order_id}</span>
                </div>
              )}
            </div>
            <div className="flex justify-end">
              <button
                type="button"
                onClick={() => window.print()}
                className="h-9 px-4 rounded-lg border border-line text-xs font-semibold inline-flex items-center gap-1.5"
              >
                <Printer className="w-3.5 h-3.5" /> Print Receipt
              </button>
            </div>
          </div>
        )}
        {selectedPayout && (
          <div className="space-y-4 text-xs">
            <div className="p-4 rounded-xl bg-canvas border border-line space-y-2">
              <div className="flex justify-between">
                <span className="text-muted-ink">Payout Amount</span>
                <span className="tabular-money text-base font-bold text-ink">
                  {formatPounds(selectedPayout.amount, selectedPayout.currency || "gbp")}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-muted-ink">Reference</span>
                <span className="font-mono font-bold text-ink">{selectedPayout.reference}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-muted-ink">Bank</span>
                <span className="text-ink">
                  {selectedPayout.bank_account_snapshot?.bank_name}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-muted-ink">Sort Code / Account</span>
                <span className="font-mono text-ink">
                  {selectedPayout.bank_account_snapshot?.sort_code} ·{" "}
                  {selectedPayout.bank_account_snapshot?.account_number}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-muted-ink">Status</span>
                <StatusPill status={selectedPayout.status} />
              </div>
            </div>
            <div className="flex justify-end">
              <button
                type="button"
                onClick={() => window.print()}
                className="h-9 px-4 rounded-lg border border-line text-xs font-semibold inline-flex items-center gap-1.5"
              >
                <Printer className="w-3.5 h-3.5" /> Print Remittance
              </button>
            </div>
          </div>
        )}
      </ModalSheet>
    </div>
  );
};
