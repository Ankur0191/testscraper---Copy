"use client";

import { ArrowLeftRight, CircleDollarSign, LoaderCircle } from "lucide-react";
import { FINANCIAL_CURRENCIES, useFinancialCurrency } from "@/lib/financial-currency/FinancialCurrencyContext";

export default function GlobalFinancialCurrencyBar() {
  const { currency, setCurrency, rateDate, ratesLoading, ratesError } = useFinancialCurrency();

  return (
    <div className="flex h-10 shrink-0 items-center justify-end gap-2.5 border-b border-slate-200/80 bg-white/95 px-4 sm:px-7">
      <span className="hidden text-[10px] font-extrabold uppercase tracking-[0.12em] text-slate-400 sm:inline">
        Financial display currency
      </span>
      <div className="relative flex h-7 items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 pl-2.5 pr-1.5 transition focus-within:border-blue-300 focus-within:ring-2 focus-within:ring-blue-100">
        <CircleDollarSign className="h-3.5 w-3.5 shrink-0 text-blue-700" aria-hidden="true" />
        <select
          aria-label="Financial display currency"
          value={currency}
          onChange={(event) => setCurrency(event.target.value as typeof currency)}
          className="h-full cursor-pointer appearance-none bg-transparent pr-1 text-[11px] font-extrabold text-slate-700 outline-none"
        >
          {FINANCIAL_CURRENCIES.map((item) => (
            <option key={item.code} value={item.code}>{item.code} · {item.name}</option>
          ))}
        </select>
        <ArrowLeftRight className="h-3 w-3 shrink-0 text-slate-400" aria-hidden="true" />
      </div>
      <span className="hidden items-center gap-1 text-[9px] font-semibold text-slate-400 md:inline-flex" title={ratesError || (rateDate ? "Reference exchange rates from Frankfurter" : "Loading reference exchange rates")}>
        {ratesLoading ? <LoaderCircle className="h-3 w-3 animate-spin" /> : null}
        {rateDate ? "FX " + rateDate : ratesError ? "FX unavailable" : "Loading FX"}
      </span>
    </div>
  );
}
