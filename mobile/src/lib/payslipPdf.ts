// Branded payslip as a printable page → the phone's "Save as PDF" / share sheet.
// Built as plain HTML (Arabic shaping and fonts come out right, unlike PDF libraries).
import type { Payslip } from "./api";
import { getLang, tr } from "./i18n";
import { monthTitle } from "./dates";

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);
const money = (n: number) => Number(n || 0).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

export function payslipHtml(p: Payslip, who: { name: string; branch?: string; position?: string; empNo?: string }) {
  const rtl = getLang() === "ar";
  const row = (k: string, v: string, cls = "") => `<tr class="${cls}"><td>${esc(k)}</td><td class="n">${v}</td></tr>`;
  const earn = [
    [tr("pay.basic"), p.basic],
    [tr("pay.housing"), p.housing],
    [tr("pay.transport"), p.transport],
    [tr("pay.other"), p.other_allow],
  ].filter(([, v], i) => i === 0 || +v > 0) as [string, number][];
  const ded = [
    [tr("pay.absence", { n: p.absence_days }), p.absence_ded],
    [tr("pay.advance"), p.advance],
    [tr("pay.penalties"), p.penalties],
    [tr("pay.gosi"), p.gosi],
    [tr("pay.other_ded"), p.other_ded],
  ].filter(([, v]) => +v > 0) as [string, number][];
  return `<!doctype html><html lang="${getLang()}" dir="${rtl ? "rtl" : "ltr"}"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1"><title>OVE · ${esc(monthTitle(p.month + "-01"))}</title>
<style>
@page{size:A4;margin:14mm}
*{box-sizing:border-box}body{margin:0;font-family:"Thmanyah Sans","IBM Plex Sans Arabic","Segoe UI",Tahoma,sans-serif;color:#18231A;background:#fff}
.head{background:#2B4A2B;color:#fff;padding:22px 26px;border-radius:14px;display:flex;align-items:center;justify-content:space-between}
.logo{display:flex;flex-direction:column;align-items:flex-start;gap:6px}.logo img{height:38px}.logo i{display:block;height:7px;width:100%;background:#7E8B63}
.title{text-align:end}.title b{display:block;font-size:22px}.title span{opacity:.75;font-size:13px}
.meta{display:grid;grid-template-columns:1fr 1fr;gap:8px 24px;margin:20px 4px;font-size:14px}.meta div span{color:#687262;display:block;font-size:12px}
h3{font-size:13px;color:#7E8B63;margin:18px 4px 6px;letter-spacing:.3px}
table{width:100%;border-collapse:collapse;font-size:14px}td{padding:9px 4px;border-bottom:1px solid #EEEBDF}td.n{text-align:end;font-variant-numeric:tabular-nums;white-space:nowrap}
tr.t td{font-weight:700;border-bottom:2px solid #2B4A2B}tr.d td.n{color:#B3402F}
.net{margin-top:20px;background:#F4F1E8;border:2px solid #2B4A2B;border-radius:14px;padding:16px 20px;display:flex;justify-content:space-between;align-items:center}
.net b{font-size:26px;color:#2B4A2B}.foot{margin-top:28px;font-size:11px;color:#687262;display:flex;justify-content:space-between;border-top:1px solid #EEEBDF;padding-top:10px}
.adj{margin-top:16px;background:#FFF4DE;border:1px solid #F0DCAE;border-radius:12px;padding:10px 14px;font-size:13px}.adj b{display:block;margin-bottom:2px}.adj span{color:#687262}
.dots{display:flex;gap:5px}.dots i{width:7px;height:7px;border-radius:50%;background:#A9B78A;display:block}
.bar{position:fixed;bottom:0;left:0;right:0;padding:12px;background:#fff;box-shadow:0 -4px 18px rgba(0,0,0,.08);display:flex;gap:8px}
.bar button{flex:1;padding:14px;border-radius:12px;border:0;font:inherit;font-weight:700;background:#2B4A2B;color:#fff}.bar button+button{background:#E5ECDD;color:#2B4A2B}
@media print{.bar{display:none}}
</style></head><body><div style="padding:18px 18px 90px">
<div class="head"><div class="logo"><img src="${location.origin}/brand/ove-mark.png" alt="OVE"></div>
<div class="title"><b>${esc(tr("pdf.title"))}</b><span>${esc(monthTitle(p.month + "-01"))}</span></div></div>
<div class="meta">
<div><span>${esc(tr("pdf.emp"))}</span>${esc(who.name)}</div>
<div><span>${esc(tr("pdf.paid"))}</span>${esc(p.paid_at.slice(0, 10))}</div>
${who.position ? `<div><span>${esc(tr("pdf.position"))}</span>${esc(who.position)}</div>` : ""}
${who.branch ? `<div><span>${esc(tr("pdf.branch"))}</span>${esc(who.branch)}</div>` : ""}
</div>
<h3>${esc(tr("pay.earnings"))}</h3><table>${earn.map(([k, v]) => row(k, money(v))).join("")}${row(tr("pay.gross"), money(p.gross), "t")}</table>
${ded.length ? `<h3>${esc(tr("pay.deductions"))}</h3><table>${ded.map(([k, v]) => row(k, "− " + money(v), "d")).join("")}</table>` : ""}
${p.adjusted ? `<div class="adj"><b>${esc(tr("pay.adj_title"))}</b><span>${esc(p.note ? tr("pay.adj_note", { note: p.note }) : tr("pay.adj_hint"))}</span></div>` : ""}
<div class="net"><span>${esc(tr("pay.net"))} (${esc(tr("pdf.sar"))})</span><b>${money(p.net)}</b></div>
<div class="foot"><span>OVE Café · ${esc(tr("pdf.note"))}</span><span class="dots"><i></i><i></i><i></i></span></div>
</div><div class="bar"><button onclick="print()">${esc(tr("pdf.save"))}</button><button onclick="history.length>1?history.back():close()">${esc(tr("pdf.close"))}</button></div>
<script>document.querySelector('img').complete?setTimeout(print,350):document.querySelector('img').onload=function(){setTimeout(print,250)}</script>
</body></html>`;
}

/** Opens the payslip page in a new tab (falls back to this tab) and starts printing. */
export function openPayslipPdf(p: Payslip, who: Parameters<typeof payslipHtml>[1]) {
  const html = payslipHtml(p, who);
  const url = URL.createObjectURL(new Blob([html], { type: "text/html" }));
  const w = window.open(url, "_blank");
  if (!w) window.location.href = url;
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
}
