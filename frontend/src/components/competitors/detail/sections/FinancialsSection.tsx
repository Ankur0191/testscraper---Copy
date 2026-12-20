"use client";

import Link from "next/link";
import { ArrowUpRight, AlertCircle, CheckCircle2, BarChart3 } from "lucide-react";
import { getFinancialsBySlug, formatMetric, formatMillions, FINANCIALS_2025, type CompetitorFinancials } from "@/data/mockFinancials";
import { cn } from "@/lib/utils";

type Props = { competitorSlug: string; competitorName: string };
const panel = "min-w-0 rounded-xl border border-border bg-surface p-4 sm:p-5";
const marginFields = [
  ["adjustedOperatingMargin","Adjusted operating margin"],
  ["adjustedEbitdaMargin","Adjusted EBITDA margin"],
  ["ebitdaMargin","EBITDA margin"],
  ["ebitMargin","EBIT margin"],
] as const;
function revenueMillions(f: CompetitorFinancials) {
  const metric = f.revenue;
  return metric && metric.value != null && metric.unit !== "count" && Number.isFinite(metric.value) ? metric.value * (metric.unit === "billion" ? 1000 : 1) : null;
}

type BarRow = { name: string; value: number; current: boolean };
function PeerBars({title,description,rows,format}:{title:string;description:string;rows:BarRow[];format:(value:number)=>string}) {
  const minimum = Math.min(0,...rows.map(r=>r.value));
  const maximum = Math.max(0,...rows.map(r=>r.value));
  const range = maximum-minimum || 1;
  const position = (value:number) => 100*(value-minimum)/range;
  return <section className={panel}><h3 className="text-base font-bold text-foreground">{title}</h3><p className="mt-1 text-xs text-slate-500">{description}</p>
    {rows.length>1 ? <div className="mt-4 space-y-3">
      {rows.map(row=><div key={row.name} className="grid grid-cols-[minmax(75px,1fr)_minmax(45px,1.3fr)_5.5rem] items-center gap-2 text-xs sm:grid-cols-[minmax(100px,1fr)_minmax(60px,1.5fr)_6rem]"><span className={cn("break-words font-semibold",row.current?"text-brand-primary":"text-foreground")}>{row.name}{row.current&&<span className="block text-[10px] font-normal text-slate-500">Current company</span>}</span><div className="relative h-4 rounded-sm bg-surface-muted" aria-hidden="true"><span className="absolute inset-y-0 w-px bg-[var(--border-strong)]" style={{left:position(0)+"%"}}/><span className="absolute inset-y-0 rounded-sm" style={{left:position(Math.min(0,row.value))+"%",width:Math.abs(row.value)/range*100+"%",background:row.current?"var(--chart-1)":"var(--chart-5)"}}/></div><span className="text-right font-bold tabular-nums text-foreground">{format(row.value)}</span></div>)}
      <p className="text-xs text-slate-500">Zero baseline · {rows.length} comparable records</p>
    </div>:<p className="mt-4 rounded-lg bg-surface-muted p-4 text-sm text-slate-500">Not enough comparable peer records for a meaningful comparison.</p>}
  </section>;
}
function Tile({label,value,sub}:{label:string;value:string;sub?:string}) {
  return <div className={panel}><p className="text-xs font-semibold text-slate-500">{label}</p><p className="mt-2 break-words text-xl font-bold tracking-tight text-foreground tabular-nums sm:text-2xl">{value}</p>{sub&&<p className="mt-1 text-xs text-slate-500">{sub}</p>}</div>;
}
export default function FinancialsSection({ competitorSlug, competitorName }: Props) {
  const comp = getFinancialsBySlug(competitorSlug);
  if(!comp) return <div className={cn(panel,"py-12 text-center")}><BarChart3 className="mx-auto mb-3 text-slate-400" size={28}/><h3 className="font-bold text-foreground">No financial data available</h3><p className="mt-1 text-sm text-slate-500">FY2025 figures are not loaded for {competitorName}.</p><Link href="/financials" className="mt-4 inline-flex items-center gap-2 text-sm font-bold text-brand-primary">Financial intelligence hub <ArrowUpRight size={15}/></Link></div>;
  const currency=comp.revenue?.currency;
  const marginField=marginFields.find(([key])=>comp[key]!=null);
  const revenueRows=FINANCIALS_2025.flatMap(f=>{const value=revenueMillions(f);return value!==null&&currency&&f.revenue?.currency===currency&&f.period===comp.period?[{name:f.name,value,current:f.slug===competitorSlug}]:[];}).sort((a,b)=>b.value-a.value);
  const marginRows=marginField?FINANCIALS_2025.flatMap(f=>{const value=f[marginField[0]];return value!=null&&Number.isFinite(value)&&f.period===comp.period?[{name:f.name,value,current:f.slug===competitorSlug}]:[];}).sort((a,b)=>b.value-a.value):[];
  const percent=(v:number)=>v.toLocaleString("en-US",{maximumFractionDigits:1})+"%";
  const statementRows = [
    {label:"Revenue",metric:comp.revenue},{label:"Adjusted operating profit",metric:comp.adjustedOperatingProfit},{label:"Operating profit / EBIT",metric:comp.operatingProfit??comp.ebit},{label:"EBITDA",metric:comp.ebitda},{label:"Adjusted EBITDA",metric:comp.adjustedEbitda},{label:"Net profit",metric:comp.netProfitAttributable??comp.netProfit},{label:"Operating cash flow",metric:comp.operatingCashFlow},{label:"Free cash flow",metric:comp.freeCashFlow??comp.adjustedFreeCashFlow},{label:"Net debt",metric:comp.netDebt??comp.netFinancialDebt}
  ].filter(r=>r.metric?.value!=null);
  const source=comp.source;
  return <div className="space-y-4">
    <div className={cn(panel,"flex flex-wrap items-start gap-3")}><span className={cn("mt-0.5",source.verified?"text-status-positive":"text-status-watch")}>{source.verified?<CheckCircle2 size={19}/>:<AlertCircle size={19}/>}</span><div className="min-w-0 flex-1"><p className="text-sm font-semibold text-foreground">{comp.period} · {source.verified?"Official source (dataset marked verified)":"Estimated / third-party source"}</p><p className="mt-1 text-xs text-slate-500">Reported currency · {source.type}{source.note?" · "+source.note:""}</p></div><a href={source.url} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-xs font-bold text-brand-primary">Original source <ArrowUpRight size={14}/></a></div>
    <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
      <Tile label="Revenue" value={formatMetric(comp.revenue)} sub={comp.revenueGrowth!=null?"Reported growth "+percent(comp.revenueGrowth):undefined}/>
      <Tile label={marginField?.[1]??"Margin"} value={marginField?percent(comp[marginField[0]]!):"—"}/>
      <Tile label="Free cash flow" value={formatMetric(comp.freeCashFlow??comp.adjustedFreeCashFlow)}/>
      <Tile label="Employees" value={comp.employees?.toLocaleString("en-US")??"—"}/>
      {comp.ebitda&&<Tile label="EBITDA" value={formatMetric(comp.ebitda)}/>}
      {comp.adjustedEbitda&&<Tile label="Adjusted EBITDA" value={formatMetric(comp.adjustedEbitda)}/>}
      {(comp.netDebt??comp.netFinancialDebt)&&<Tile label="Net debt" value={formatMetric(comp.netDebt??comp.netFinancialDebt)}/>}
      {comp.organicGrowth!=null&&<Tile label="Organic growth" value={percent(comp.organicGrowth)}/>}
    </div>
    <div className="grid gap-4 xl:grid-cols-2">
      <section className={panel}><h3 className="text-base font-bold text-foreground">Income & cash flow</h3><p className="mt-1 text-xs text-slate-500">{comp.period} · reported amounts</p><dl className="mt-3 divide-y divide-border">{statementRows.map(({label,metric})=><div key={label} className="flex flex-wrap items-center justify-between gap-2 py-3"><dt className="text-sm text-slate-600">{label}</dt><dd className="text-sm font-bold tabular-nums text-foreground">{formatMillions(metric??null)}</dd></div>)}</dl></section>
      <section className={panel}><h3 className="text-base font-bold text-foreground">Reported profitability</h3><p className="mt-1 text-xs text-slate-500">Different margin definitions are listed separately.</p><dl className="mt-3 divide-y divide-border">{marginFields.filter(([k])=>comp[k]!=null).map(([key,label])=><div key={key} className="flex items-center justify-between gap-2 py-3"><dt className="text-sm text-slate-600">{label}</dt><dd className="text-sm font-bold tabular-nums text-foreground">{percent(comp[key]!)}</dd></div>)}</dl>{!marginField&&<p className="mt-4 text-sm text-slate-500">No reported margin available.</p>}</section>
    </div>
    <div className="grid gap-4 xl:grid-cols-2">
      <PeerBars title="Revenue vs peers" description={currency?comp.period+" · "+currency+" millions · same currency only":"Currency unavailable; no comparison"} rows={revenueRows} format={v=>v.toLocaleString("en-US",{maximumFractionDigits:1})}/>
      <PeerBars title="Profitability vs peers" description={marginField?comp.period+" · "+marginField[1]+" only":"Margin definition unavailable"} rows={marginRows} format={percent}/>
    </div>
    {comp.highlights.length>0&&<section className={panel}><h3 className="text-base font-bold text-foreground">Financial highlights</h3><ul className="mt-3 list-disc space-y-2 pl-5 text-sm leading-relaxed text-slate-600">{comp.highlights.map((h,i)=><li key={i}>{h}</li>)}</ul></section>}
    <Link href={"/financials/"+encodeURIComponent(competitorSlug)} className="inline-flex min-h-10 items-center gap-2 rounded-lg bg-brand-primary px-4 text-sm font-semibold text-white">Open full financial intelligence <ArrowUpRight size={16}/></Link>
  </div>;
}
